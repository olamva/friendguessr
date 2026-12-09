"use client";

import { ArrowLeft, Cast, Hourglass, Loader2, SearchX, SlidersHorizontal, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "cn";
import { nameOf, saved, voterIds } from "@/lib/client";
import { hasPhoto } from "@/lib/facebook";
import { places as placesOf, rank } from "@/lib/game";
import { useT } from "@/lib/lang";
import type { RoomView } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export const voteCounts = (votes: Record<string, string>) =>
  Object.values(votes).reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

interface PersonProps {
  name?: string;
  photoUrl?: string;
  className?: string;
}

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return `${parts[0][0]}${parts.length > 1 ? parts.at(-1)![0] : ""}`.toUpperCase();
};

const TINTS = [
  "bg-rose-600",
  "bg-orange-600",
  "bg-amber-600",
  "bg-lime-600",
  "bg-emerald-600",
  "bg-teal-600",
  "bg-cyan-600",
  "bg-blue-600",
  "bg-indigo-600",
  "bg-violet-600",
  "bg-fuchsia-600",
  "bg-pink-600",
];

const tint = (name: string) => TINTS[[...name].reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 0) % TINTS.length];

export const Person = ({ name, photoUrl, className }: PersonProps) => {
  const t = useT();
  return (
    <Avatar className={className}>
      <AvatarImage src={hasPhoto(photoUrl) ? photoUrl : undefined} alt={name ?? t.mysteryPerson} referrerPolicy="no-referrer" />
      <AvatarFallback
        className={({ imageLoadingStatus }) =>
          cn("font-medium", imageLoadingStatus === "error" ? name && `${tint(name)} text-white` : "text-transparent")
        }
      >
        {name ? initials(name) : "?"}
      </AvatarFallback>
    </Avatar>
  );
};

interface CoachProps {
  className: string;
  children: ReactNode;
}

const Coach = ({ className, children }: CoachProps) => (
  <span
    className={cn(
      "pointer-events-none z-10 w-max max-w-56 animate-in rounded-xl bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-balance text-black shadow-xl shadow-black/40 delay-500 duration-500 fill-mode-both fade-in slide-in-from-top-2 before:absolute before:-top-1.5 before:size-3 before:rotate-45 before:rounded-[2px] before:bg-white",
      className,
    )}
  >
    {children}
  </span>
);

export const squircle = "rounded-[30%] after:rounded-[30%] *:rounded-[30%]";

export const Mystery = ({ name, photoUrl, className }: PersonProps) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => setHint(!saved.get("photoHint")), []);
  if (!hasPhoto(photoUrl)) return <Person name={name} photoUrl={photoUrl} className={cn(squircle, className)} />;
  return (
    <>
      <button
        type="button"
        aria-label={t.fullscreen}
        className="flex flex-col items-center gap-5 rounded-[30%]"
        onClick={() => [setOpen(true), saved.set("photoHint", "1")]}
      >
        <span className="relative rounded-[30%]">
          <Person name={name} photoUrl={photoUrl} className={cn(squircle, className)} />
          {hint && <span className="coach-pulse pointer-events-none absolute -inset-1.5 rounded-[32%] ring-2 ring-foreground" />}
        </span>
        {hint && <Coach className="relative text-center before:left-1/2 before:-translate-x-1/2">{t.photoHint}</Coach>}
      </button>
      {open &&
        createPortal(
          <button
            type="button"
            aria-label={t.closePhoto}
            className="fixed inset-0 z-50 grid animate-in place-items-center bg-black/95 p-4 duration-200 fade-in"
            onClick={() => [setOpen(false), setHint(false)]}
          >
            <img
              src={photoUrl}
              alt={name ?? t.mysteryPerson}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full animate-in rounded-xl object-contain duration-300 zoom-in-90"
            />
            <span className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 grid size-11 place-items-center rounded-full bg-white/10 text-white backdrop-blur-md">
              <X className="size-5" />
              {hint && (
                <>
                  <span className="coach-pulse absolute -inset-1 rounded-full ring-2 ring-white" />
                  <Coach className="absolute top-full right-0 mt-4 before:right-4">{t.closeHint}</Coach>
                </>
              )}
            </span>
          </button>,
          document.body,
        )}
    </>
  );
};

