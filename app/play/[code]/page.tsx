"use client";

import { Check, Ear, Hourglass, Mic, Trophy, X } from "lucide-react";
import { use, useEffect, useState } from "react";
import { cn } from "cn";
import { post, saved, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, PlayerName, Presenters, roundLabel, speakerSolid } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
}

const Join = ({ room, onJoin }: JoinProps) =>
  room.players.length === 0 ? (
    <Status icon={<Hourglass />} text="Venter på spillere" />
  ) : (
    <div className="flex flex-col gap-3">
      <h2 className="py-2 text-center text-xl font-semibold">Hvem er du?</h2>
      {room.players.map((p) => (
        <Button key={p.id} variant="outline" size="xl" className="h-16 justify-start text-xl" onClick={() => onJoin(p.id)}>
          <PlayerName room={room} id={p.id} />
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
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="text-sm text-muted-foreground">{roundLabel(room)}</span>
        {turn.status === "intro" ? (
          <Presenters room={room} className="w-full pt-4 text-3xl" />
        ) : (
          <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-40 [&_[data-slot=avatar-fallback]]:text-4xl" />
        )}
        {turn.mystery.name && <h2 className="text-2xl font-extrabold tracking-tight text-balance">{turn.mystery.name}</h2>}
      </div>
      {onStage && turn.status !== "revealed" && <Status icon={<Mic />} text="Du er på scenen" className="text-primary" />}
      {!onStage && turn.status === "stage" && <Status icon={<Ear />} text="Lytt" />}
      {!onStage && turn.status === "voting" && (
        <div className="mt-auto flex flex-col gap-3">
          {turn.speakers.map((id, i) => (
            <Button
              key={id}
              className={cn(
                "h-24 justify-between rounded-2xl px-6 text-2xl font-bold text-background",
                speakerSolid[i],
                myPick && myPick !== id && "opacity-50",
                myPick === id && "ring-4 ring-foreground",
              )}
              aria-pressed={myPick === id}
              disabled={pending}
              onClick={() => vote(id)}
            >
              <PlayerName room={room} id={id} />
              {myPick === id && <Check className="size-7" strokeWidth={3} />}
            </Button>
          ))}
          {error && <p className="text-center text-sm text-bad">{error}</p>}
        </div>
      )}
      {turn.status === "revealed" && (
        <Card className={cn("mt-auto", !onStage && myPick && (right ? "bg-good/15 ring-good" : "bg-bad/15 ring-bad"))}>
          <CardContent className="flex flex-col items-center gap-2 py-2 text-center">
            <span className="text-sm text-muted-foreground">Ekte venn</span>
            <span className="text-3xl font-extrabold">
              <PlayerName room={room} id={turn.ownerId!} />
            </span>
            {onStage ? (
              <Badge variant="secondary" className="h-8 px-3 text-base">
                {received} {received === 1 ? "stemme" : "stemmer"}
              </Badge>
            ) : myPick ? (
              <Badge className={cn("h-8 px-3 text-base", right ? "bg-good text-background" : "bg-bad text-background")}>
                {right ? <Check /> : <X />}
                {right ? "+1" : "Feil"}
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
      "flex flex-1 flex-col items-center justify-center gap-3 text-xl font-semibold text-muted-foreground [&_svg]:size-10",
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center justify-between gap-2">
        <span className="font-mono text-lg font-bold tracking-widest text-muted-foreground">{room.code}</span>
        {known && (
          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate font-semibold">
              <PlayerName room={room} id={voterId} />
            </span>
            {room.phase !== "playing" && (
              <Button variant="ghost" size="lg" className="h-11 text-muted-foreground" onClick={() => join(null)}>
                Bytt
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="text-center text-sm text-bad">{error}</p>}
      {!known ? (
        <Join room={room} onJoin={join} />
      ) : room.phase === "lobby" ? (
        <Status icon={<Hourglass />} text="Venter på verten" />
      ) : room.phase === "playing" && room.turn ? (
        <Vote key={room.turn.id} room={room} voterId={voterId} />
      ) : (
        <>
          {room.phase === "finished" && room.ranking[0] && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <Trophy className="size-10 text-primary" />
              <span className="text-3xl font-black text-primary">
                <PlayerName room={room} id={room.ranking[0]} />
              </span>
            </div>
          )}
          {room.phase === "leaderboard" && <h2 className="text-center text-xl font-semibold">Runde {room.round}</h2>}
          <Board room={room} highlight={voterId} className="text-lg" />
        </>
      )}
    </main>
  );
};

export default PlayPage;
