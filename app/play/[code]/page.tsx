"use client";

import { Check, Ear, Mic, Trophy, X } from "lucide-react";
import { use, useEffect, useState } from "react";
import { cn } from "cn";
import { nameOf, post, saved, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, roundLabel, speakerSolid } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
}

const Join = ({ room, onJoin }: JoinProps) =>
  room.players.length === 0 ? (
    <Status icon={<Ear />} text="Waiting for players" />
  ) : (
    <div className="flex flex-col gap-2">
      <h2 className="py-2 text-center text-lg font-semibold">Who are you?</h2>
      {room.players.map((p) => (
        <Button key={p.id} variant="outline" className="h-14 justify-start text-lg" onClick={() => onJoin(p.id)}>
          {nameOf(room, p.id)}
        </Button>
      ))}
    </div>
  );

interface VoteProps {
  room: RoomView;
  voterId: string;
}

const Vote = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const onStage = turn.speakers.includes(voterId);
  const myPick = turn.votes[voterId] ?? choice;
  const right = myPick === turn.ownerId;
  const received = Object.values(turn.votes).filter((id) => id === voterId).length;

  const vote = async (id: string) => {
    setPending(true);
    try {
      await post(`/api/rooms/${room.code}/vote`, { voterId, choice: id });
      saved.set(`vote:${turn.id}`, id);
      [setChoice(id), setError(undefined)];
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-1 animate-in flex-col gap-4 fade-in">
      <Card size="sm">
        <CardContent className="flex items-center gap-4">
          <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-16 [&_[data-slot=avatar-fallback]]:text-xl" />
          <div className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">{roundLabel(room)}</span>
            {turn.mystery.name && <h2 className="truncate text-xl font-extrabold tracking-tight">{turn.mystery.name}</h2>}
          </div>
        </CardContent>
      </Card>
      {onStage && turn.status !== "revealed" && <Status icon={<Mic />} text="You are on stage" className="bg-primary/15 text-primary" />}
      {!onStage && turn.status === "stage" && <Status icon={<Ear />} text="Listen" />}
      {!onStage && turn.status === "voting" && (
        <div className="mt-auto flex flex-col gap-3">
          {turn.speakers.map((id, i) => (
            <Button
              key={id}
              className={cn(
                "h-20 justify-between px-6 text-xl font-bold text-background active:scale-[0.98]",
                speakerSolid[i],
                myPick && myPick !== id && "opacity-50",
                myPick === id && "ring-3 ring-foreground",
              )}
              aria-pressed={myPick === id}
              disabled={pending}
              onClick={() => vote(id)}
            >
              {nameOf(room, id)}
              {myPick === id && <Check className="size-6" />}
            </Button>
          ))}
          {error && <p className="text-center text-sm text-bad">{error}</p>}
        </div>
      )}
      {turn.status === "revealed" && (
        <Card className={cn(onStage ? "" : myPick && (right ? "bg-good/15 ring-good" : "bg-bad/15 ring-bad"))}>
          <CardContent className="flex flex-col items-center gap-2 text-center">
            <span className="text-sm text-muted-foreground">Real friend</span>
            <span className="text-2xl font-extrabold">{nameOf(room, turn.ownerId!)}</span>
            {onStage ? (
              <Badge variant="secondary" className="h-7 px-3 text-sm">
                {received} {received === 1 ? "vote" : "votes"}
              </Badge>
            ) : myPick ? (
              <Badge className={cn("h-7 px-3 text-sm", right ? "bg-good text-background" : "bg-bad text-background")}>
                {right ? <Check /> : <X />}
                {right ? "+1" : "Wrong"}
              </Badge>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

interface StatusProps {
  icon: React.ReactNode;
  text: string;
  className?: string;
}

const Status = ({ icon, text, className }: StatusProps) => (
  <div
    className={cn(
      "flex items-center justify-center gap-2 rounded-xl bg-muted py-4 text-lg font-semibold text-muted-foreground [&_svg]:size-5",
      className,
    )}
  >
    {icon}
    {text}
  </div>
);

interface PlayPageProps {
  params: Promise<{ code: string }>;
}

const PlayPage = ({ params }: PlayPageProps) => {
  const { code } = use(params);
  const { room, error } = useRoom(code);
  const [voterId, setVoterId] = useState<string | null>();
  useEffect(() => setVoterId(saved.get(`voter:${code}`)), [code]);

  if (voterId === undefined) return null;
  if (!room) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error ?? "…"}</main>;

  const join = (id: string | null) => {
    saved.set(`voter:${code}`, id);
    setVoterId(id);
  };
  const known = voterId && room.players.some((p) => p.id === voterId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex h-9 items-center justify-between gap-2">
        <Badge variant="outline" className="h-7 px-3 font-mono text-sm tracking-widest">
          {room.code}
        </Badge>
        {known && (
          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate text-sm font-medium">{nameOf(room, voterId)}</span>
            {room.phase !== "playing" && (
              <Button variant="ghost" size="sm" onClick={() => join(null)}>
                Switch
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="text-center text-sm text-bad">{error}</p>}
      {!known ? (
        <Join room={room} onJoin={join} />
      ) : room.phase === "lobby" ? (
        <Status icon={<Check />} text="Waiting for host" />
      ) : room.phase === "playing" && room.turn ? (
        <Vote key={room.turn.id} room={room} voterId={voterId} />
      ) : (
        <>
          {room.phase === "finished" && room.ranking[0] && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 text-center">
                <Trophy className="size-10 text-primary" />
                <span className="text-3xl font-black text-primary">{nameOf(room, room.ranking[0])}</span>
              </CardContent>
            </Card>
          )}
          {room.phase === "leaderboard" && <h2 className="text-center text-lg font-semibold">Round {room.round}</h2>}
          <Board room={room} highlight={voterId} />
        </>
      )}
    </main>
  );
};

export default PlayPage;
