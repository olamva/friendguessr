"use client";

import { Check, Trophy } from "lucide-react";
import { use, useEffect, useState } from "react";
import { cn } from "cn";
import { nameOf, useRoom, voterIds } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, Qr, roundLabel, speakerTint, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface ViewProps {
  room: RoomView;
}

const Lobby = ({ room }: ViewProps) => {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return setOrigin(location.origin);
    fetch("/api/lan")
      .then((res) => res.json())
      .then(({ origin }) => setOrigin(origin));
  }, []);
  const joinUrl = `${origin}/play/${room.code}`;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10">
      <div className="flex items-center gap-10 lg:gap-16">
        {origin && <Qr url={joinUrl} className="size-[min(45vh,80vw)]" />}
        <div className="font-mono text-7xl font-black tracking-[0.2em] text-primary lg:text-9xl">{room.code}</div>
      </div>
      <div className="flex max-w-6xl flex-wrap justify-center gap-3">
        {room.players.map((p) => (
          <Badge key={p.id} variant="secondary" className="h-auto animate-in px-5 py-3 text-2xl fade-in zoom-in-95 lg:text-3xl">
            {nameOf(room, p.id)}
          </Badge>
        ))}
      </div>
    </div>
  );
};

const Turn = ({ room }: ViewProps) => {
  const turn = room.turn!;
  const revealed = turn.status === "revealed";
  const counts = voteCounts(turn.votes);
  const voters = voterIds(room).length;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-12 lg:gap-16">
      <div key={turn.id} className="flex animate-in flex-col items-center gap-6 duration-300 fade-in zoom-in-95">
        <Person
          name={turn.mystery.name}
          photoUrl={turn.mystery.photoUrl}
          className="size-48 ring-4 ring-border lg:size-64 [&_[data-slot=avatar-fallback]]:text-6xl"
        />
        {turn.mystery.name && <h1 className="text-center text-5xl font-black tracking-tight lg:text-7xl">{turn.mystery.name}</h1>}
      </div>
      {turn.status === "voting" && (
        <div className="flex w-full max-w-2xl flex-col items-center gap-3">
          <div className="text-3xl font-bold tabular-nums lg:text-4xl">
            {room.voted.length} / {voters} votes
          </div>
          <Progress value={voters ? (room.voted.length / voters) * 100 : 0} className="w-full [&_[data-slot=progress-track]]:h-3" />
        </div>
      )}
      <div className="grid w-full max-w-6xl grid-cols-2 gap-6">
        {turn.speakers.map((id, i) => {
          const owner = revealed && id === turn.ownerId;
          return (
            <Card
              key={id}
              className={cn(
                "transition-all duration-500",
                speakerTint[i],
                owner && "scale-[1.03] bg-good/20 text-good ring-4 ring-good",
                revealed && !owner && "bg-card text-muted-foreground",
              )}
            >
              <CardContent className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
                <span
                  className={cn("flex max-w-full items-center gap-3 text-4xl font-extrabold lg:text-5xl", !revealed && "text-foreground")}
                >
                  {owner && <Check className="size-12 shrink-0" strokeWidth={3} />}
                  <span className="text-balance">{nameOf(room, id)}</span>
                </span>
                {revealed && <span className="text-7xl font-black tabular-nums">{counts[id] ?? 0}</span>}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};

const Champion = ({ room }: ViewProps) => {
  const champion = room.ranking[0];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10">
      {champion && (
        <div className="flex animate-in flex-col items-center gap-4 duration-500 fade-in zoom-in-95">
          <Trophy className="size-20 text-primary" />
          <div className="text-center text-6xl font-black tracking-tight text-primary lg:text-8xl">{nameOf(room, champion)}</div>
        </div>
      )}
      <Board room={room} className="w-full max-w-4xl text-4xl [&_td]:px-4 [&_td]:py-4" />
    </div>
  );
};

interface PresentPageProps {
  params: Promise<{ code: string }>;
}

const PresentPage = ({ params }: PresentPageProps) => {
  const { code } = use(params);
  const { room, error } = useRoom(code);
  if (!room) return <main className="grid h-dvh place-items-center text-2xl text-muted-foreground">{error ?? "…"}</main>;
  return (
    <main className="flex min-h-dvh flex-col gap-8 p-8 lg:p-12">
      <header className="flex items-center justify-between text-xl text-muted-foreground lg:text-2xl">
        <span>
          {room.phase === "playing" &&
            room.turn &&
            (room.turn.tiebreak ? <Badge className="h-auto px-3 py-1 text-xl">Tiebreaker</Badge> : roundLabel(room))}
          {room.phase === "leaderboard" && `Round ${room.round}`}
        </span>
        {room.phase !== "lobby" && <span className="font-mono font-bold tracking-widest">{room.code}</span>}
      </header>
      {error && <p className="text-center text-xl text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} />}
      {room.phase === "playing" && room.turn && <Turn room={room} />}
      {room.phase === "leaderboard" && (
        <div className="flex flex-1 items-center justify-center">
          <Board room={room} className="w-full max-w-4xl text-4xl [&_td]:px-4 [&_td]:py-4" />
        </div>
      )}
      {room.phase === "finished" && <Champion room={room} />}
    </main>
  );
};

export default PresentPage;
