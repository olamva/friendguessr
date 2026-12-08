"use client";

import { Check, Eye, EyeOff, Mic, Minus, Monitor, X } from "lucide-react";
import { use, useState } from "react";
import { cn } from "cn";
import { castVote, saved, usePlayer, useRoom } from "@/lib/client";
import { fullPhoto } from "@/lib/facebook";
import type { RoomView } from "@/lib/types";
import { BallotDrop, Board, CastButton, Mystery, PlayerName, Podium, Presenters, StackingShapes, voteCounts } from "@/components/game";
import { JoinPicker, OnStage } from "@/components/player";
import { Button } from "@/components/ui/button";

interface WaitingProps {
  visual: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}

const Waiting = ({ visual, title, children }: WaitingProps) => (
  <div className="flex flex-1 animate-in flex-col items-center justify-center gap-10 text-center fade-in">
    {visual}
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    {children}
  </div>
);

interface VoteProps {
  room: RoomView;
  voterId: string;
}

const Vote = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [selected, setSelected] = useState<string>();
  const [locked, setLocked] = useState(false);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    const result = await castVote(room.code, turn.id, voterId, selected!);
    if (result.ok) [result.choice && setChoice(result.choice), setLocked(true)];
    else setError(result.error);
    setPending(false);
  };

  if (locked || choice || room.voted.includes(voterId))
    return (
      <Waiting visual={<BallotDrop />} title="Stemmen din er levert!">
        {choice && (
          <div className="flex w-full flex-col items-center">
            <div className="w-full pb-3 [clip-path:inset(0)]" aria-hidden={!shown}>
              <div
                className={cn(
                  "flex h-12 items-center justify-center text-lg font-medium transition-transform duration-300 ease-out motion-reduce:transition-none",
                  !shown && "translate-y-15",
                )}
              >
                <PlayerName room={room} id={choice} />
              </div>
            </div>
            <Button variant="outline" size="lg" className="h-11 px-4" onClick={() => setShown((v) => !v)}>
              <span className="grid *:col-start-1 *:row-start-1 *:inline-flex *:items-center *:justify-center *:gap-1.5">
                <span className={cn(shown && "invisible")}>
                  <Eye /> Vis valget mitt
                </span>
                <span className={cn(!shown && "invisible")}>
                  <EyeOff /> Skjul valget
                </span>
              </span>
            </Button>
          </div>
        )}
      </Waiting>
    );

  return (
    <div className="flex flex-1 animate-in flex-col gap-6 fade-in">
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <Mystery
          name={turn.mystery.name}
          photoUrl={fullPhoto(turn.mystery.photoUrl)}
          className="photo-reveal size-40 [&_[data-slot=avatar-fallback]]:text-5xl"
        />
        <h1 className="text-xl font-semibold tracking-tight">Hvem kjenner personen?</h1>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        {turn.speakers.map((id) => (
          <Button
            key={id}
            variant={selected === id ? "secondary" : "outline"}
            className={cn("h-20 justify-between rounded-xl px-5 text-xl", selected === id && "ring-2 ring-ring")}
            aria-pressed={selected === id}
            disabled={pending}
            onClick={() => [setSelected(id), setError(undefined)]}
          >
            <PlayerName room={room} id={id} />
            {selected === id && <Check className="size-6" />}
          </Button>
        ))}
        <Button className="h-20 rounded-xl text-xl" disabled={!selected || pending} onClick={confirm}>
          Stem
        </Button>
        {error && <p className="text-center text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
};

const votesLabel = (n: number) => `${n} ${n === 1 ? "stemme" : "stemmer"}`;

const Reveal = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const counts = voteCounts(turn.votes);
  const pick = turn.votes[voterId];
  const received = counts[voterId] ?? 0;
  const right = turn.speakers.includes(voterId) || !pick ? undefined : pick === turn.ownerId;
  const [Icon, title, points] = turn.speakers.includes(voterId)
    ? [Mic, votesLabel(received), received]
    : right
      ? [Check, "Riktig!", 1]
      : [pick ? X : Minus, pick ? "Feil" : "Ingen stemme", 0];
  return (
    <div className={cn("flex flex-1 flex-col items-center justify-center gap-10 text-center", right !== undefined && "text-white")}>
      <div
        className={cn(
          "fixed inset-0 -z-10 animate-in duration-300 fade-in",
          right === true && "bg-green-600",
          right === false && "bg-red-600",
        )}
      />
      <div className="flex animate-in flex-col items-center gap-5 duration-500 fade-in zoom-in-75">
        <span className="grid size-28 place-items-center rounded-full bg-white/20">
          <Icon className="size-16" strokeWidth={3} />
        </span>
        <h1 className="text-5xl font-black tracking-tight">{title}</h1>
        <span className="rounded-full bg-black/20 px-4 py-1.5 text-xl font-bold tabular-nums">+{points} poeng</span>
      </div>
      <div
        className={cn(
          "flex w-full animate-in flex-col gap-4 rounded-xl p-4 text-left delay-150 duration-500 fade-in fill-mode-both slide-in-from-bottom-4",
          right === undefined ? "bg-card" : "bg-black/20",
        )}
      >
        <div className="flex items-center gap-3">
          <Mystery
            name={turn.mystery.name}
            photoUrl={fullPhoto(turn.mystery.photoUrl)}
            className="size-16 [&_[data-slot=avatar-fallback]]:text-xl"
          />
          <div className="flex min-w-0 flex-col">
            <span className="text-sm opacity-70">Ekte venn</span>
            <span className="text-xl font-semibold">
              <PlayerName room={room} id={turn.ownerId!} />
            </span>
            <span className="text-sm opacity-70">{turn.mystery.name}</span>
          </div>
        </div>
        <div className="flex flex-col border-t border-current/15 pt-3">
          {turn.speakers.map((id) => (
            <div key={id} className="flex items-center justify-between py-1">
              <PlayerName room={room} id={id} />
              <span className="opacity-70 tabular-nums">{votesLabel(counts[id] ?? 0)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Turn = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  if (turn.status === "revealed") return <Reveal room={room} voterId={voterId} />;
  if (turn.speakers.includes(voterId)) return <OnStage room={room} voterId={voterId} />;
  if (turn.status === "voting") return <Vote room={room} voterId={voterId} />;
  return (
    <div className="flex flex-1 flex-col justify-center">
      <Presenters room={room} className="text-2xl" />
    </div>
  );
};

interface PlayPageProps {
  params: Promise<{ code: string }>;
}

const PlayPage = ({ params }: PlayPageProps) => {
  const { code } = use(params);
  const { room, error } = useRoom(code);
  const { ready, playerId, join, leave } = usePlayer(code, room);

  if (!ready) return null;
  if (!room) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error ?? "…"}</main>;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center gap-2">
        <span className="flex-1 font-mono text-lg font-semibold tracking-widest text-muted-foreground">{room.code}</span>
        <Button
          variant="ghost"
          size="lg"
          className="hidden h-11 md:inline-flex"
          nativeButton={false}
          render={<a href={`/present/${room.code}`} />}
        >
          <Monitor /> TV-visning
        </Button>
        <CastButton code={room.code} />
        {playerId && (
          <div className="flex min-w-0 items-center gap-1">
            <PlayerName room={room} id={playerId} className="font-medium" />
            {room.phase !== "playing" && (
              <Button variant="ghost" size="lg" className="h-11 text-base text-muted-foreground" onClick={leave}>
                Bytt
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {!playerId ? (
        <JoinPicker room={room} onJoin={join} heading />
      ) : room.phase === "lobby" ? (
        <Waiting title="Du er med" visual={<StackingShapes />} />
      ) : room.phase === "playing" && room.turn ? (
        <Turn key={room.turn.id} room={room} voterId={playerId} />
      ) : (
        <div className="flex flex-col gap-6 pt-6">
          <Podium room={room} highlight={playerId} className="text-lg" />
          {room.phase === "finished" && <Board room={room} highlight={playerId} className="text-lg" />}
        </div>
      )}
    </main>
  );
};

export default PlayPage;
