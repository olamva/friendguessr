"use client";

import { Check, Copy, Smartphone, Trophy } from "lucide-react";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { nameOf, scraperStopped, useAdminKey, useFriends, useRoom, voterIds } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, PlayerName, Presenters, Qr, roundLabel, speakerTint, voteCounts } from "@/components/game";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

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
  const friends = useFriends(room, adminKey);
  const url = ["localhost", "127.0.0.1"].includes(location.hostname) ? "" : ` --url ${location.origin}`;
  const command = `pnpm scrape --room ${room.code} --key ${adminKey}${url}`;
  const stopped = scraperStopped(room, friends);
  if (room.hostOnline && !stopped) return null;
  return (
    <Card className="fixed right-6 bottom-6 w-88 text-[length:var(--u)]">
      <CardContent className="flex flex-col gap-3">
        {stopped && (
          <div className="flex items-center gap-2 rounded-lg bg-muted py-1 pr-1 pl-3 font-mono text-[0.75em]">
            <span className="min-w-0 flex-1 truncate">{command}</span>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Kopier skraperkommandoen"
              onClick={() => navigator.clipboard.writeText(command).then(() => toast.success("Kopiert"))}
            >
              <Copy />
            </Button>
          </div>
        )}
        {!room.hostOnline && (
          <div className="flex items-center gap-4">
            {origin && <Qr url={`${origin}/admin/${room.code}#${adminKey}`} className="size-28 shrink-0" />}
            <div className="flex flex-col items-start gap-2.5">
              <span className="text-[1.1em] font-semibold">Led spillet fra mobilen</span>
              <Button
                variant="secondary"
                size="xl"
                className="h-11 px-4 text-[0.95em]"
                nativeButton={false}
                render={<a href={`/admin/${room.code}`} />}
              >
                <Smartphone /> Led herfra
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
  const origin = useOrigin();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-12">
      {origin && <Qr url={`${origin}/play/${room.code}`} className="size-120 shrink-0" />}
      <div className="flex max-w-272 min-w-0 flex-col gap-8">
        <div
          className={cn(
            "flex w-fit max-w-full flex-wrap items-center rounded-3xl bg-card px-7 py-4 font-mono font-bold ring-1 ring-border",
            !origin && "invisible",
          )}
        >
          <span className="break-all text-[1.75em] text-muted-foreground">{origin.replace(/^https?:\/\//, "")}/play/</span>
          <span className="text-[4.5em] leading-none font-black text-primary">{room.code}</span>
        </div>
        <div className="flex flex-wrap gap-3">
          {room.players.map((p) => (
            <span
              key={p.id}
              className="animate-in rounded-full bg-secondary py-[0.35em] pr-[0.75em] pl-[0.35em] text-[1.5em] font-semibold fade-in zoom-in-95"
            >
              <PlayerName room={room} id={p.id} />
            </span>
          ))}
        </div>
      </div>
      {adminKey && <HostPanel room={room} origin={origin} adminKey={adminKey} />}
    </div>
  );
};

const Turn = ({ room }: ViewProps) => {
  const turn = room.turn!;
  const revealed = turn.status === "revealed";
  const counts = voteCounts(turn.votes);
  const voters = voterIds(room).length;
  const player = (id: string) => room.players.find((p) => p.id === id);
  const speaker = (i: number) => {
    const id = turn.speakers[i];
    const owner = revealed && id === turn.ownerId;
    return (
      <div
        key={id}
        className={cn(
          "flex min-h-52 min-w-0 flex-col items-center justify-center gap-3 rounded-3xl p-6 text-center transition-all duration-500",
          speakerTint[i],
          owner && "scale-[1.03] bg-good/20 text-good ring-4 ring-good",
          revealed && !owner && "bg-card text-muted-foreground",
        )}
      >
        <Person name={player(id)?.name} photoUrl={player(id)?.photoUrl} className="size-24 [&_[data-slot=avatar-fallback]]:text-[1.75em]" />
        <span className={cn("flex max-w-full items-center gap-2 text-[2.75em] leading-tight font-black", !revealed && "text-foreground")}>
          {owner && <Check className="size-[0.9em] shrink-0" strokeWidth={3} />}
          <span className="text-balance">{nameOf(room, id)}</span>
        </span>
        {revealed && (
          <span className="text-[1.75em] font-bold">
            <span className="text-[1.75em] font-black tabular-nums">{counts[id] ?? 0}</span> {counts[id] === 1 ? "stemme" : "stemmer"}
          </span>
        )}
      </div>
    );
  };
  return (
    <div className="flex flex-1 flex-col justify-center gap-8">
      <div className="mx-auto grid w-full max-w-360 grid-cols-[1fr_auto_1fr] items-center gap-12">
        {speaker(0)}
        <div key={turn.id} className="flex animate-in flex-col items-center gap-4 duration-300 fade-in zoom-in-95">
          <Person
            name={turn.mystery.name}
            photoUrl={turn.mystery.photoUrl}
            className="size-96 ring-4 ring-border [&_[data-slot=avatar-fallback]]:text-[4.5em]"
          />
          {turn.mystery.name && (
            <h1 className="max-w-120 text-center text-[3em] leading-tight font-black tracking-tight text-balance">{turn.mystery.name}</h1>
          )}
        </div>
        {speaker(1)}
      </div>
      <div className={cn("mx-auto flex w-full max-w-152 flex-col items-center gap-2", turn.status !== "voting" && "invisible")}>
        <div className="text-[1.75em] font-bold tabular-nums">
          {room.voted.length} / {voters} stemmer
        </div>
        <Progress value={voters ? (room.voted.length / voters) * 100 : 0} className="w-full [&_[data-slot=progress-track]]:h-2.5" />
      </div>
    </div>
  );
};

const Champion = ({ room }: ViewProps) => {
  const champion = room.ranking[0];
  return (
    <div className="flex flex-1 items-center justify-center gap-16">
      {champion && (
        <div className="flex animate-in flex-col items-center gap-4 duration-500 fade-in zoom-in-95">
          <Trophy className="size-24 text-primary" />
          <div className="text-center text-[4em] leading-tight font-black tracking-tight text-primary">
            <PlayerName room={room} id={champion} />
          </div>
        </div>
      )}
      <Board room={room} className="w-full max-w-168 text-[1.6em] [&_td]:px-[0.5em] [&_td]:py-[0.4em]" />
    </div>
  );
};

interface PresentPageProps {
  params: Promise<{ code: string }>;
}

const PresentPage = ({ params }: PresentPageProps) => {
  const { code } = use(params);
  const { room, error } = useRoom(code);
  const [adminKey] = useAdminKey(code);
  if (!room) return <main className="grid h-dvh place-items-center text-2xl text-muted-foreground">{error ?? "…"}</main>;
  return (
    <main className="flex min-h-dvh flex-col gap-6 p-8 text-[length:var(--u)] [--radius:calc(var(--u)*0.75)] [--spacing:calc(var(--u)*0.25)] [--u:clamp(8px,min(0.85vw,1.5dvh),32px)]">
      <header className="flex h-10 items-center gap-5 text-[1.25em] text-muted-foreground">
        <span className="flex-1">
          {room.phase === "playing" && room.turn && roundLabel(room)}
          {room.phase === "leaderboard" && `Runde ${room.round}`}
        </span>
        {room.phase !== "lobby" && <span className="font-mono font-bold tracking-widest">{room.code}</span>}
        {adminKey && room.phase !== "lobby" && (
          <Button
            variant="secondary"
            size="xl"
            className="h-11 px-5 text-[0.9em]"
            nativeButton={false}
            render={<a href={`/admin/${room.code}`} />}
          >
            <Smartphone /> Vert
          </Button>
        )}
      </header>
      {error && <p className="text-center text-[1.25em] text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} adminKey={adminKey} />}
      {room.phase === "playing" &&
        room.turn &&
        (room.turn.status === "intro" ? (
          <Presenters room={room} className="mx-auto w-full max-w-272 flex-1 justify-center text-[3.5em]" />
        ) : (
          <Turn room={room} />
        ))}
      {room.phase === "leaderboard" && (
        <div className="flex flex-1 items-center justify-center">
          <Board room={room} className="w-full max-w-176 text-[1.75em] [&_td]:px-[0.5em] [&_td]:py-[0.4em]" />
        </div>
      )}
      {room.phase === "finished" && <Champion room={room} />}
    </main>
  );
};

export default PresentPage;
