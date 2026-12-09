"use client";

import { Maximize, Minus, Plus, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useT } from "@/lib/lang";
import type { MasterImportedPlayer, MasterOverview } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Person } from "@/components/game";
import { Button } from "@/components/ui/button";

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fixed?: boolean;
}

interface Link {
  a: string;
  b: string;
  rest: number;
  strength: number;
}

interface View {
  x: number;
  y: number;
  k: number;
}

const step = (bodies: Map<string, Body>, links: Link[], heat: number) => {
  const list = [...bodies.values()];
  const alpha = Math.max(heat, 0.1);
  let speed = 0;
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const [p, q] = [list[i], list[j]];
      const [dx, dy] = [q.x - p.x || Math.random() - 0.5, q.y - p.y || Math.random() - 0.5];
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      const gap = Math.max(p.r, 36) + Math.max(q.r, 36) + 24 - d;
      const push = (600 * alpha) / d2 + (gap > 0 ? (gap / d) * 0.25 : 0);
      [(p.vx -= dx * push), (p.vy -= dy * push), (q.vx += dx * push), (q.vy += dy * push)];
    }
  for (const { a, b, rest, strength } of links) {
    const [p, q] = [bodies.get(a), bodies.get(b)];
    if (!p || !q) continue;
    const [dx, dy] = [q.x + q.vx - p.x - p.vx, q.y + q.vy - p.y - p.vy];
    const d = Math.hypot(dx, dy) || 1;
    const pull = ((d - rest) / d) * alpha * strength * 0.5;
    [(p.vx += dx * pull), (p.vy += dy * pull), (q.vx -= dx * pull), (q.vy -= dy * pull)];
  }
  for (const p of list) {
    if (p.fixed) {
      [p.vx, p.vy] = [0, 0];
      continue;
    }
    p.vx = (p.vx - p.x * 0.04 * alpha) * 0.6;
    p.vy = (p.vy - p.y * 0.04 * alpha) * 0.6;
    [(p.x += p.vx), (p.y += p.vy)];
    speed = Math.max(speed, Math.abs(p.vx) + Math.abs(p.vy));
  }
  return speed;
};

const fit = (bodies: Map<string, Body>, width: number, height: number): View => {
  const list = [...bodies.values()];
  const [x0, x1] = [Math.min(...list.map((p) => p.x - 44)), Math.max(...list.map((p) => p.x + 44))];
  const [y0, y1] = [Math.min(...list.map((p) => p.y - p.r - 8)), Math.max(...list.map((p) => p.y + p.r + 36))];
  const k = Math.min(Math.max(Math.min(width / (x1 - x0 + 64), height / (y1 - y0 + 64)), 0.25), 1.5);
  return { k, x: width / 2 - (k * (x0 + x1)) / 2, y: height / 2 - (k * (y0 + y1)) / 2 };
};

interface HoverCardProps {
  player: MasterImportedPlayer;
  partner?: MasterImportedPlayer;
  common?: MasterOverview["shared"][number];
  place: { below: boolean; flip: boolean };
  friendships: number;
  mutuals: number;
}

