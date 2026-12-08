"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MasterImportedPlayer } from "@/lib/types";
import { Person } from "@/components/game";

const eachPair = (n: number, visit: (i: number, j: number) => void) => {
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) visit(i, j);
};

const layout = (links: number[][], sizes: number[], labels: number[], width: number, height: number) => {
  const pos = sizes.map((_, i) => ({ x: Math.cos((2 * Math.PI * i) / sizes.length), y: Math.sin((2 * Math.PI * i) / sizes.length) }));
  const linked = new Set(links.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const push = (i: number, dx: number, dy: number) => [(pos[i].x += dx), (pos[i].y += dy)];
  for (let step = 0, steps = 300; step < steps; step++) {
    const force = pos.map((p) => ({ x: -p.x * 0.05, y: -p.y * 0.05 }));
    eachPair(pos.length, (i, j) => {
      const [dx, dy] = [pos[i].x - pos[j].x, pos[i].y - pos[j].y];
      const d2 = dx * dx + dy * dy + 1e-3;
      [
        (force[i].x += (dx / d2) * 0.04),
        (force[i].y += (dy / d2) * 0.04),
        (force[j].x -= (dx / d2) * 0.04),
        (force[j].y -= (dy / d2) * 0.04),
      ];
    });
    for (const [a, b] of links) {
      const [dx, dy] = [(pos[b].x - pos[a].x) * 0.1, (pos[b].y - pos[a].y) * 0.1];
      [(force[a].x += dx), (force[a].y += dy), (force[b].x -= dx), (force[b].y -= dy)];
    }
    const heat = 0.5 * (1 - step / steps);
    pos.forEach((_, i) => push(i, force[i].x * heat, force[i].y * heat));
  }
  const [minX, maxX, minY, maxY] = [
    Math.min(...pos.map((p) => p.x)),
    Math.max(...pos.map((p) => p.x)),
    Math.min(...pos.map((p) => p.y)),
    Math.max(...pos.map((p) => p.y)),
  ];
  pos.forEach((p) => [
    (p.x = width * (0.1 + (0.8 * (p.x - minX)) / (maxX - minX || 1))),
    (p.y = height * (0.1 + (0.8 * (p.y - minY)) / (maxY - minY || 1))),
  ]);
  for (let step = 0; step < 300; step++) {
    for (const [a, b] of links)
      pos.forEach((c, i) => {
        if (i === a || i === b || (linked.has(`${i}-${a}`) && linked.has(`${i}-${b}`))) return;
        const [ex, ey] = [pos[b].x - pos[a].x, pos[b].y - pos[a].y];
        const t = ((c.x - pos[a].x) * ex + (c.y - pos[a].y) * ey) / (ex * ex + ey * ey || 1);
        const [nx, ny] = [c.x - pos[a].x - t * ex, c.y - pos[a].y - t * ey];
        const d = Math.hypot(nx, ny) || 1;
        const gap = (sizes[i] / 2 + 8 - d) / d;
        if (t <= 0 || t >= 1 || gap <= 0) return;
        [push(i, nx * gap * 0.6, ny * gap * 0.6), push(a, -nx * gap * 0.2, -ny * gap * 0.2), push(b, -nx * gap * 0.2, -ny * gap * 0.2)];
      });
    eachPair(pos.length, (i, j) => {
      const [dx, dy] = [pos[j].x - pos[i].x, pos[j].y - pos[i].y];
      const [upper, lower] = dy >= 0 ? [i, j] : [j, i];
      const [ox, oy] = [88 - Math.abs(dx), (sizes[upper] + sizes[lower]) / 2 + labels[upper] + 10 - Math.abs(dy)];
      if (ox <= 0 || oy <= 0) return;
      const [sx, sy] = ox < oy ? [(Math.sign(dx) || 1) * ox * 0.5, 0] : [0, (Math.sign(dy) || 1) * oy * 0.5];
      [push(i, -sx, -sy), push(j, sx, sy)];
    });
    pos.forEach((p, i) => {
      p.x = Math.min(Math.max(p.x, 44), width - 44);
      p.y = Math.min(Math.max(p.y, sizes[i] / 2 + 8), height - sizes[i] / 2 - labels[i] - 10);
    });
  }
  return pos.map((p) => ({ x: (100 * p.x) / width, y: (100 * p.y) / height }));
};

interface FriendGraphProps {
  players: MasterImportedPlayer[];
  friendships: [string, string, number][];
  mutuals: [string, string][];
  shared: [string, string, string[]][];
}

export const FriendGraph = ({ players, friendships, mutuals, shared }: FriendGraphProps) => {
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [box, setBox] = useState<{ width: number; height: number }>();
  const [labels, setLabels] = useState<Record<string, number>>({});
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const next = Object.fromEntries(
      [...panel.current!.querySelectorAll<HTMLElement>("[data-label]")].map((el) => [el.dataset.label!, el.offsetHeight]),
    );
    if (JSON.stringify(next) !== JSON.stringify(labels)) setLabels(next);
  });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setBox({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }),
    );
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, []);
  const touches = (pairs: (string | number)[][], id: string) => pairs.some((pair) => pair.includes(selected!) && pair.includes(id));
  const count = (pairs: (string | number)[][], id: string) => pairs.filter((pair) => pair.includes(id)).length;
  const maxFriends = Math.max(1, ...players.map((p) => p.friendCount));
  const maxMutual = Math.max(1, ...friendships.map(([, , mutual]) => mutual));
  const sizeOf = (p: MasterImportedPlayer) => 24 + 32 * Math.sqrt(p.friendCount / maxFriends);
  const sorted = players.toSorted((a, b) => a.id.localeCompare(b.id));
  const ids = sorted.map((p) => p.id);
  const bounds = sorted.map(sizeOf);
  const heights = sorted.map((p) => labels[p.id] ?? 0);
  const pos = useMemo(() => {
    const index = new Map(ids.map((id, i) => [id, i]));
    const links = friendships.map(([a, b]) => [index.get(a)!, index.get(b)!]);
    const spots = box ? layout(links, bounds, heights, box.width, box.height) : [];
    return new Map(spots.map((spot, i) => [ids[i], spot]));
  }, [box?.width, box?.height, JSON.stringify([ids, friendships, bounds, heights])]);
  const minHeight = box && (2 * 88 * bounds.reduce((sum, size, i) => sum + size + heights[i] + 10, 0)) / box.width;
  const radius = new Map(players.map((p) => [p.id, sizeOf(p) / 2]));
  const ends = (a: string, b: string) => {
    const [p, q] = [pos.get(a), pos.get(b)];
    if (!p || !q || !box) return {};
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const length = Math.hypot((dx * box.width) / 100, (dy * box.height) / 100) || 1;
    const [ta, tb] = [radius.get(a)! / length, 1 - radius.get(b)! / length];
    return { x1: p.x + dx * ta, y1: p.y + dy * ta, x2: p.x + dx * tb, y2: p.y + dy * tb };
  };
  const card = players.find((p) => p.id === hovered);
  const cardPos = card && pos.get(card.id);
  const common =
    card && selected !== card.id ? shared.find(([a, b]) => [a, b].includes(card.id) && [a, b].includes(selected!))?.[2] : undefined;
  return (
    <div
      ref={panel}
      className="relative aspect-square w-full rounded-lg border bg-card sm:aspect-[4/3]"
      style={{ minHeight }}
      onClick={() => setSelected(undefined)}
    >
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {mutuals.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            {...ends(a, b)}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="3 3"
            className={cn("stroke-muted-foreground/25 transition-opacity", selected && a !== selected && b !== selected && "opacity-0")}
          />
        ))}
        {friendships.map(([a, b, mutual]) => (
          <line
            key={`${a}-${b}`}
            {...ends(a, b)}
            vectorEffect="non-scaling-stroke"
            strokeWidth={0.75 + 1.75 * Math.sqrt(mutual / maxMutual)}
            className={cn(
              "stroke-muted-foreground/30 transition-opacity",
              selected && (a === selected || b === selected ? "stroke-primary" : "opacity-10"),
            )}
          />
        ))}
      </svg>
      {players.map((player) => {
        const size = sizeOf(player);
        return (
          <button
            key={player.id}
            type="button"
            className={cn(
              "absolute flex w-20 -translate-x-1/2 flex-col items-center gap-0.5 transition-opacity",
              !pos.has(player.id) && "invisible",
              selected &&
                player.id !== selected &&
                (touches(friendships, player.id) ? "" : touches(mutuals, player.id) ? "opacity-60" : "opacity-20"),
            )}
            style={{ left: `${pos.get(player.id)?.x}%`, top: `${pos.get(player.id)?.y}%`, marginTop: -size / 2 }}
            aria-pressed={selected === player.id}
            onMouseEnter={() => setHovered(player.id)}
            onMouseLeave={() => setHovered(undefined)}
            onClick={(e) => [e.stopPropagation(), setSelected(selected === player.id ? undefined : player.id)]}
          >
            <div className="transition-[width,height]" style={{ width: size, height: size }}>
              <Person
                name={player.name}
                photoUrl={player.photoUrl}
                className={cn("size-full ring-2", selected === player.id ? "ring-primary" : "ring-card")}
              />
            </div>
            <span
              data-label={player.id}
              className="w-full text-center text-balance break-words text-[10px] leading-tight [text-shadow:0_0_3px_var(--card),0_0_3px_var(--card),0_0_3px_var(--card)] sm:text-xs"
            >
              {player.name}
            </span>
          </button>
        );
      })}
      {card && cardPos && (
        <div
          className={cn(
            "pointer-events-none absolute z-10 w-48 rounded-lg border bg-popover p-3 text-xs text-popover-foreground shadow-md",
            cardPos.x > 50 && "-translate-x-full",
          )}
          style={{
            left: `${cardPos.x}%`,
            ...(cardPos.y > 50
              ? { bottom: `calc(${100 - cardPos.y}% + ${sizeOf(card) / 2 + 6}px)` }
              : { top: `calc(${cardPos.y}% + ${sizeOf(card) / 2 + (labels[card.id] ?? 0) + 8}px)` }),
          }}
        >
          {common ? (
            <>
              <p className="mb-1.5 text-sm font-medium">
                {common.length} felles {common.length === 1 ? "venn" : "venner"}
              </p>
              <ul className="space-y-0.5">
                {common.slice(0, 12).map((name, i) => (
                  <li key={i}>{name}</li>
                ))}
              </ul>
              {common.length > 12 && <p className="mt-1 text-muted-foreground">og {common.length - 12} til</p>}
            </>
          ) : (
            <>
              <p className="mb-1.5 text-sm font-medium">{card.name}</p>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
                <dt className="text-muted-foreground">Venner</dt>
                <dd className="text-right">{card.friendCount}</dd>
                <dt className="text-muted-foreground">Familie</dt>
                <dd className="text-right">{card.familyCount}</dd>
                <dt className="text-muted-foreground">Koblinger</dt>
                <dd className="text-right">{count(friendships, card.id)}</dd>
                <dt className="text-muted-foreground">Felles venn med</dt>
                <dd className="text-right">{count(mutuals, card.id)}</dd>
              </dl>
            </>
          )}
        </div>
      )}
    </div>
  );
};
