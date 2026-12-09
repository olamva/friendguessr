"use client";

import { useEffect, useRef } from "react";

const GRAY = "rgba(115, 115, 115, ";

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
    half: S / 2,
    lie: 0,
    shelf: true,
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
    half: S / 2,
    lie: 0,
    round: true,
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
    half: S * 0.6 * Math.SQRT1_2,
    lie: Math.PI / 4,
    shelf: true,
    draw: (ctx: CanvasRenderingContext2D) => polygon(ctx, S * 0.6, [-90, 0, 90, 180]),
  },
  {
    color: "#fbbc05",
    sym: (2 * Math.PI) / 3,
    below: S * 0.31,
    above: S * 0.62,
    half: S * 0.31 * Math.sqrt(3),
    lie: 0,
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
  rest?: number;
  to?: number;
  gray?: number;
  done?: boolean;
}

const bottom = (k: Body["kind"]) => (k.lie ? k.half : k.below);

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

interface StackingShapesProps {
  broken?: boolean;
}

export const StackingShapes = ({ broken = false }: StackingShapesProps) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const collapse = useRef<() => void>(undefined);
  useEffect(() => void (broken && collapse.current?.()), [broken]);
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
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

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

    const world = () => {
      const [c, s] = [Math.cos(sway), Math.sin(sway)];
      return [
        ...layout().map(({ b, at, sy }) => {
          const h = at + b.kind.below * sy;
          return { ...b, x: b.x * c + h * s, y: h * c - b.x * s, a: b.w + sway };
        }),
        ...air,
      ];
    };

    const fall = (bodies: Body[]) => {
      const pick = (bs: Body[]) => bs[Math.floor(Math.random() * bs.length)];
      const base = pick(bodies.filter((b) => "shelf" in b.kind));
      const top = pick(bodies.filter((b) => b !== base && !("round" in b.kind)));
      const ball = bodies.find((b) => "round" in b.kind)!;
      const side = sign();
      const roll = rand(8, 16);
      const shift = rand(-0.5, 0.5) * base.kind.half;
      const middle = bodies.filter((b) => b !== top && b !== ball).sort(() => Math.random() - 0.5);
      const row = side < 0 ? [ball, ...middle] : [...middle, ball];
      const extent = (b: Body) => (b === base ? Math.abs(shift) + Math.max(base.kind.half, top.kind.half) : b.kind.half);
      const gaps = row.slice(1).map((b, i) => rand(3, 8) + (b === ball || row[i] === ball ? roll : 0));
      const width = row.reduce((w, b) => w + 2 * extent(b), 0) + gaps.reduce((w, g) => w + g, 0);
      let edge = -W / 2 + 4 + rand(0, W - 8 - width);
      const spots = new Map(
        row.map((b, i) => {
          const x = edge + extent(b);
          edge += 2 * extent(b) + (gaps[i] ?? 0);
          return [b, { x, rest: bottom(b.kind), time: rand(0.35, 0.6) }];
        }),
      );
      const under = spots.get(base)!;
      spots.set(top, { x: under.x + shift, rest: 2 * base.kind.half + bottom(top.kind), time: under.time + rand(0.32, 0.42) });
      return bodies.map((b): Body => {
        const { x, rest, time } = spots.get(b)!;
        const turn = b.kind.lie + Math.round(rand(-2, 2)) * b.kind.sym;
        if (reduced) return { ...b, x, y: rest, a: turn, rest, to: x, gray: 1, done: true };
        const vx = (x - (b === ball ? side * roll : 0) - b.x) / time;
        const vy = ((G * time * time) / 2 - (b.y - rest)) / time;
        return { ...b, vx, vy, va: (turn - b.a) / time, rest, to: x, gray: 0 };
      });
    };

    let rubble: Body[] = [];
    collapse.current = () => {
      if (phase === "broken") return;
      const bodies = world();
      rubble = fall([...bodies, ...kinds.filter((k) => !bodies.some((b) => b.kind === k)).map((k) => body(k, rand(-3, 3), FLOOR + S))]);
      stack = [];
      air = [];
      sway = swayV = 0;
      [phase, next] = ["broken", Infinity];
      if (reduced) draw();
    };

    const settle = (b: Body, dt: number) => {
      b.gray = Math.min(1, b.gray! + dt * 1.5);
      if (b.done) return;
      if (!b.vy && b.y <= b.rest!) {
        const d = b.to! - b.x;
        const step = Math.sign(d) * Math.min(Math.abs(d), Math.sqrt(600 * Math.abs(d)) * dt);
        b.x += step;
        b.done = step === d;
        return;
      }
      b.vy -= G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.va * dt;
      if (b.vy > 0 || b.y > b.rest!) return;
      b.qv = b.vy * 0.004;
      for (let n = Math.round(-b.vy / 160); n--;) {
        const side = sign();
        const max = rand(0.25, 0.45);
        specks.push({
          x: b.x + side * rand(2, S / 2),
          y: b.rest! - bottom(b.kind),
          vx: side * rand(40, 150),
          vy: rand(60, 200),
          life: max,
          max,
          r: rand(1.5, 2.5),
          color: `${GRAY}1)`,
        });
      }
      const { lie, sym } = b.kind;
      Object.assign(b, { y: b.rest, vx: 0, vy: b.vy < -300 ? -b.vy * 0.25 : 0, a: lie + Math.round((b.a - lie) / sym) * sym, va: 0 });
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
      for (const b of rubble) settle(b, dt);
      for (const b of [...stack, ...air, ...rubble]) {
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
      for (const b of rubble) {
        const sy = Math.max(0.6, 1 + b.q);
        ctx.save();
        ctx.translate(W / 2 + b.x, FLOOR - b.y);
        ctx.scale(1 / sy, sy);
        ctx.rotate(b.a);
        ctx.fillStyle = b.kind.color;
        b.kind.draw(ctx);
        ctx.fillStyle = `${GRAY}${b.gray})`;
        b.kind.draw(ctx);
        ctx.restore();
      }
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
    if (reduced) {
      stack = kinds.map((kind) => body(kind));
      draw();
    } else frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas ref={ref} aria-hidden="true" className="h-54 w-34 [mask-image:linear-gradient(transparent,#000_20%,#000_88%,transparent)]" />
  );
};
