"use client";

import { Check, Trophy, X } from "lucide-react";
import { use, useEffect, useState } from "react";
import { cn } from "cn";
import { nameOf, useRoom, voterIds } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, Qr, roundLabel, speakerSolid, speakerTint, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface ViewProps {
  room: RoomView;
}

const Lobby = ({ room }: ViewProps) => {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  const joinUrl = `${origin}/play/${room.code}`;
  return (
    <div className="grid flex-1 items-center gap-10 lg:grid-cols-[auto_1fr] lg:gap-16">
      <div className="flex flex-col items-center gap-4">
        {origin && <Qr url={joinUrl} className="size-64 lg:size-80" />}
        <div className="font-mono text-6xl font-black tracking-[0.2em] text-primary lg:text-8xl">{room.code}</div>
      </div>
      <div className="flex flex-wrap content-center gap-3">
        {room.players.map((p) => (
          <Badge key={p.id} variant="secondary" className="h-auto animate-in px-5 py-3 text-2xl fade-in zoom-in-95 lg:text-3xl">{p.name}</Badge>
        ))}
      </div>
    </div>
  );
};

const Turn = ({ room }: ViewProps) => {
  const turn = room.turn!;
  const revealed = turn.status === "revealed";
  const counts = voteCounts(turn.votes);
  const total = Object.keys(turn.votes).length;
  const voters = voterIds(room).length;
  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-8">
      <div key={turn.id} className="flex animate-in flex-col items-center gap-6 duration-300 fade-in zoom-in-95">
        <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-48 ring-4 ring-border lg:size-64 [&_[data-slot=avatar-fallback]]:text-6xl" />
        <h1 className="text-center text-5xl font-black tracking-tight lg:text-7xl">{turn.mystery.name}</h1>
      </div>
      {turn.status === "voting" && (
        <div className="flex w-full max-w-2xl flex-col items-center gap-3">
          <div className="text-3xl font-bold tabular-nums lg:text-4xl">{room.voted.length} / {voters} votes</div>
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
                owner && "scale-[1.02] bg-good/15 text-good ring-2 ring-good",
                revealed && !owner && "opacity-50",
              )}
            >
              <CardContent className="flex flex-col items-center gap-4 py-4 text-center">
                <div className="flex items-center gap-3">
                  <span className={cn("grid size-10 place-items-center rounded-full text-xl font-black text-background", owner ? "bg-good" : speakerSolid[i])}>{"AB"[i]}</span>
                  <span className="text-3xl font-extrabold text-foreground lg:text-4xl">{nameOf(room, id)}</span>
                </div>
                {revealed && (
                  <>
                    <div className="text-6xl font-black tabular-nums text-foreground">{counts[id] ?? 0}</div>
                    <Progress value={total ? ((counts[id] ?? 0) / total) * 100 : 0} className="w-full [&_[data-slot=progress-indicator]]:bg-current [&_[data-slot=progress-track]]:h-2" />
                    <Badge className={cn("h-auto px-4 py-1.5 text-2xl [&>svg]:size-6!", owner ? "bg-good text-background" : "bg-bad/20 text-bad")}>
                      {owner ? <Check /> : <X />}
                      {owner ? "Real friend" : "Bluff"}
                    </Badge>
                  </>
                )}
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
        <span className="font-bold text-foreground">Who Do You Know?</span>
        {room.phase === "playing" && room.turn && (
          room.turn.tiebreak ? <Badge className="h-auto px-3 py-1 text-xl">Tiebreaker</Badge> : <span>{roundLabel(room)}</span>
        )}
        {room.phase === "leaderboard" && <span>Round {room.round}</span>}
        {room.phase !== "lobby" && <span className="font-mono font-bold tracking-widest">{room.code}</span>}
      </header>
      {error && <p className="text-center text-xl text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} />}
      {room.phase === "playing" && room.turn && <Turn room={room} />}
      {room.phase === "leaderboard" && (
        <div className="flex flex-1 items-center justify-center"><Board room={room} className="w-full max-w-4xl text-4xl [&_td]:px-4 [&_td]:py-4" /></div>
      )}
      {room.phase === "finished" && <Champion room={room} />}
    </main>
  );
};

export default PresentPage;
