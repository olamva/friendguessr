"use client";

import { Crown } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { nameOf } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";

export const speakerTint = [
  "bg-speaker-a/14 text-speaker-a ring-1 ring-speaker-a/30",
  "bg-speaker-b/14 text-speaker-b ring-1 ring-speaker-b/30",
];
export const speakerSolid = ["bg-speaker-a text-background hover:bg-speaker-a/90", "bg-speaker-b text-background hover:bg-speaker-b/90"];
export const speakerPressed = [
  "data-pressed:bg-speaker-a data-pressed:text-background data-pressed:hover:bg-speaker-a/85",
  "data-pressed:bg-speaker-b data-pressed:text-background data-pressed:hover:bg-speaker-b/85",
];

const fallbackTones = [
  "bg-sky-500/40 text-sky-50",
  "bg-fuchsia-500/40 text-fuchsia-50",
  "bg-amber-500/40 text-amber-50",
  "bg-emerald-500/40 text-emerald-50",
  "bg-rose-500/40 text-rose-50",
  "bg-violet-500/40 text-violet-50",
  "bg-cyan-500/40 text-cyan-50",
  "bg-indigo-500/40 text-indigo-50",
];

const toneFor = (name?: string) => {
  if (!name) return "bg-muted text-muted-foreground";
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return fallbackTones[hash % fallbackTones.length];
};

export const roundLabel = (room: RoomView) =>
  room.turn?.tiebreak ? "Omspill" : `Runde ${room.turn?.round} · Tur ${room.turnNumber} av ${room.turnsInRound}`;

export const voteCounts = (votes: Record<string, string>) =>
  Object.values(votes).reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

interface StageBackdropProps {
  className?: string;
}

export const StageBackdrop = ({ className }: StageBackdropProps) => (
  <div aria-hidden="true" className={cn("pointer-events-none fixed inset-0 -z-10 overflow-hidden stage-backdrop", className)}>
    <div className="stage-grid absolute inset-0 opacity-60" />
    <div className="stage-orb absolute -top-44 -left-32 size-[38rem] rounded-full bg-primary/14 blur-[130px]" />
    <div className="stage-orb-alt absolute top-1/4 -right-40 size-[36rem] rounded-full bg-speaker-a/14 blur-[130px]" />
    <div className="stage-orb absolute -bottom-48 left-1/3 size-[36rem] rounded-full bg-speaker-b/14 blur-[140px]" />
  </div>
);

interface PersonProps {
  name?: string;
  photoUrl?: string;
  className?: string;
}

export const Person = ({ name, photoUrl, className }: PersonProps) => (
  <Avatar className={className}>
    <AvatarImage src={photoUrl} alt={name ?? "Mysterieperson"} referrerPolicy="no-referrer" />
    <AvatarFallback className={cn("font-display font-bold", toneFor(name))}>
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
  useEffect(() => void QRCode.toDataURL(url, { margin: 2, width: 640, color: { dark: "#090912", light: "#ffffff" } }).then(setSrc), [url]);
  return src ? <img src={src} alt={url} className={cn("rounded-2xl bg-white", className)} /> : null;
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
  <div className={cn("grid animate-in grid-cols-2 content-center gap-[0.45em] text-center duration-500 fade-in zoom-in-95", className)}>
    {room.turn?.speakers.map((id, i) => {
      const player = room.players.find((p) => p.id === id);
      return (
        <div
          key={id}
          className={cn(
            "flex min-w-0 flex-col items-center gap-[0.4em] rounded-[0.6em] p-[0.65em] shadow-lg backdrop-blur-sm",
            speakerTint[i],
          )}
        >
          <Person
            name={player?.name}
            photoUrl={player?.photoUrl}
            className="size-[2.8em] ring-2 ring-white/15 [&_[data-slot=avatar-fallback]]:text-[0.95em]"
          />
          <span className="max-w-full truncate font-display font-extrabold text-foreground">{nameOf(room, id)}</span>
        </div>
      );
    })}
  </div>
);

interface BoardProps {
  room: RoomView;
  highlight?: string;
  className?: string;
  columns?: 1 | 2;
}

const placeBadge = (place: number) =>
  place === 1
    ? "bg-primary/20 text-primary ring-1 ring-primary/40"
    : place === 2
      ? "bg-slate-300/15 text-slate-200 ring-1 ring-slate-300/30"
      : place === 3
        ? "bg-amber-600/20 text-amber-300 ring-1 ring-amber-500/35"
        : "bg-secondary/70 text-muted-foreground";

export const Board = ({ room, highlight, className, columns = 1 }: BoardProps) => {
  const split = columns === 2 ? Math.ceil(room.ranking.length / 2) : room.ranking.length;
  const groups = columns === 2 ? [room.ranking.slice(0, split), room.ranking.slice(split)] : [room.ranking];
  return (
    <Card className={cn("bg-card/85 text-[length:inherit] shadow-2xl ring-1 ring-white/10 backdrop-blur-md", className)}>
      <CardContent className={cn("grid gap-x-[1.2em] gap-y-[0.35em]", columns === 2 && "grid-cols-2")}>
        {groups.map((ids, col) => (
          <div key={col} className="flex min-w-0 flex-col gap-[0.35em]">
            {ids.map((id) => {
              const place = room.places[id];
              const isMe = id === highlight;
              return (
                <div
                  key={id}
                  className={cn(
                    "flex items-center gap-[0.55em] rounded-[0.55em] px-[0.55em] py-[0.38em] transition-colors",
                    isMe ? "bg-primary/18 ring-1 ring-primary/50" : place === 1 ? "bg-white/[0.045]" : "bg-white/[0.02]",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-[1.55em] shrink-0 items-center justify-center rounded-full font-display text-[0.72em] font-extrabold tabular-nums",
                      placeBadge(place),
                    )}
                  >
                    {place === 1 ? <Crown className="size-[0.9em]" /> : place}
                  </span>
                  <div className="min-w-0 flex-1 font-semibold">
                    <PlayerName room={room} id={id} />
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-[0.55em] py-[0.12em] font-display text-[0.88em] font-extrabold tabular-nums",
                      isMe ? "bg-primary text-primary-foreground" : place === 1 ? "text-primary" : "text-foreground",
                    )}
                  >
                    {room.points[id] ?? 0}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
