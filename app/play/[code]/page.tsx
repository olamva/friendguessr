"use client";

import { Monitor } from "lucide-react";
import { use } from "react";
import { usePlayer, useRoom } from "@/lib/client";
import { useT } from "@/lib/lang";
import type { RoomView } from "@/lib/types";
import { Board, CastButton, HomeButton, Loading, Podium, RoomMissing } from "@/components/game";
import { JoinPicker, PlayerTurn, Waiting } from "@/components/player";
import { StackingShapes } from "@/components/stacking-shapes";
import { Button } from "@/components/ui/button";

interface PlayHeaderProps {
  room: RoomView;
  joined: boolean;
}

const PlayHeader = ({ room, joined }: PlayHeaderProps) => {
  const t = useT();
  return (
    <header className="flex h-12 items-center gap-2">
      <span className="flex-1 font-mono text-lg font-semibold tracking-widest text-muted-foreground">
        {room.phase === "lobby" && !joined && room.code}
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
  const { ready, playerId, join } = usePlayer(code, room);

  if (!ready) return null;
  const closed = missing && room?.phase === "lobby" && !!playerId;
  if (missing && !closed) return <RoomMissing code={code} />;
  if (!room) return <Loading error={error} />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <PlayHeader room={room} joined={!!playerId} />
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {!playerId && room.phase === "finished" ? (
        <div className="flex flex-col gap-6 pt-6">
          <h1 className="text-center text-3xl font-black tracking-tight">{t.gameOver}</h1>
          <Podium room={room} className="text-lg" />
          <Board room={room} className="text-lg" />
          <HomeButton />
        </div>
      ) : !playerId ? (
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