interface QrProps {
  url: string;
  className?: string;
}

export const Qr = ({ url, className }: QrProps) => {
  const { size: n, data } = QRCode.create(url, { errorCorrectionLevel: "Q" }).modules;
  const logo = Math.round(n * 0.12) * 2 + 1;
  const hole = (n - logo) / 2;
  const eyes = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  const inEye = (x: number, y: number) => eyes.some(([ex, ey]) => x >= ex && x < ex + 7 && y >= ey && y < ey + 7);
  const inHole = (x: number, y: number) => x >= hole && x < hole + logo && y >= hole && y < hole + logo;
  const on = (x: number, y: number) => x < n && y < n && !!data[y * n + x] && !inEye(x, y) && !inHole(x, y);
  const blobs = Array.from(data, (_, i) => [i % n, Math.floor(i / n)])
    .filter(([x, y]) => on(x, y))
    .map(
      ([x, y]) =>
        `M${x + 0.05},${y + 0.5}a.45.45 0 1 1 .9 0a.45.45 0 1 1-.9 0` +
        (on(x + 1, y) ? `M${x + 0.5},${y + 0.05}h1v.9h-1z` : "") +
        (on(x, y + 1) ? `M${x + 0.05},${y + 0.5}h.9v1h-.9z` : "") +
        (on(x + 1, y) && on(x, y + 1) && on(x + 1, y + 1) ? `M${x + 0.5},${y + 0.5}h1v1h-1z` : ""),
    )
    .join("");
  const gradient = `qr${useId().replace(/\W/g, "")}`;
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={url} className={cn("shrink-0 rounded-lg bg-white", className)}>
      <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#1f6fd6" />
        <stop offset="1" stopColor="#c2338a" />
      </linearGradient>
      <path d={blobs} fill={`url(#${gradient})`} />
      {eyes.map(([x, y], i) => (
        <g key={`${x}-${y}`}>
          <path
            d={`M${x + 2},${y}h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zm0 1a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1z`}
            fill={`url(#${gradient})`}
            fillRule="evenodd"
          />
          <circle cx={x + 3.5} cy={y + 3.5} r={1.5} fill={["#1f7ae0", "#d6409a", "#c98a00"][i]} />
        </g>
      ))}
      <image href="/icon.svg" x={hole + 0.3} y={hole + 0.3} width={logo - 0.6} height={logo - 0.6} />
    </svg>
  );
};

interface CastButtonProps {
  code: string;
}

export const CastButton = ({ code }: CastButtonProps) => {
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(process.env.NEXT_PUBLIC_CAST === "1" && "PresentationRequest" in window), []);
  if (!supported) return null;
  return (
    <Button
      variant="ghost"
      size="lg"
      className="hidden h-11 md:inline-flex"
      onClick={() => new PresentationRequest(`/present/${code}`).start().catch(() => {})}
    >
      <Cast /> Cast
    </Button>
  );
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

interface OrProps {
  children?: ReactNode;
  className?: string;
}