const HoverCard = ({ player: card, partner, common, place, friendships, mutuals }: HoverCardProps) => {
  const t = useT();
  return (
    <div
      className={cn(
        "pointer-events-none absolute w-64 animate-in rounded-xl border bg-popover/95 p-3 text-xs text-popover-foreground shadow-xl shadow-black/40 backdrop-blur-md fade-in zoom-in-95",
        place.below ? "top-full mt-2" : "bottom-full mb-2",
        place.flip ? "right-1/2" : "left-1/2",
      )}
      style={{
        scale: "calc(1 / var(--k))",
        transformOrigin: `${place.below ? "top" : "bottom"} ${place.flip ? "right" : "left"}`,
      }}
    >
      {common && partner ? (
        <>
          <div className="flex items-center gap-3">
            <div className="flex shrink-0 -space-x-3">
              {[card, partner].map((p) => (
                <Person key={p.id} name={p.name} photoUrl={p.photoUrl} className="size-9 ring-2 ring-popover" />
              ))}
            </div>
            <p className="text-sm font-semibold tabular-nums">{t.mutualFriends(common[2])}</p>
          </div>
          <ul className="mt-3 flex flex-col gap-1.5">
            {common[3].map((friend, i) => (
              <li key={i} className="flex items-center gap-2">
                <Person name={friend.name} photoUrl={friend.photoUrl} className="size-6 shrink-0 text-[10px]" />
                <span className="min-w-0 flex-1 truncate">{friend.name}</span>
                {friend.reach === 2 && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                    <Sparkles className="size-3" />
                    {t.onlyYou}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {common[2] > common[3].length && (
            <p className="mt-2 border-t pt-2 text-muted-foreground">{t.andMore(common[2] - common[3].length)}</p>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Person name={card.name} photoUrl={card.photoUrl} className="size-10 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{card.name}</p>
              <p className="text-muted-foreground tabular-nums">{t.friendCount(card.friendCount, card.familyCount)}</p>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            {[
              [t.friendsInGraph, friendships],
              [t.mutualFriendWith, mutuals],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col justify-between rounded-lg bg-muted/60 px-2.5 py-2">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="text-lg leading-tight font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
};

interface FriendGraphProps {
  players: MasterImportedPlayer[];
  friendships: [string, string, number][];
  mutuals: [string, string][];
  shared: MasterOverview["shared"];
}

export const FriendGraph = ({ players, friendships, mutuals, shared }: FriendGraphProps) => {
  const t = useT();
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<{ id: string; below: boolean; flip: boolean }>();
  const [dragging, setDragging] = useState<string>();
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const bodies = useRef(new Map<string, Body>());
  const links = useRef<Link[]>([]);
  const delays = useRef(new Map<string, number>());
  const intro = useRef(-Infinity);
  const view = useRef<View & { auto: boolean; goal?: View }>({ x: 0, y: 0, k: 1, auto: true });
  const heat = useRef({ alpha: 1, target: 0, frame: 0 });
  const gesture = useRef({ pointers: new Map<number, { x: number; y: number }>(), node: "", travel: 0, fling: { x: 0, y: 0, t: 0 } });

  const maxFriends = Math.max(1, ...players.map((p) => p.friendCount));
  const maxMutual = Math.max(1, ...friendships.map(([, , mutual]) => mutual));
  const radius = new Map(players.map((p) => [p.id, 16 + 18 * Math.sqrt(p.friendCount / maxFriends)]));
  const shape = JSON.stringify([[...radius], friendships, mutuals]);

  const elapsed = () => performance.now() - intro.current;

  const draw = () => {
    const { x, y, k } = view.current;
    world.current!.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    viewport.current!.style.setProperty("--k", String(k));
    viewport.current!.style.setProperty("--edge", String(Math.min(1, k ** -0.7)));
    Object.assign(grid.current!.style, { backgroundSize: `${24 * k}px ${24 * k}px`, backgroundPosition: `${x}px ${y}px` });
    for (const el of world.current!.querySelectorAll<HTMLElement>("[data-node]")) {
      const p = bodies.current.get(el.dataset.node!);
      if (p) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
    for (const line of world.current!.querySelectorAll("line")) {
      const ends = [line.dataset.a!, line.dataset.b!].sort((a, b) => delays.current.get(a)! - delays.current.get(b)!);
      const [p, q] = ends.map((id) => bodies.current.get(id));
      if (!p || !q) continue;
      const grow = 1 - (1 - Math.min(Math.max((elapsed() - delays.current.get(ends[1])! - 350) / 500, 0), 1)) ** 3;
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      const d = Math.hypot(dx, dy) || 1;
      const [x1, y1] = [p.x + (dx * p.r) / d, p.y + (dy * p.r) / d];
      line.setAttribute("x1", String(x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(x1 + (q.x - (dx * q.r) / d - x1) * grow));
      line.setAttribute("y2", String(y1 + (q.y - (dy * q.r) / d - y1) * grow));
      line.style.visibility = grow ? "" : "hidden";
    }
  };

  const frame = () => {
    const [h, v, el] = [heat.current, view.current, viewport.current];
    if (!el) return;
    h.alpha += (h.target - h.alpha) * 0.02;
    let busy =
      step(bodies.current, links.current, h.alpha) > 0.05 ||
      h.alpha > 0.003 ||
      h.target > 0 ||
      elapsed() < Math.max(...delays.current.values()) + 850;
    const goal = v.auto && bodies.current.size ? fit(bodies.current, el.clientWidth, el.clientHeight) : v.goal;
    if (goal) {
      [(v.x += (goal.x - v.x) * 0.12), (v.y += (goal.y - v.y) * 0.12), (v.k += (goal.k - v.k) * 0.12)];
      const near = Math.abs(goal.x - v.x) + Math.abs(goal.y - v.y) < 0.5 && Math.abs(goal.k - v.k) < 0.001;
      if (near && !v.auto) v.goal = undefined;
      busy ||= !near;
    }
    draw();
    h.frame = busy ? requestAnimationFrame(frame) : 0;
  };

  const wake = () => {
    heat.current.frame ||= requestAnimationFrame(frame);
  };

  const zoomAt = (px: number, py: number, factor: number, smooth = false) => {
    const v = view.current;
    const from = (smooth && v.goal) || v;
    const k = Math.min(Math.max(from.k * factor, 0.2), 4);
    const next = { k, x: px - ((px - from.x) * k) / from.k, y: py - ((py - from.y) * k) / from.k };
    v.auto = false;
    if (smooth) v.goal = next;
    else Object.assign(v, next, { goal: undefined });
    wake();
  };

  const release = () => {
    const g = gesture.current;
    const p = bodies.current.get(g.node);
    if (p) {
      const fresh = performance.now() - g.fling.t < 60;
      Object.assign(p, { fixed: false, vx: fresh ? g.fling.x : 0, vy: fresh ? g.fling.y : 0 });
      heat.current.target = 0;
    }
    g.node = "";
    setDragging(undefined);
  };

  useLayoutEffect(() => {
    const map = bodies.current;
    const first = map.size === 0;
    for (const id of map.keys()) if (!radius.has(id)) map.delete(id);
    players.forEach((player, i) => {
      const r = radius.get(player.id)!;
      const body = map.get(player.id);
      if (body) return void (body.r = r);
      const near = friendships
        .filter((pair) => pair.includes(player.id))
        .map(([a, b]) => map.get(a === player.id ? b : a))
        .filter((p) => p !== undefined);
      const angle = first ? (2 * Math.PI * i) / players.length : Math.random() * 2 * Math.PI;
      const [cx, cy] = near.length
        ? [near.reduce((s, p) => s + p.x, 0) / near.length, near.reduce((s, p) => s + p.y, 0) / near.length]
        : [0, 0];
      const spread = first ? 60 * Math.sqrt(players.length) : 24;
      map.set(player.id, { x: cx + Math.cos(angle) * spread, y: cy + Math.sin(angle) * spread, vx: 0, vy: 0, r });
    });
    const degree = (id: string) => friendships.filter((pair) => pair.includes(id)).length || 1;
    links.current = [
      ...friendships.map(([a, b, mutual]) => ({
        a,
        b,
        rest: 130,
        strength: (0.4 + 0.6 * Math.sqrt(mutual / maxMutual)) / Math.min(degree(a), degree(b)),
      })),
      ...mutuals.map(([a, b]) => ({ a, b, rest: 220, strength: 0.04 })),
    ];
    const [el, h] = [viewport.current!, heat.current];
    for (let i = 0; first && i < 5000 && (step(map, links.current, (h.alpha *= 0.98)) > 0.05 || h.alpha > 0.003); i++);
    if (first) Object.assign(view.current, fit(map, el.clientWidth, el.clientHeight));
    if (first && !matchMedia("(prefers-reduced-motion: reduce)").matches) intro.current = performance.now();
    if (!first) h.alpha = Math.max(h.alpha, 0.6);
    draw();
    wake();
  }, [shape]);

  useEffect(() => {
    const el = viewport.current!;
    const g = gesture.current;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    const move = (e: PointerEvent) => {
      const prev = g.pointers.get(e.pointerId);
      if (!prev) return;
      const [dx, dy] = [e.clientX - prev.x, e.clientY - prev.y];
      const v = view.current;
      const other = [...g.pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const rect = el.getBoundingClientRect();
        const [ax, ay] = [(prev.x + other.x) / 2 - rect.left, (prev.y + other.y) / 2 - rect.top];
        const span = Math.hypot(prev.x - other.x, prev.y - other.y) || 1;
        zoomAt(ax, ay, Math.hypot(e.clientX - other.x, e.clientY - other.y) / span);
        [(v.x += dx / 2), (v.y += dy / 2), (g.travel = Infinity)];
      } else if (g.node) {
        const p = bodies.current.get(g.node);
        if (p) [(p.x += dx / v.k), (p.y += dy / v.k)];
        g.fling = { x: dx / v.k, y: dy / v.k, t: performance.now() };
      } else [(v.x += dx), (v.y += dy), (v.auto = false), (v.goal = undefined)];
      g.travel += Math.hypot(dx, dy);
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      wake();
    };
    const up = (e: PointerEvent) => g.pointers.delete(e.pointerId) && release();
    const observer = new ResizeObserver(() => view.current.auto && wake());
    observer.observe(el);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      cancelAnimationFrame(heat.current.frame);
      heat.current.frame = 0;
    };
  }, []);

  const grab = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g.pointers.size) g.travel = 0;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const node = (e.target as Element).closest<HTMLElement>("[data-node]")?.dataset.node;
    if (g.pointers.size > 1) return release();
    if (!node) return;
    [(g.node = node), (bodies.current.get(node)!.fixed = true), (heat.current.target = 0.25)];
    setDragging(node);
    wake();
  };

  const clicked = (e: MouseEvent) => e.detail === 0 || gesture.current.travel < 5;

  const zoomBy = (factor: number) => zoomAt(viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, factor, true);

  const touches = (pairs: (string | number)[][], id: string) => pairs.some((pair) => pair.includes(selected!) && pair.includes(id));
  const count = (pairs: (string | number)[][], id: string) => pairs.filter((pair) => pair.includes(id)).length;
  const first = delays.current.size === 0;
  players.forEach((p, i) => delays.current.has(p.id) || delays.current.set(p.id, first ? i * 45 : 0));
  const card = !dragging ? players.find((p) => p.id === hovered?.id) : undefined;
  const common = card && selected !== card.id ? shared.find(([a, b]) => [a, b].includes(card.id) && [a, b].includes(selected!)) : undefined;
  const partner = players.find((p) => p.id === selected);

  return (
    <div
      ref={viewport}
      className={cn(
        "relative h-[70dvh] min-h-96 w-full touch-none overflow-hidden select-none [&_img]:pointer-events-none",
        dragging ? "cursor-grabbing" : "cursor-grab",
      )}
      onPointerDown={grab}
      onClick={(e) => clicked(e) && setSelected(undefined)}
    >
      <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]">
        <div ref={grid} aria-hidden className="absolute inset-0 bg-[radial-gradient(circle,var(--input)_1px,transparent_1.5px)]" />
        <div ref={world} className="absolute top-0 left-0 origin-top-left">
          <svg className="absolute overflow-visible" width={1} height={1} aria-hidden>
            {mutuals.map(([a, b]) => (
              <line
                key={`${a}-${b}`}
                data-a={a}
                data-b={b}
                strokeDasharray="5 4"
                style={{ strokeWidth: `calc(${selected && (a === selected || b === selected) ? 1.75 : 1}px * var(--edge, 1))` }}
                className={cn(
                  "animate-in stroke-muted-foreground/25 transition-[opacity,stroke] duration-700 fade-in",
                  selected && (a === selected || b === selected ? "stroke-primary/70" : "opacity-0"),
                )}
              />
            ))}
            {friendships.map(([a, b, mutual]) => (
              <line
                key={`${a}-${b}`}
                data-a={a}
                data-b={b}
                style={{ strokeWidth: `calc(${1.25 + 2.5 * Math.sqrt(mutual / maxMutual)}px * var(--edge, 1))` }}
                strokeLinecap="round"
                className={cn(
                  "animate-in stroke-muted-foreground/30 transition-[opacity,stroke] duration-700 fade-in",
                  selected && (a === selected || b === selected ? "stroke-primary" : "opacity-10"),
                )}
              />
            ))}
          </svg>
          {players.map((player) => {
            const r = radius.get(player.id)!;
            const active = selected === player.id;
            return (
              <div key={player.id} data-node={player.id} className={cn("absolute top-0 left-0", hovered?.id === player.id && "z-10")}>
                <div className="absolute w-20 -translate-x-1/2" style={{ top: -r }}>
                  <button
                    type="button"
                    className={cn(
                      "graph-pop group flex w-full cursor-[inherit] flex-col items-center gap-0.5 transition-opacity duration-300 outline-none",
                      selected &&
                        !active &&
                        (touches(friendships, player.id) ? "" : touches(mutuals, player.id) ? "opacity-60" : "opacity-20"),
                    )}
                    style={{ animationDelay: `${delays.current.get(player.id)}ms` }}
                    aria-pressed={active}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== "mouse") return;
                      const [box, rect] = [e.currentTarget.getBoundingClientRect(), viewport.current!.getBoundingClientRect()];
                      setHovered({
                        id: player.id,
                        below: box.top - rect.top < rect.height / 2,
                        flip: box.left - rect.left > rect.width / 2,
                      });
                    }}
                    onPointerLeave={() => setHovered(undefined)}
                    onClick={(e) => [e.stopPropagation(), clicked(e) && setSelected(active ? undefined : player.id)]}
                  >
                    <div
                      className={cn(
                        "relative rounded-full transition-[scale,box-shadow] duration-200 ease-out group-hover:scale-110 group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                        dragging === player.id && "scale-115 shadow-xl shadow-black/50",
                      )}
                      style={{ width: 2 * r, height: 2 * r }}
                    >
                      {active && (
                        <span className="absolute inset-0 animate-[ping_1s_cubic-bezier(0,0,0.2,1)_forwards] rounded-full bg-primary/25" />
                      )}
                      <Person
                        name={player.name}
                        photoUrl={player.photoUrl}
                        className={cn("size-full ring-2 transition-shadow", active ? "ring-primary" : "ring-background")}
                      />
                    </div>
                    <span className="w-full text-center text-[10px] leading-tight text-balance break-words [text-shadow:0_0_3px_var(--background),0_0_3px_var(--background),0_0_3px_var(--background)] sm:text-xs">
                      {player.name}
                    </span>
                  </button>
                  {card?.id === player.id && (
                    <HoverCard
                      player={card}
                      partner={partner}
                      common={common}
                      place={hovered!}
                      friendships={count(friendships, card.id)}
                      mutuals={count(mutuals, card.id)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="absolute right-4 bottom-4 flex gap-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <Button variant="outline" size="icon-sm" aria-label={t.zoomOut} onClick={() => zoomBy(1 / 1.4)}>
          <Minus />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={t.zoomIn} onClick={() => zoomBy(1.4)}>
          <Plus />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label={t.fitView} onClick={() => [(view.current.auto = true), wake()]}>
          <Maximize />
        </Button>
      </div>
    </div>
  );
};
