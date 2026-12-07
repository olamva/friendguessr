"use client";

import QRCode from "qrcode";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "cn";
import { nameOf } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

export const roundLabel = (room: RoomView) =>
  room.turn?.tiebreak ? "Omspill" : `Runde ${room.turn?.round} · Tur ${room.turnNumber} av ${room.turnsInRound}`;

export const voteCounts = (votes: Record<string, string>) =>
  Object.values(votes).reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

interface PersonProps {
  name?: string;
  photoUrl?: string;
  className?: string;
}

export const Person = ({ name, photoUrl, className }: PersonProps) => (
  <Avatar className={className}>
    <AvatarImage src={photoUrl} alt={name ?? "Mysterieperson"} referrerPolicy="no-referrer" />
    <AvatarFallback className="font-medium">
      {name
        ? name
            .split(/\s+/)
            .map((part) => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()
        : "?"}
    </AvatarFallback>
  </Avatar>
);

interface QrProps {
  url: string;
  className?: string;
}

export const Qr = ({ url, className }: QrProps) => {
  const [src, setSrc] = useState<string>();
  useEffect(() => void QRCode.toDataURL(url, { margin: 2, width: 640 }).then(setSrc), [url]);
  return src ? <img src={src} alt={url} className={cn("rounded-lg bg-white", className)} /> : null;
};

interface PlayerNameProps {
  room: Pick<RoomView, "players">;
  id: string;
  className?: string;
}

export const PlayerName = ({ room, id, className }: PlayerNameProps) => {
  const player = room.players.find((p) => p.id === id);
  return (
    <span className={cn("inline-flex max-w-full min-w-0 items-center gap-[0.5em]", className)}>
      <Person name={player?.name} photoUrl={player?.photoUrl} className="size-[1.5em] [&_[data-slot=avatar-fallback]]:text-[0.5em]" />
      <span className="truncate">{nameOf(room, id)}</span>
    </span>
  );
};

interface HopProps {
  index: number;
  children: ReactNode;
}

export const Hop = ({ index, children }: HopProps) => (
  <div className="relative" style={{ "--i": index } as CSSProperties}>
    <div className="hop">{children}</div>
    <div className="hop-shadow absolute inset-x-[18%] -bottom-[14%] h-[10%] rounded-[50%] bg-black/70 blur-[2px]" />
  </div>
);

interface MarqueeProps {
  room: RoomView;
  ids: string[];
}

export const Marquee = ({ room, ids }: MarqueeProps) => {
  const loop = Array.from({ length: Math.ceil(8 / ids.length) }, () => ids).flat();
  return (
    <div className="w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_20%,black_80%,transparent)]">
      <div className="marquee flex w-max" style={{ "--duration": `${loop.length * 1.5}s` } as CSSProperties}>
        {[...loop, ...loop].map((id, i) => {
          const player = room.players.find((p) => p.id === id);
          return (
            <div key={i} className="flex w-24 shrink-0 flex-col items-center gap-2">
              <Person name={player?.name} photoUrl={player?.photoUrl} className="size-16 [&_[data-slot=avatar-fallback]]:text-lg" />
              <span className="max-w-full truncate text-sm text-muted-foreground">{nameOf(room, id)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BallotDrop = () => (
  <div className="relative h-32 w-36" aria-hidden="true">
    <div className="ballot absolute top-0 left-1/2 flex h-14 w-11 flex-col gap-1.5 rounded-md bg-primary p-2">
      <span className="h-1 w-full rounded-full bg-primary-foreground/25" />
      <span className="h-1 w-2/3 rounded-full bg-primary-foreground/25" />
    </div>
    <div className="ballot-box absolute inset-x-0 bottom-0 h-[4.5rem] rounded-xl border bg-card">
      <span className="absolute -top-px left-1/2 h-1.5 w-16 -translate-x-1/2 rounded-full bg-background" />
    </div>
  </div>
);

interface PresentersProps {
  room: RoomView;
  className?: string;
}

export const Presenters = ({ room, className }: PresentersProps) => (
  <div className={cn("grid animate-in grid-cols-2 content-center gap-[0.5em] text-center duration-500 fade-in", className)}>
    {room.turn?.speakers.map((id) => {
      const player = room.players.find((p) => p.id === id);
      return (
        <Card key={id} className="text-[length:inherit]">
          <CardContent className="flex min-w-0 flex-col items-center gap-[0.4em]">
            <Person name={player?.name} photoUrl={player?.photoUrl} className="size-[2.8em] [&_[data-slot=avatar-fallback]]:text-[0.9em]" />
            <span className="max-w-full truncate font-semibold tracking-tight">{nameOf(room, id)}</span>
          </CardContent>
        </Card>
      );
    })}
  </div>
);

interface BoardProps {
  room: RoomView;
  highlight?: string;
  className?: string;
}

export const Board = ({ room, highlight, className }: BoardProps) => (
  <Card className={cn("text-[length:inherit]", className)}>
    <CardContent>
      <Table className="table-fixed text-[length:inherit]">
        <TableBody>
          {room.ranking.map((id) => (
            <TableRow key={id} data-state={id === highlight ? "selected" : undefined}>
              <TableCell className="w-[2em] text-muted-foreground tabular-nums">{room.places[id]}</TableCell>
              <TableCell className="font-medium">
                <PlayerName room={room} id={id} />
              </TableCell>
              <TableCell className="w-[3em] text-right font-semibold tabular-nums">{room.points[id] ?? 0}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent>
  </Card>
);