export const Or = ({ children, className }: OrProps) => {
  const t = useT();
  return (
    <div className={cn("flex w-full items-center gap-3 text-sm text-muted-foreground", className)}>
      <span className="h-px flex-1 bg-border" />
      {children ?? t.or}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
};

export const HomeLink = () => {
  const t = useT();
  return (
    <a href="/" className="mr-auto flex items-center gap-2 rounded-lg text-xl font-black tracking-tight">
      <img src="/icon.svg" alt="" className="size-9" />
      {t.name}
    </a>
  );
};

interface LoadingProps {
  error?: string;
}

export const Loading = ({ error }: LoadingProps) => {
  const t = useT();
  return (
    <main className="grid min-h-dvh place-items-center text-muted-foreground">
      {error ?? <Loader2 aria-label={t.loading} className="size-8 animate-spin" />}
    </main>
  );
};

interface RoomMissingProps {
  code: string;
}

export const RoomMissing = ({ code }: RoomMissingProps) => {
  const t = useT();
  return (
    <main className="flex min-h-dvh animate-in flex-col items-center justify-center gap-8 px-4 text-center fade-in">
      <SearchX className="size-14 text-muted-foreground" />
      <div className="flex max-w-sm flex-col gap-3">
        <h1 className="text-4xl font-black tracking-tight">{t.roomNotFound}</h1>
        <p className="text-balance text-muted-foreground">{t.roomGone(code.toUpperCase())}</p>
      </div>
      <HomeButton />
    </main>
  );
};

export const HomeButton = () => {
  const t = useT();
  return (
    <Button size="xl" nativeButton={false} render={<a href="/" />}>
      <ArrowLeft /> {t.toHome}
    </Button>
  );
};

interface TopBarProps {
  admin?: boolean;
  children?: ReactNode;
}

export const TopBar = ({ admin, children }: TopBarProps) => (
  <header className="absolute inset-x-0 top-0 mx-auto flex h-16 max-w-3xl items-center justify-end gap-1 px-4">
    {admin && <HomeLink />}
    {children}
    {!admin && (
      <Button variant="ghost" nativeButton={false} render={<a href="/admin" />}>
        <SlidersHorizontal /> Admin
      </Button>
    )}
  </header>
);

interface HopProps {
  index: number;
  children: ReactNode;
}

export const Hop = ({ index, children }: HopProps) => (
  <div
    ref={(el) => el?.getAnimations({ subtree: true }).forEach((a) => (a.startTime = 0))}
    className="relative"
    style={{ "--i": index } as CSSProperties}
  >
    <div className="hop">{children}</div>
    <div className="hop-shadow absolute inset-x-[18%] -bottom-[14%] h-[10%] rounded-[50%] bg-black/70 blur-[2px]" />
  </div>
);

export const BallotDrop = () => (
  <div className="relative h-32 w-36" aria-hidden="true">
    <div className="ballot absolute top-0 left-1/2 flex h-14 w-11 flex-col gap-1.5 rounded-md bg-primary p-2">
      <span className="h-1 w-full rounded-full bg-primary-foreground/25" />
      <span className="h-1 w-2/3 rounded-full bg-primary-foreground/25" />
    </div>
    <div className="ballot-box absolute inset-x-0 bottom-0 z-10 h-[4.5rem] rounded-xl border bg-card">
      <span className="absolute -top-px left-1/2 h-1.5 w-16 -translate-x-1/2 rounded-full bg-background" />
    </div>
  </div>
);

interface MissingVotersProps {
  room: RoomView;
  className?: string;
}

export const MissingVoters = ({ room, className }: MissingVotersProps) => {
  const missing = voterIds(room).filter((id) => !room.voted.includes(id));
  if (!missing.length) return null;
  const crowded = missing.length > 3;
  return (
    <div className={cn("flex animate-in items-center gap-x-6 gap-y-3 text-muted-foreground fade-in", !crowded && "flex-wrap", className)}>
      <Hourglass className="hourglass size-[1em] shrink-0" />
      {crowded ? (
        <div className="flex min-w-0">
          {missing.map((id) => {
            const player = room.players.find((p) => p.id === id);
            return (
              <span key={id} className="w-[1.1em] min-w-0 last:w-[1.5em] last:shrink-0">
                <Person
                  name={player?.name}
                  photoUrl={player?.photoUrl}
                  className="size-[1.5em] ring-[0.1em] ring-background [&_[data-slot=avatar-fallback]]:text-[0.5em]"
                />
              </span>
            );
          })}
        </div>
      ) : (
        missing.map((id) => <PlayerName key={id} room={room} id={id} />)
      )}
    </div>
  );
};

interface PresentersProps {
  room: RoomView;
  className?: string;
}

export const Presenters = ({ room, className }: PresentersProps) => (
  <div
    className={cn(
      "grid animate-in grid-cols-2 content-center gap-[0.5em] text-center duration-500 fade-in slide-in-from-bottom-4",
      className,
    )}
  >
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

export const Board = ({ room, highlight, className }: BoardProps) => {
  const t = useT();
  const { ranking, places, points } = room.total ?? room;
  const rounds = room.total ? [...room.rounds, room.points] : [];
  return (
    <Card className={cn("text-[length:inherit]", className)}>
      <CardContent>
        <Table className="table-fixed text-[length:inherit]">
          {room.total && (
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[2em]" />
                <TableHead />
                {rounds.map((_, i) => (
                  <TableHead key={i} className="w-[2.5em] text-right text-[0.75em] text-muted-foreground">
                    R{i + 1}
                  </TableHead>
                ))}
                <TableHead className="w-[3.5em] text-right text-[0.75em]">{t.total}</TableHead>
              </TableRow>
            </TableHeader>
          )}
          <TableBody>
            {ranking.map((id) => (
              <TableRow key={id} data-state={id === highlight ? "selected" : undefined}>
                <TableCell className="w-[2em] text-muted-foreground tabular-nums">{places[id]}</TableCell>
                <TableCell className="font-medium">
                  <PlayerName room={room} id={id} />
                </TableCell>
                {rounds.map((round, i) => (
                  <TableCell key={i} className="w-[2.5em] text-right text-muted-foreground tabular-nums">
                    {t.score(round[id] ?? 0)}
                  </TableCell>
                ))}
                <TableCell className={cn("text-right font-semibold tabular-nums", room.total ? "w-[3.5em]" : "w-[3em]")}>
                  {t.score(points[id] ?? 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

const STEP: Record<number, string> = { 1: "h-[6em]", 2: "h-[4.75em]", 3: "h-[3.5em]" };

export const Podium = ({ room, highlight, className }: BoardProps) => {
  const t = useT();
  const [view, setView] = useState("total");
  const ids = room.players.map((p) => p.id);
  const earlier = room.rounds[Number(view)];
  const { ranking, places, points } =
    (view === "total" && room.total) ||
    (earlier && { points: earlier, ranking: rank(ids, earlier, {}), places: placesOf(ids, earlier, {}) }) ||
    room;
  const [first, second, third] = ranking;
  return (
    <div className={cn("flex flex-col items-center gap-[1em]", className)}>
      {room.total && (
        <ToggleGroup
          variant="outline"
          spacing={0}
          value={[view]}
          onValueChange={(v) => v[0] && setView(v[0])}
          aria-label={t.pointsLabel}
          className="text-[max(0.875rem,0.5em)]"
        >
          <ToggleGroupItem value="total" className="h-[2.25em] px-[0.9em] text-[length:inherit]">
            {t.total}
          </ToggleGroupItem>
          {[...room.rounds, room.points].map((_, i) => (
            <ToggleGroupItem key={i} value={String(i)} className="h-[2.25em] px-[0.9em] text-[length:inherit]">
              {t.round(i + 1)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      <div className="grid w-full grid-cols-3 items-end gap-[0.5em] text-center">
        {[second, first, third].map((id, i) => {
          if (!id) return <div key={i} />;
          const player = room.players.find((p) => p.id === id);
          return (
            <div key={id} className="flex min-w-0 animate-in flex-col items-center gap-[0.4em] duration-500 fade-in slide-in-from-bottom-4">
              <Person name={player?.name} photoUrl={player?.photoUrl} className="size-[3em] [&_[data-slot=avatar-fallback]]:text-[1em]" />
              <span className="max-w-full truncate font-semibold tracking-tight">{nameOf(room, id)}</span>
              <div
                className={cn(
                  "flex w-full flex-col items-center rounded-t-[0.5em] bg-card pt-[0.25em]",
                  STEP[places[id]] ?? STEP[3],
                  id === highlight && "bg-secondary",
                )}
              >
                <span className="text-[1.5em] leading-tight font-semibold tabular-nums">{t.score(points[id] ?? 0)}</span>
                <span className="text-[0.6em] text-muted-foreground">{t.pointsLabel}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
