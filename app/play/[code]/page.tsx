"use client";

import { Monitor } from "lucide-react";
import { use } from "react";
import { usePlayer, useRoom } from "@/lib/client";
import { useT } from "@/lib/lang";
import type { RoomView } from "@/lib/types";
import { Board, CastButton, HomeButton, Loading, PlayerName, Podium, RoomMissing } from "@/components/game";
import { JoinPicker, PlayerTurn, Waiting } from "@/components/player";
import { StackingShapes } from "@/components/stacking-shapes";
import { Button } from "@/components/ui/button";

interface PlayHeaderProps {
  room: RoomView;
  playerId: string | null;
  canChange: boolean;
  onLeave: () => void;
}

const PlayHeader = ({ room, playerId, canChange, onLeave }: PlayHeaderProps) => {
  const t = useT();
  return (
    <header className="flex h-12 items-center gap-2">
      <span className="flex-1 font-mono text-lg font-semibold tracking-widest text-muted-foreground">
        {room.phase === "lobby" && room.code}
      </span>
      <Button
        variant="ghost"
        size="lg"
        className="hidden h-11 md:inline-flex"
        nativeButton={false}
        render={<a href={`/present/${room.code}`} />}
      >
        <Monitor /> {t.tvView}
      </Button>
      <CastButton code={room.code} />
      {playerId && (
        <div className="flex min-w-0 items-center gap-1">
          <PlayerName room={room} id={playerId} className="font-medium" />
          {canChange && (
            <Button variant="ghost" size="lg" className="h-11 text-base text-muted-foreground" onClick={onLeave}>
              {t.change}
            </Button>
          )}
        </div>
      )}
    </header>
  );
};

interface PlayPageProps {
  params: Promise<{ code: string }>;
}

const PlayPage = ({ params }: PlayPageProps) => {
  const t = useT();
  const { code } = use(params);
  const { room, error, missing } = useRoom(code);
  const { ready, playerId, join, leave } = usePlayer(code, room);

  if (!ready) return null;
  const closed = missing && room?.phase === "lobby" && !!playerId;
  if (missing && !closed) return <RoomMissing code={code} />;
  if (!room) return <Loading error={error} />;
  const live = room.phase === "playing" || room.phase === "leaderboard";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <PlayHeader room={room} playerId={playerId} canChange={!live && !closed} onLeave={leave} />
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {!playerId ? (
        <JoinPicker room={room} onJoin={join} heading />
      ) : room.phase === "lobby" ? (
        <Waiting title={closed ? t.roomClosedTitle : t.youAreIn} visual={<StackingShapes broken={closed} />}>
          {closed && (
            <>
              <p className="-mt-6 text-balance text-muted-foreground">{t.roomClosedText}</p>
              <HomeButton />
            </>
          )}
        </Waiting>
      ) : room.phase === "playing" && room.turn ? (
        <PlayerTurn key={room.turn.id} room={room} voterId={playerId} />
      ) : (
        <div className="flex flex-col gap-6 pt-6">
          <Podium room={room} highlight={playerId} className="text-lg" />
          {room.phase === "finished" && (
            <>
              <Board room={room} highlight={playerId} className="text-lg" />
              <HomeButton />
            </>
          )}
        </div>
      )}
    </main>
  );
};

export default PlayPage;
