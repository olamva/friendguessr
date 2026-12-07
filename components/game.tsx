"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { nameOf } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

export const speakerTint = ["bg-speaker-a/15 text-speaker-a", "bg-speaker-b/15 text-speaker-b"];
export const speakerSolid = ["bg-speaker-a hover:bg-speaker-a/85", "bg-speaker-b hover:bg-speaker-b/85"];
export const speakerPressed = [
  "data-pressed:bg-speaker-a data-pressed:text-background data-pressed:hover:bg-speaker-a/85",
  "data-pressed:bg-speaker-b data-pressed:text-background data-pressed:hover:bg-speaker-b/85",
];

export const roundLabel = (room: RoomView) =>
  room.turn?.tiebreak ? "Omspill" : `Runde ${room.turn?.round}, tur ${room.turnNumber} av ${room.turnsInRound}`;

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
    <AvatarFallback className="font-semibold">
      {name
        ? name
            .split(/\s+/)
            .map((part) => part[0])
            .slice(0, 2)
            .join("")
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
  return src ? <img src={src} alt={url} className={cn("rounded-xl bg-white", className)} /> : null;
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

interface PresentersProps {
  room: RoomView;
  className?: string;
}

export const Presenters = ({ room, className }: PresentersProps) => (
  <div className={cn("flex animate-in flex-col items-center gap-[0.75em] text-center duration-500 fade-in zoom-in-95", className)}>
    <h2 className="text-[0.6em] font-semibold text-muted-foreground">Nå presenterer</h2>
    <div className="grid w-full grid-cols-2 gap-[0.5em]">
      {room.turn?.speakers.map((id, i) => {
        const player = room.players.find((p) => p.id === id);
        return (
          <div key={id} className={cn("flex min-w-0 flex-col items-center gap-[0.4em] rounded-[0.5em] p-[0.6em]", speakerTint[i])}>
            <Person name={player?.name} photoUrl={player?.photoUrl} className="size-[3em] [&_[data-slot=avatar-fallback]]:text-[1em]" />
            <span className="max-w-full truncate font-black text-foreground">{nameOf(room, id)}</span>
          </div>
        );
      })}
    </div>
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
            <TableRow key={id} className={cn(id === highlight && "bg-primary/15")}>
              <TableCell className="w-[2em] text-muted-foreground tabular-nums">{room.places[id]}</TableCell>
              <TableCell className="font-medium">
                <PlayerName room={room} id={id} />
              </TableCell>
              <TableCell className="w-[3em] text-right font-bold tabular-nums">{room.points[id] ?? 0}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </CardContent>
  </Card>
);
