"use client";

import { Check, Copy, Mic, Smartphone, Sparkles, Trophy, Users } from "lucide-react";
import { use, useEffect, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { nameOf, scraperStopped, useAdminKey, useFriends, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, Qr, StageBackdrop, roundLabel, speakerTint, voteCounts } from "@/components/game";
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

const tilts = ["-1.4deg", "1.1deg", "-0.8deg", "1.4deg", "-1deg", "0.9deg"];
const glows = ["bg-speaker-a/14", "bg-speaker-b/14", "bg-primary/14", "bg-good/14", "bg-rose-400/14", "bg-sky-400/14"];

interface ViewProps {
  room: RoomView;
}

interface HostPanelProps extends ViewProps {
  origin: string;
  adminKey: string;
}

const HostPanel = ({ room, origin, adminKey }: HostPanelProps) => {
  const friends = useFriends(room.code, adminKey);
  const url = ["localhost", "127.0.0.1"].includes(location.hostname) ? "" : ` --url ${location.origin}`;
  const command = `pnpm scrape --room ${room.code} --key ${adminKey}${url}`;
  const stopped = scraperStopped(room, friends);
  if (room.hostOnline && !stopped) return null;
  return (
    <Card className="fixed right-10 bottom-8 z-20 w-[25rem] rounded-3xl bg-card/90 shadow-2xl ring-1 ring-white/12 backdrop-blur-xl">
      <CardContent className="flex flex-col gap-3.5">
        {stopped && (
          <div className="flex items-center gap-2 rounded-xl bg-muted/90 py-1 pr-1 pl-3 font-mono text-xs ring-1 ring-white/8">
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{command}</span>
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
            {origin && <Qr url={`${origin}/admin/${room.code}#${adminKey}`} className="size-24 shrink-0 rounded-xl p-1" />}
            <div className="flex min-w-0 flex-col items-start gap-2.5">
              <span className="font-display text-lg leading-tight font-bold">Led spillet fra mobilen</span>
              <Button
                variant="secondary"
                size="lg"
                className="h-11 rounded-xl px-4 text-base font-semibold"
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
  const count = room.players.length;
  const dense = count >= 10;
  const medium = count >= 7 && count < 10;
  const gridClass =
    count <= 3
      ? "grid-cols-3 gap-6"
      : count <= 6
        ? "grid-cols-3 gap-6"
        : count <= 9
          ? "grid-cols-3 gap-5"
          : count <= 16
            ? "grid-cols-4 gap-4"
            : "grid-cols-5 gap-3";

  return (
    <div className="grid flex-1 grid-cols-[540px_1fr] items-stretch gap-12">
      <section className="flex flex-col justify-center gap-7">
        <div className="flex flex-col gap-3">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary/14 px-4 py-1.5 text-sm font-bold tracking-[0.18em] text-primary uppercase ring-1 ring-primary/30">
            <Sparkles className="size-4" /> Festspill
          </span>
          <h1 className="font-display text-[4.5rem] leading-[0.94] font-extrabold tracking-tight text-balance">
            Hvem kjenner <span className="text-primary">du?</span>
          </h1>
          <p className="text-2xl font-medium text-muted-foreground">To på scenen. Én snakker sant.</p>
        </div>

        <div className="relative flex flex-col items-center gap-6 rounded-[2rem] bg-card/85 p-7 shadow-2xl ring-1 ring-white/12 backdrop-blur-xl">
          <div className="spotlight-pulse pointer-events-none absolute -inset-4 -z-10 rounded-[2.5rem] bg-primary/12 blur-3xl" />
          <div className="rounded-3xl bg-white p-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
            {origin ? <Qr url={`${origin}/play/${room.code}`} className="size-[268px] rounded-xl" /> : <div className="size-[268px]" />}
          </div>
          <div className="flex w-full flex-col items-center gap-3.5">
            <span className={cn("max-w-full truncate font-mono text-2xl font-medium text-muted-foreground", !origin && "invisible")}>
              {origin.replace(/^https?:\/\//, "")}/play/
            </span>
            <div className="flex items-center gap-3" aria-label={`Romkode ${room.code}`}>
              {room.code.split("").map((char, idx) => (
                <span
                  key={idx}
                  className="flex size-[4.75rem] items-center justify-center rounded-2xl bg-primary/14 font-display text-6xl font-extrabold text-primary shadow-inner ring-1 ring-primary/40"
                >
                  {char}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={cn("flex min-w-0 flex-col gap-6", adminKey && "pb-52")}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-4xl font-extrabold tracking-tight">I rommet</h2>
            <span className="inline-flex items-center gap-2.5 rounded-full bg-secondary/90 px-5 py-2 font-display text-2xl font-extrabold tabular-nums ring-1 ring-white/10">
              <span className={cn("size-3 rounded-full", count > 0 ? "bg-good shadow-[0_0_12px_var(--good)]" : "bg-muted-foreground/50")} />
              {count} {count === 1 ? "spiller" : "spillere"}
            </span>
          </div>
          <span className="text-xl font-medium text-muted-foreground">
            {count < 3 ? "Skann QR-koden for å bli med" : "Klar til avspark!"}
          </span>
        </div>

        {count === 0 ? (
          <div className="relative flex flex-1 flex-col items-center justify-center gap-7 overflow-hidden rounded-[2.25rem] bg-card/55 p-12 text-center ring-1 ring-white/10 backdrop-blur-md">
            <div className="flex items-center -space-x-5">
              <div className="float-gentle flex size-28 items-center justify-center rounded-full bg-speaker-a/18 text-speaker-a ring-2 ring-speaker-a/35 backdrop-blur-sm">
                <Users className="size-12" />
              </div>
              <div className="float-gentle flex size-36 items-center justify-center rounded-full bg-primary/20 text-primary shadow-2xl ring-2 ring-primary/45 backdrop-blur-sm [animation-delay:0.4s]">
                <Mic className="size-16" />
              </div>
              <div className="float-gentle flex size-28 items-center justify-center rounded-full bg-speaker-b/18 text-speaker-b ring-2 ring-speaker-b/35 backdrop-blur-sm [animation-delay:0.8s]">
                <Sparkles className="size-12" />
              </div>
            </div>
            <div className="flex max-w-xl flex-col gap-3">
              <h3 className="font-display text-5xl font-extrabold tracking-tight">Scenen er klar!</h3>
              <p className="text-2xl text-muted-foreground">Skann QR-koden med mobilen for å hoppe inn før spillet starter.</p>
            </div>
          </div>
        ) : (
          <div className={cn("grid flex-1 content-center", gridClass)}>
            {room.players.map((p, i) => (
              <div
                key={p.id}
                style={{ "--tilt": tilts[i % tilts.length] } as CSSProperties}
                className={cn(
                  "player-enter relative flex min-w-0 overflow-hidden rounded-3xl bg-card/85 shadow-xl ring-1 ring-white/10 backdrop-blur-md",
                  dense
                    ? "flex-col items-center justify-center gap-3 px-4 py-5 text-center"
                    : medium
                      ? "items-center gap-4 px-5 py-5"
                      : "flex-col items-center justify-center gap-4 px-6 py-8 text-center",
                )}
              >
                <div
                  aria-hidden="true"
                  className={cn("pointer-events-none absolute -top-10 -right-10 size-32 rounded-full blur-2xl", glows[i % glows.length])}
                />
                <Person
                  name={p.name}
                  photoUrl={p.photoUrl}
                  className={cn(
                    "shrink-0 shadow-lg ring-2 ring-white/15",
                    dense
                      ? "size-16 [&_[data-slot=avatar-fallback]]:text-xl"
                      : medium
                        ? "size-20 [&_[data-slot=avatar-fallback]]:text-2xl"
                        : "size-28 [&_[data-slot=avatar-fallback]]:text-4xl",
                  )}
                />
                <span
                  className={cn(
                    "max-w-full truncate font-display font-extrabold tracking-tight",
                    dense ? "text-2xl" : medium ? "text-3xl" : "text-4xl",
                  )}
                >
                  {nameOf(room, p.id)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {adminKey && <HostPanel room={room} origin={origin} adminKey={adminKey} />}
    </div>
  );
};

const IntroStage = ({ room }: ViewProps) => {
  const turn = room.turn!;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="inline-flex items-center gap-2.5 rounded-full bg-primary/14 px-5 py-2 text-lg font-bold tracking-[0.18em] text-primary uppercase ring-1 ring-primary/35">
          <Mic className="size-5" /> På scenen nå
        </span>
      </div>
      <div className="grid w-full max-w-[1520px] grid-cols-[1fr_auto_1fr] items-center gap-10">
        {turn.speakers.map((id, i) => {
          const player = room.players.find((p) => p.id === id);
          return (
            <div key={id} className="contents">
              {i === 1 && (
                <div className="flex size-28 items-center justify-center rounded-full bg-primary font-display text-4xl font-black tracking-tight text-primary-foreground shadow-[0_0_60px_rgba(250,204,72,0.45)]">
                  VS
                </div>
              )}
              <div
                className={cn(
                  "player-enter relative flex min-w-0 flex-col items-center justify-center gap-7 overflow-hidden rounded-[2.5rem] px-10 py-14 text-center shadow-2xl backdrop-blur-md",
                  speakerTint[i],
                )}
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute top-1/3 left-1/2 size-64 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl",
                    i === 0 ? "bg-speaker-a/25" : "bg-speaker-b/25",
                  )}
                />
                <Person
                  name={player?.name}
                  photoUrl={player?.photoUrl}
                  className={cn(
                    "size-52 shadow-2xl ring-4 [&_[data-slot=avatar-fallback]]:text-6xl",
                    i === 0 ? "ring-speaker-a/50" : "ring-speaker-b/50",
                  )}
                />
                <span className="max-w-full truncate font-display text-7xl font-extrabold tracking-tight text-foreground">
                  {nameOf(room, id)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-2xl font-medium text-muted-foreground">Gjør dere klare — mysteriepersonen kommer snart</p>
    </div>
  );
};

const TurnStage = ({ room }: ViewProps) => {
  const turn = room.turn!;
  const revealed = turn.status === "revealed";
  const counts = voteCounts(turn.votes);
  const totalVotes = turn.speakers.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
  const player = (id: string) => room.players.find((p) => p.id === id);

  const speaker = (i: number) => {
    const id = turn.speakers[i];
    const owner = revealed && id === turn.ownerId;
    const count = counts[id] ?? 0;
    return (
      <div
        key={id}
        className={cn(
          "relative flex min-h-[26rem] min-w-0 flex-col items-center justify-center gap-5 overflow-hidden rounded-[2.25rem] px-8 py-10 text-center shadow-2xl backdrop-blur-md transition-all duration-500",
          !revealed && speakerTint[i],
          owner && "winner-pop scale-[1.04] bg-good/18 text-good shadow-[0_0_80px_rgba(52,211,153,0.25)] ring-4 ring-good",
          revealed && !owner && "bg-card/70 text-muted-foreground opacity-80 ring-1 ring-white/10",
        )}
      >
        {owner && (
          <span className="inline-flex items-center gap-2 rounded-full bg-good px-5 py-1.5 font-display text-xl font-extrabold tracking-wide text-background uppercase">
            <Check className="size-6" strokeWidth={3} /> Ekte venn
          </span>
        )}
        <Person
          name={player(id)?.name}
          photoUrl={player(id)?.photoUrl}
          className={cn(
            "size-36 shadow-xl ring-4 [&_[data-slot=avatar-fallback]]:text-4xl",
            owner ? "ring-good/70" : !revealed ? (i === 0 ? "ring-speaker-a/45" : "ring-speaker-b/45") : "ring-white/15",
          )}
        />
        <span
          className={cn(
            "max-w-full truncate font-display text-6xl font-extrabold tracking-tight",
            !revealed && "text-foreground",
            owner && "text-foreground",
          )}
        >
          {nameOf(room, id)}
        </span>
        {revealed && (
          <div className="flex items-baseline gap-2.5 pt-1">
            <span className={cn("font-display text-7xl font-black tabular-nums", owner ? "text-good" : "text-foreground")}>{count}</span>
            <span className="text-3xl font-bold">{count === 1 ? "stemme" : "stemmer"}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col justify-center gap-10">
      <div className="mx-auto grid w-full max-w-[1680px] grid-cols-[1fr_auto_1fr] items-center gap-12">
        {speaker(0)}
        <div key={turn.id} className="relative flex animate-in flex-col items-center gap-6 duration-300 fade-in zoom-in-95">
          <div
            aria-hidden="true"
            className={cn(
              "spotlight-pulse pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[min(56vh,34vw)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl",
              revealed ? "bg-good/20" : "bg-primary/18",
            )}
          />
          <Person
            name={turn.mystery.name}
            photoUrl={turn.mystery.photoUrl}
            className={cn(
              "size-[min(48vh,30vw)] shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-4 [&_[data-slot=avatar-fallback]]:text-8xl",
              revealed ? "ring-good/60" : "ring-primary/45",
            )}
          />
          {revealed && turn.mystery.name ? (
            <h1 className="max-w-[32vw] text-center font-display text-6xl font-extrabold tracking-tight text-balance">
              {turn.mystery.name}
            </h1>
          ) : (
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="rounded-full bg-primary/16 px-7 py-2.5 font-display text-3xl font-extrabold text-primary ring-1 ring-primary/35">
                Hvem kjenner personen?
              </span>
              <span className="text-2xl font-medium text-muted-foreground">Stem på mobilen nå</span>
            </div>
          )}
        </div>
        {speaker(1)}
      </div>
      {revealed && totalVotes > 0 && (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          <div className="flex h-5 w-full overflow-hidden rounded-full bg-secondary/90 p-1 ring-1 ring-white/10">
            {turn.speakers.map((id, i) => {
              const share = ((counts[id] ?? 0) / totalVotes) * 100;
              if (!share) return null;
              const owner = id === turn.ownerId;
              return (
                <div
                  key={id}
                  style={{ width: `${share}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-700",
                    owner ? "bg-good" : i === 0 ? "bg-speaker-a/75" : "bg-speaker-b/75",
                  )}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-xl font-semibold text-muted-foreground tabular-nums">
            <span>
              {nameOf(room, turn.speakers[0])} · {Math.round(((counts[turn.speakers[0]] ?? 0) / totalVotes) * 100)}%
            </span>
            <span>
              {Math.round(((counts[turn.speakers[1]] ?? 0) / totalVotes) * 100)}% · {nameOf(room, turn.speakers[1])}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

const LeaderboardStage = ({ room }: ViewProps) => {
  const twoCols = room.ranking.length > 7;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="rounded-full bg-primary/14 px-5 py-1.5 text-lg font-bold tracking-[0.18em] text-primary uppercase ring-1 ring-primary/30">
          Etter runde {room.round}
        </span>
        <h1 className="font-display text-6xl font-extrabold tracking-tight">Stillingsoversikt</h1>
      </div>
      <Board
        room={room}
        columns={twoCols ? 2 : 1}
        className={cn("w-full rounded-[2rem] py-5", twoCols ? "max-w-[1380px] text-[1.9rem]" : "max-w-4xl text-[2.2rem]")}
      />
    </div>
  );
};

const ChampionStage = ({ room }: ViewProps) => {
  const champion = room.ranking[0];
  const winner = room.players.find((p) => p.id === champion);
  const twoCols = room.ranking.length > 8;
  return (
    <div className="mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-[minmax(440px,0.9fr)_1.25fr] items-center gap-16">
      {champion && (
        <div className="winner-pop relative flex flex-col items-center justify-center gap-6 rounded-[2.5rem] bg-card/80 px-10 py-14 text-center shadow-2xl ring-2 ring-primary/40 backdrop-blur-xl">
          <div
            aria-hidden="true"
            className="spotlight-pulse pointer-events-none absolute top-1/3 left-1/2 -z-10 size-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/28 blur-3xl"
          />
          <span className="inline-flex items-center gap-2.5 rounded-full bg-primary px-6 py-2 font-display text-xl font-extrabold tracking-widest text-primary-foreground uppercase">
            <Trophy className="size-6" /> Vinner
          </span>
          <Person
            name={winner?.name}
            photoUrl={winner?.photoUrl}
            className="size-52 shadow-[0_0_70px_rgba(250,204,72,0.35)] ring-4 ring-primary [&_[data-slot=avatar-fallback]]:text-6xl"
          />
          <h1 className="max-w-full truncate font-display text-7xl font-extrabold tracking-tight text-primary">{nameOf(room, champion)}</h1>
          <span className="rounded-full bg-primary/14 px-6 py-2 font-display text-3xl font-extrabold text-foreground tabular-nums ring-1 ring-primary/30">
            {room.points[champion] ?? 0} poeng
          </span>
        </div>
      )}
      <Board
        room={room}
        highlight={champion}
        columns={twoCols ? 2 : 1}
        className={cn("w-full rounded-[2rem] py-5", twoCols ? "text-[1.65rem]" : "text-[2rem]")}
      />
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
  if (!room) {
    return (
      <main className="relative grid h-dvh place-items-center text-2xl text-muted-foreground">
        <StageBackdrop />
        {error ?? "…"}
      </main>
    );
  }
  return (
    <main className="relative flex min-h-dvh flex-col gap-6 px-12 py-9">
      <StageBackdrop />
      {room.phase !== "lobby" && (
        <header className="flex h-14 items-center gap-5">
          <div className="flex flex-1 items-center gap-4">
            <span className="font-display text-2xl font-extrabold tracking-tight text-foreground/90">
              Hvem kjenner <span className="text-primary">du?</span>
            </span>
            <span className="rounded-full bg-card/85 px-5 py-1.5 text-xl font-semibold text-muted-foreground ring-1 ring-white/10">
              {room.phase === "playing" && room.turn && roundLabel(room)}
              {room.phase === "leaderboard" && `Runde ${room.round}`}
              {room.phase === "finished" && "Finale"}
            </span>
          </div>
          <span className="rounded-full bg-primary/14 px-5 py-1.5 font-mono text-2xl font-extrabold tracking-[0.22em] text-primary ring-1 ring-primary/30">
            {room.code}
          </span>
          {adminKey && (
            <Button variant="secondary" size="xl" className="rounded-xl" nativeButton={false} render={<a href={`/admin/${room.code}`} />}>
              <Smartphone /> Vert
            </Button>
          )}
        </header>
      )}
      {error && <p className="text-center text-xl text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} adminKey={adminKey} />}
      {room.phase === "playing" && room.turn && (room.turn.status === "intro" ? <IntroStage room={room} /> : <TurnStage room={room} />)}
      {room.phase === "leaderboard" && <LeaderboardStage room={room} />}
      {room.phase === "finished" && <ChampionStage room={room} />}
    </main>
  );
};

export default PresentPage;
