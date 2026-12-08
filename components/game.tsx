"use client";

import { Cast, House, SlidersHorizontal } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "cn";
import { nameOf } from "@/lib/client";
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

export const Person = ({ name, photoUrl, className }: PersonProps) => {
  const t = useT();
  return (
    <Avatar className={className}>
      <AvatarImage src={hasPhoto(photoUrl) ? photoUrl : undefined} alt={name ?? t.mysteryPerson} referrerPolicy="no-referrer" />
      <AvatarFallback className={({ imageLoadingStatus }) => cn("font-medium", imageLoadingStatus !== "error" && "text-transparent")}>
        {name ? initials(name) : "?"}
      </AvatarFallback>
    </Avatar>
  );
};

export const Mystery = ({ name, photoUrl, className }: PersonProps) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!hasPhoto(photoUrl)) return <Person name={name} photoUrl={photoUrl} className={className} />;
  return (
    <>
      <button type="button" aria-label={t.fullscreen} className="rounded-full" onClick={() => setOpen(true)}>
        <Person name={name} photoUrl={photoUrl} className={className} />
      </button>
      {open &&
        createPortal(
          <button
            type="button"
            aria-label={t.closePhoto}
            className="fixed inset-0 z-50 grid animate-in place-items-center bg-black/95 p-4 duration-200 fade-in"
            onClick={() => setOpen(false)}
          >
            <img
              src={photoUrl}
              alt={name ?? t.mysteryPerson}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full animate-in rounded-xl object-contain duration-300 zoom-in-90"
            />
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
  const [src, setSrc] = useState<string>();
  useEffect(() => void QRCode.toDataURL(url, { margin: 2, width: 640 }).then(setSrc), [url]);
  return src ? <img src={src} alt={url} className={cn("rounded-lg bg-white", className)} /> : null;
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

interface TopBarProps {
  admin?: boolean;
  children?: ReactNode;
}

export const TopBar = ({ admin, children }: TopBarProps) => {
  const t = useT();
  return (
    <header className="absolute inset-x-0 top-0 mx-auto flex h-16 max-w-3xl items-center justify-end gap-1 px-4">
      {admin && (
        <a href="/" aria-label={t.home} className="mr-auto rounded-lg">
          <img src="/icon.svg" alt="" className="size-9" />
        </a>
      )}
      {children}
      <Button variant="ghost" nativeButton={false} render={<a href={admin ? "/" : "/admin"} />}>
        {admin ? <House /> : <SlidersHorizontal />}
        {admin ? t.home : "Admin"}
      </Button>
    </header>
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

const W = 136;
const H = 216;
const FLOOR = 178;
const G = 2200;
const S = 30;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const sign = () => (Math.random() < 0.5 ? -1 : 1);

const polygon = (ctx: CanvasRenderingContext2D, r: number, degrees: number[]) => {
  ctx.beginPath();
  degrees.forEach((d) => ctx.lineTo(r * Math.cos((d * Math.PI) / 180), r * Math.sin((d * Math.PI) / 180)));
  ctx.fill();
};

const kinds = [
  {
    color: "#ea4335",
    sym: Math.PI / 2,
    below: S / 2,
    above: S / 2,
    draw: (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.roundRect(-S / 2, -S / 2, S, S, 7);
      ctx.fill();
    },
  },
  {
    color: "#4285f4",
    sym: Math.PI / 2,
    below: S / 2,
    above: S / 2,
    draw: (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.arc(0, 0, S / 2, 0, 2 * Math.PI);
      ctx.fill();
    },
  },
  {
    color: "#34a853",
    sym: Math.PI / 2,
    below: S * 0.6,
    above: S * 0.6,
    draw: (ctx: CanvasRenderingContext2D) => polygon(ctx, S * 0.6, [-90, 0, 90, 180]),
  },
  {
    color: "#fbbc05",
    sym: (2 * Math.PI) / 3,
    below: S * 0.31,
    above: S * 0.62,
    draw: (ctx: CanvasRenderingContext2D) => polygon(ctx, S * 0.62, [-90, 30, 150]),
  },
];

interface Body {
  kind: (typeof kinds)[number];
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  q: number;
  qv: number;
  w: number;
  wv: number;
  land: number;
}

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
}

const body = (kind: Body["kind"], x = 0, y = 0): Body => ({
  kind,
  x,
  y,
  vx: 0,
  vy: 0,
  a: 0,
  va: 0,
  q: 0,
  qv: 0,
  w: 0,
  wv: 0,
  land: -Infinity,
});

export const StackingShapes = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let stack: Body[] = [];
    let air: Body[] = [];
    let specks: Speck[] = [];
    let sway = 0;
    let swayV = 0;
    let phase = "build";
    let t = 0;
    let next = 0.3;
    let last = performance.now();
    let frame = 0;

    const layout = () => {
      let base = 0;
      return stack.map((b) => {
        const sy = Math.max(0.6, 1 + b.q);
        const at = base;
        base += (b.kind.below + b.kind.above) * sy;
        return { b, at, sy };
      });
    };

    const spawn = () => {
      const kind = kinds[stack.length];
      const b = body(kind, rand(-3, 3), FLOOR + S);
      b.land = stack.reduce((h, s) => h + s.kind.below + s.kind.above, kind.below);
      const spin = sign() * Math.ceil(rand(0, 2)) * kind.sym;
      b.a = -spin;
      b.va = spin / Math.sqrt((2 * (b.y - b.land)) / G);
      air.push(b);
    };

    const land = (b: Body) => {
      const impact = -b.vy;
      air = air.filter((o) => o !== b);
      stack.forEach((s) => (s.qv -= impact * 0.003));
      stack.push(b);
      b.a = 0;
      b.qv = -impact * 0.006;
      b.wv = sign() * impact * 0.0015;
      swayV += sign() * impact * 0.0004;
      for (let n = Math.round(impact / 110); n--;) {
        const side = sign();
        const max = rand(0.25, 0.45);
        specks.push({
          x: b.x + side * rand(2, S / 2),
          y: b.land - b.kind.below,
          vx: side * rand(40, 150),
          vy: rand(80, 260),
          life: max,
          max,
          r: rand(1.5, 2.5),
          color: b.kind.color,
        });
      }
      [phase, next] = stack.length === kinds.length ? ["hold", t + 1.3] : ["build", t + 0.3];
    };

    const pop = () => {
      const [c, s] = [Math.cos(sway), Math.sin(sway)];
      air = layout().map(({ b, at, sy }, i) => {
        const h = at + b.kind.below * sy;
        return {
          ...b,
          x: b.x * c + h * s,
          y: h * c - b.x * s,
          vx: rand(-50, 50),
          vy: rand(220, 320) + i * 40,
          a: b.w + sway,
          va: rand(-9, 9),
          land: -Infinity,
        };
      });
      stack = [];
      sway = swayV = 0;
    };

    const update = (dt: number) => {
      t += dt;
      if (t >= next) {
        next = Infinity;
        if (phase === "build") spawn();
        else if (phase === "hold") {
          stack.forEach((b) => (b.qv -= 3));
          [phase, next] = ["crouch", t + 0.12];
        } else if (phase === "crouch") {
          pop();
          phase = "clear";
        }
      }
      for (const b of [...air]) {
        b.vy -= G * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.va * dt;
        if (b.y <= b.land) land(b);
        else if (b.y < FLOOR - H - S) air = air.filter((o) => o !== b);
      }
      if (phase === "clear" && !air.length) [phase, next] = ["build", t + 0.25];
      for (const b of [...stack, ...air]) {
        b.qv += (-500 * b.q - 14 * b.qv) * dt;
        b.q += b.qv * dt;
        b.wv += (-300 * b.w - 8 * b.wv) * dt;
        b.w += b.wv * dt;
      }
      swayV += (-90 * sway - 3 * swayV) * dt;
      sway += swayV * dt;
      for (const p of specks) {
        p.vy -= G * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      specks = specks.filter((p) => p.life > 0 && p.y > -2);
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const ground = stack[0] ?? air.find((b) => b.land === b.kind.below);
      if (ground) {
        const k = Math.min(Math.max(ground.y - ground.kind.below, 0) / 160, 1);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.08 * (1 - k)})`;
        ctx.beginPath();
        ctx.ellipse(W / 2 + ground.x, FLOOR + 3, S * 0.6 * (1 - k * 0.5), 3, 0, 0, 2 * Math.PI);
        ctx.fill();
      }
      for (const p of specks) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(W / 2 + p.x, FLOOR - p.y, (p.r * p.life) / p.max, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(W / 2, FLOOR);
      ctx.rotate(sway);
      for (const { b, at, sy } of layout()) {
        ctx.save();
        ctx.translate(b.x, -at);
        ctx.scale(1 / sy, sy);
        ctx.translate(0, -b.kind.below);
        ctx.rotate(b.w);
        ctx.fillStyle = b.kind.color;
        b.kind.draw(ctx);
        ctx.restore();
      }
      ctx.restore();
      for (const b of air) {
        const sy = Math.max(0.6, 1 + b.q + Math.min(Math.abs(b.vy) / 6000, 0.1));
        ctx.save();
        ctx.translate(W / 2 + b.x, FLOOR - b.y);
        ctx.scale(1 / sy, sy);
        ctx.rotate(b.a + b.w);
        ctx.fillStyle = b.kind.color;
        b.kind.draw(ctx);
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      update(Math.min((now - last) / 1000, 1 / 30));
      last = now;
      draw();
      frame = requestAnimationFrame(tick);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stack = kinds.map((kind) => body(kind));
      draw();
    } else frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas ref={ref} aria-hidden="true" className="h-54 w-34 [mask-image:linear-gradient(transparent,#000_20%,#000_88%,transparent)]" />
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
                    {round[id] ?? 0}
                  </TableCell>
                ))}
                <TableCell className={cn("text-right font-semibold tabular-nums", room.total ? "w-[3.5em]" : "w-[3em]")}>
                  {points[id] ?? 0}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

const STEP: Record<number, string> = { 1: "h-[5em]", 2: "h-[3.5em]", 3: "h-[2.25em]" };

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
              <span className="text-muted-foreground tabular-nums">{t.points(points[id] ?? 0)}</span>
              <div
                className={cn(
                  "flex w-full justify-center rounded-t-[0.5em] bg-card pt-[0.25em] text-[1.5em] font-semibold tabular-nums",
                  STEP[places[id]] ?? STEP[3],
                  id === highlight && "bg-secondary",
                )}
              >
                {places[id]}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
