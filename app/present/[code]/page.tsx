"use client";

import { Copy, Hourglass, Smartphone, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { nameOf, saved, scrapeCommand, useAdminKey, useFriends, useRoom, useScraperStopped, voterIds } from "@/lib/client";
import { fullPhoto } from "@/lib/facebook";
import { useT } from "@/lib/lang";
import type { RoomView } from "@/lib/types";
import { Board, Hop, Loading, Person, PlayerName, Podium, Qr, RoomMissing, voteCounts } from "@/components/game";
import { AvatarGroup } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const useOrigin = () => {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return setOrigin(location.origin);
    fetch("/api/lan")
      .then((res) => res.json())
      .then(({ origin }) => setOrigin(origin));
  }, []);
  return origin;
};

interface ViewProps {
  room: RoomView;
}

interface HostPanelProps extends ViewProps {
  origin: string;
  adminKey: string;
}

const HostPanel = ({ room, origin, adminKey }: HostPanelProps) => {
  const t = useT();
  const friends = useFriends(room, adminKey);
  const command = scrapeCommand(room.code, adminKey);
  const stopped = useScraperStopped(room, friends);
  if (room.hostOnline && !stopped) return null;
  return (
    <Card className="fixed right-12 bottom-12 w-96">
      <CardContent className="flex flex-col gap-4">
        {stopped && (
          <div className="flex items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-3 font-mono text-[0.75em]">
            <span className="min-w-0 flex-1 truncate">{command}</span>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t.copyCommand}
              onClick={() => navigator.clipboard.writeText(command).then(() => toast.success(t.copied))}
            >
              <Copy />
            </Button>
          </div>
        )}
        {!room.hostOnline && (
          <div className="flex items-center gap-5">
            {origin && <Qr url={`${origin}/admin/${room.code}#${adminKey}`} className="size-28" />}
            <div className="flex flex-col items-start gap-3">
              <span className="text-[1.125em] font-medium">{t.hostFromPhone}</span>
              <Button variant="outline" size="lg" nativeButton={false} render={<a href={`/admin/${room.code}`} />}>
                <Smartphone /> {t.hostHere}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

interface LobbyProps extends ViewProps {
  adminKey?: string | null;
}

const Lobby = ({ room, adminKey }: LobbyProps) => {
  const t = useT();
  const origin = useOrigin();
  const joinUrl = `${origin.replace(/^https?:\/\//, "")}/play/`;
  const count = room.players.length;
  const layout =
    count > 12
      ? { max: 7, tile: "w-40", avatar: "size-24", name: "text-[1.5em]" }
      : count > 6
        ? { max: 6, tile: "w-44", avatar: "size-28", name: "text-[1.875em]" }
        : { max: 6, tile: "w-48", avatar: "size-36", name: "text-[1.875em]" };
  const perRow = Math.ceil(count / Math.ceil(count / layout.max));
  const rows = Array.from({ length: Math.ceil(count / perRow) }, (_, r) => room.players.slice(r * perRow, (r + 1) * perRow));
  return (
    <div className="grid flex-1 grid-cols-[auto_1fr] items-center gap-24">
      <Card className="w-120 text-[length:inherit]">
        <CardContent className="flex flex-col items-center gap-6">
          {origin ? <Qr url={`${origin}/play/${room.code}`} className="size-100" /> : <div className="size-100" />}
          <div className={cn("flex w-full flex-col items-center gap-1 @container", !origin && "invisible")}>
            <span
              className="font-mono whitespace-nowrap text-muted-foreground"
              style={{ fontSize: `min(1.5em, calc(100cqi / ${joinUrl.length * 0.62}))` }}
            >
              {joinUrl}
            </span>
            <span className="font-mono text-[6em] font-semibold tracking-[0.2em]">{room.code}</span>
          </div>
        </CardContent>
      </Card>
      <section className="flex min-w-0 flex-col gap-16">
        <h1 className="text-[4.5em] font-semibold tracking-tight">{t.name}</h1>
        {count ? (
          <div className="flex flex-col gap-12">
            {rows.map((row, r) => (
              <div key={r} className="flex gap-4">
                {row.map((p, i) => (
                  <div
                    key={p.id}
                    className={cn("flex min-w-0 animate-in flex-col items-center gap-6 duration-500 fade-in zoom-in-50", layout.tile)}
                  >
                    <Hop index={r * perRow + i}>
                      <Person
                        name={p.name}
                        photoUrl={p.photoUrl}
                        className={cn(layout.avatar, "[&_[data-slot=avatar-fallback]]:text-[1.875em]")}
                      />
                    </Hop>
                    <span className={cn("max-w-full truncate font-medium", layout.name)}>{nameOf(room, p.id)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-8">
            {[0, 1, 2].map((i) => (
              <Hop key={i} index={i}>
                <div className="size-36 rounded-full bg-muted" />
              </Hop>
            ))}
          </div>
        )}
      </section>
      {adminKey && <HostPanel room={room} origin={origin} adminKey={adminKey} />}
    </div>
  );
};

const useAfter = (at: number | undefined, ms: number) => {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!at) return;
    const timer = setTimeout(() => setDue(true), at + ms - Date.now());
    return () => clearTimeout(timer);
  }, [at, ms]);
  return due;
};

const Turn = ({ room }: ViewProps) => {
  const t = useT();
  const turn = room.turn!;
  const intro = turn.status === "intro";
  const revealed = turn.status === "revealed";
  const late = useAfter(turn.votingAt, 120_000);
  const missing = voterIds(room).filter((id) => !room.voted.includes(id));
  const counts = voteCounts(turn.votes);
  const speaker = (id: string, closed: string) => {
    const player = room.players.find((p) => p.id === id);
    const owner = revealed && id === turn.ownerId;
    return (
      <div key={id} className={cn("z-10 transition-transform duration-700 ease-in-out motion-reduce:transition-none", intro && closed)}>
        <div className={cn("flex flex-col gap-6 transition-opacity duration-200", revealed && !owner && "opacity-50")}>
          <Card className={cn("transition-colors duration-200", owner && "bg-good text-black")}>
            <CardContent className="flex min-h-80 flex-col items-center justify-center gap-6 text-center">
              <Person name={player?.name} photoUrl={player?.photoUrl} className="size-36 [&_[data-slot=avatar-fallback]]:text-[2.25em]" />
              <span className="max-w-full truncate text-[3.75em] font-semibold tracking-tight">{nameOf(room, id)}</span>
            </CardContent>
          </Card>
          <span
            className={cn(
              "flex items-center justify-center gap-[0.4em] text-[2.25em] font-semibold tabular-nums",
              !revealed && "invisible",
            )}
            aria-label={t.votesLabel(counts[id] ?? 0)}
          >
            <Users className="size-[1em]" /> {counts[id] ?? 0}
          </span>
        </div>
      </div>
    );
  };
  return (
    <div className="grid flex-1 animate-in grid-cols-[1fr_auto_1fr] items-center gap-16 duration-500 fade-in slide-in-from-bottom-4">
      {speaker(turn.speakers[0], "translate-x-68")}
      <div key={turn.id} className={cn("flex flex-col items-center gap-8", intro && "invisible")}>
        <Person
          key={turn.mystery.photoUrl}
          name={turn.mystery.name}
          photoUrl={fullPhoto(turn.mystery.photoUrl)}
          className={cn("size-120 [&_[data-slot=avatar-fallback]]:text-[6em]", turn.mystery.photoUrl && "photo-reveal")}
        />
        <div className="relative h-[1lh] w-full text-[3.75em]">
          <h1 className="absolute inset-x-0 top-0 text-center font-semibold tracking-tight text-balance">{turn.mystery.name}</h1>
        </div>
      </div>
      {speaker(turn.speakers[1], "-translate-x-68")}
      {!revealed && late && missing.length > 0 && (
        <div className="fixed bottom-12 left-12 flex max-w-[50vw] animate-in flex-wrap items-center gap-x-6 gap-y-3 text-[1.875em] text-muted-foreground fade-in">
          <Hourglass className="hourglass size-[1em]" />
          {missing.length > 3 ? (
            <AvatarGroup className="flex-wrap -space-x-[0.4em] gap-y-[0.25em] *:data-[slot=avatar]:ring-[0.1em]">
              {missing.map((id) => {
                const player = room.players.find((p) => p.id === id);
                return (
                  <Person
                    key={id}
                    name={player?.name}
                    photoUrl={player?.photoUrl}
                    className="size-[1.5em] [&_[data-slot=avatar-fallback]]:text-[0.5em]"
                  />
                );
              })}
            </AvatarGroup>
          ) : (
            missing.map((id) => <PlayerName key={id} room={room} id={id} />)
          )}
        </div>
      )}
    </div>
  );
};

interface PresentPageProps {
  params: Promise<{ code: string }>;
}

const PresentPage = ({ params }: PresentPageProps) => {
  const { code } = use(params);
  const router = useRouter();
  const { room, error, missing } = useRoom(code);
  const [adminKey] = useAdminKey(code);

  useEffect(() => {
    if (!room?.nextCode || room.code !== code.toUpperCase() || adminKey === undefined) return;
    if (adminKey) saved.set(`admin:${room.nextCode}`, adminKey);
    router.replace(`/present/${room.nextCode}`);
  }, [room?.code, room?.nextCode, code, adminKey, router]);
  if (missing) return <RoomMissing code={code} />;
  if (!room) return <Loading error={error} />;
  return (
    <main className="flex min-h-dvh flex-col gap-8 p-12 text-[length:var(--u)] [--radius:calc(var(--u)*0.625)] [--spacing:calc(var(--u)*0.25)] [--u:clamp(8px,min(0.85vw,1.5dvh),32px)]">
      {room.phase !== "lobby" && (
        <header className="flex h-12 items-center gap-6 text-[1.5em] text-muted-foreground">
          <span className="flex-1" />
          <span className="font-mono font-semibold tracking-widest">{room.code}</span>
          {adminKey && (
            <Button variant="outline" size="xl" nativeButton={false} render={<a href={`/admin/${room.code}`} />}>
              <Smartphone /> Host
            </Button>
          )}
        </header>
      )}
      {error && <p className="text-center text-[1.25em] text-destructive">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} adminKey={adminKey} />}
      {room.phase === "playing" && room.turn && <Turn key={room.turn.id} room={room} />}
      {room.phase === "leaderboard" && (
        <div className="flex flex-1 items-center justify-center">
          <Podium room={room} className="w-full max-w-240 text-[3em]" />
        </div>
      )}
      {room.phase === "finished" && (
        <div className="flex flex-1 items-center justify-center gap-24">
          <Podium room={room} className="w-full max-w-200 text-[2.5em]" />
          <div className="w-full max-w-160" style={{ fontSize: `min(2em, ${28 / room.ranking.length}dvh)` }}>
            <Board room={room} className="[&_td]:px-4 [&_td]:py-[0.3em]" />
          </div>
        </div>
      )}
    </main>
  );
};

export default PresentPage;
