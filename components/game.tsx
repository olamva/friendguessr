"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { playerRows } from "@/lib/client";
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
  room.turn?.tiebreak ? "Tiebreaker" : `Round ${room.turn?.round} · Turn ${room.turnNumber}/${room.turnsInRound}`;

export const voteCounts = (votes: Record<string, string>) =>
  Object.values(votes).reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

interface PersonProps {
  name?: string;
  photoUrl?: string;
  className?: string;
}

export const Person = ({ name, photoUrl, className }: PersonProps) => (
  <Avatar className={className}>
    <AvatarImage src={photoUrl} alt={name ?? "Mystery person"} referrerPolicy="no-referrer" />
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

interface BoardRow {
  id: string;
  name: string;
  points: number;
  place: number;
}

interface LeaderboardProps {
  rows: BoardRow[];
  highlight?: string;
  className?: string;
}

export const Leaderboard = ({ rows, highlight, className }: LeaderboardProps) =>
  rows.length === 0 ? (
    <p className="py-6 text-center text-muted-foreground">—</p>
  ) : (
    <Table className={cn("text-[length:inherit]", className)}>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} className={cn(row.id === highlight && "bg-primary/15")}>
            <TableCell className="w-10 text-muted-foreground tabular-nums">{row.place}</TableCell>
            <TableCell className="w-full truncate font-medium">{row.name}</TableCell>
            <TableCell className="text-right font-bold tabular-nums">{row.points}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

interface BoardProps {
  room: RoomView;
  highlight?: string;
  className?: string;
}

export const Board = ({ room, highlight, className }: BoardProps) => (
  <Card className={cn("text-[length:inherit]", className)}>
    <CardContent>
      <Leaderboard rows={playerRows(room)} highlight={highlight} />
    </CardContent>
  </Card>
);
