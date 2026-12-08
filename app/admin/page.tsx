"use client";

import { LogOut, Monitor, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { saved, useMasterAdmin } from "@/lib/client";
import type { Dict } from "@/lib/i18n";
import { useT } from "@/lib/lang";
import { cn } from "@/lib/utils";
import type { MasterGame, MasterImportedPlayer, Phase } from "@/lib/types";
import { Person, TopBar } from "@/components/game";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const STORAGE_KEY = "master-admin";

const PHASE_VARIANT: Record<Phase, "default" | "secondary" | "outline"> = {
  lobby: "secondary",
  playing: "default",
  leaderboard: "outline",
  finished: "secondary",
};

const gameDetail = (game: MasterGame, t: Dict) =>
  game.phase === "playing"
    ? [!game.tiebreak && t.turn(game.turnNumber), game.turnStatus && t.turnStatuses[game.turnStatus]].filter(Boolean).join(" · ")
    : undefined;

interface DeleteDialogProps {
  title: string;
  label: string;
  disabled: boolean;
  onConfirm: () => void;
}

const DeleteDialog = ({ title, label, disabled, onConfirm }: DeleteDialogProps) => {
  const t = useT();
  const confirm = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} />}>
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={confirm}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">{t.cancel}</AlertDialogCancel>
          <AlertDialogAction ref={confirm} variant="destructive" size="lg" onClick={onConfirm}>
            {t.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

interface GamesTableProps {
  games: MasterGame[];
  deletingCode?: string;
  onDelete: (code: string) => void;
}

const GamesTable = ({ games, deletingCode, onDelete }: GamesTableProps) => {
  const t = useT();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-0">{t.room}</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">{t.players}</TableHead>
          <TableHead className="pr-0" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {games.map((game) => {
          const detail = gameDetail(game, t);
          return (
            <TableRow key={game.code}>
              <TableCell className="pl-0 font-mono font-bold tracking-widest">{game.code}</TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Badge variant={PHASE_VARIANT[game.phase]}>{t.phases[game.phase]}</Badge>
                  {detail && <span className="text-xs text-muted-foreground sm:text-sm">{detail}</span>}
                </div>
              </TableCell>
              <TableCell className="text-right tabular-nums">{game.playerCount}</TableCell>
              <TableCell className="pr-0 text-right">
                <div className="inline-flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-7 px-0 sm:w-auto sm:px-2.5"
                    aria-label={`Admin ${game.code}`}
                    nativeButton={false}
                    render={<a href={`/admin/${game.code}#${game.adminKey}`} />}
                  >
                    <SlidersHorizontal />
                    <span className="hidden sm:inline">Admin</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-7 px-0 sm:w-auto sm:px-2.5"
                    aria-label={`TV ${game.code}`}
                    nativeButton={false}
                    render={<a href={`/present/${game.code}`} />}
                  >
                    <Monitor />
                    <span className="hidden sm:inline">TV</span>
                  </Button>
                  <DeleteDialog
                    title={t.deleteRoomQuestion(game.code)}
                    label={t.deleteRoom(game.code)}
                    disabled={deletingCode === game.code}
                    onConfirm={() => onDelete(game.code)}
                  />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};

interface ImportedTableProps {
  players: MasterImportedPlayer[];
  deletingId?: string;
  onDelete: (id: string) => void;
}

const ImportedTable = ({ players, deletingId, onDelete }: ImportedTableProps) => {
  const t = useT();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-0">{t.player}</TableHead>
          <TableHead className="text-right">{t.friends}</TableHead>
          <TableHead className="pr-0 text-right">{t.family}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((player) => (
          <TableRow key={player.id}>
            <TableCell className="w-full max-w-0 pl-0">
              <div className="flex min-w-0 items-center gap-2">
                <Person name={player.name} photoUrl={player.photoUrl} className="size-7 shrink-0" />
                <span className="truncate font-medium">{player.name}</span>
              </div>
            </TableCell>
            <TableCell className="text-right tabular-nums">{player.friendCount}</TableCell>
            <TableCell className="pr-0 text-right text-muted-foreground tabular-nums">{player.familyCount}</TableCell>
            <TableCell className="w-10 p-0 text-right">
              <DeleteDialog
                title={t.deleteListQuestion(player.name)}
                label={t.deleteList(player.name)}
                disabled={deletingId === player.id}
                onConfirm={() => onDelete(player.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const layout = (links: number[][], sizes: number[], labels: number[], width: number, height: number) => {
  const pos = sizes.map((_, i) => ({ x: Math.cos((2 * Math.PI * i) / sizes.length), y: Math.sin((2 * Math.PI * i) / sizes.length) }));
  const linked = new Set(links.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const push = (i: number, dx: number, dy: number) => [(pos[i].x += dx), (pos[i].y += dy)];
  for (let step = 0, steps = 300; step < steps; step++) {
    const force = pos.map((p) => ({ x: -p.x * 0.05, y: -p.y * 0.05 }));
    for (let i = 0; i < pos.length; i++)
      for (let j = 0; j < pos.length; j++) {
        const [dx, dy] = [pos[i].x - pos[j].x, pos[i].y - pos[j].y];
        const d2 = dx * dx + dy * dy + 1e-3;
        if (i !== j) [(force[i].x += (dx / d2) * 0.04), (force[i].y += (dy / d2) * 0.04)];
      }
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
    for (let i = 0; i < pos.length; i++)
      for (let j = i + 1; j < pos.length; j++) {
        const [dx, dy] = [pos[j].x - pos[i].x, pos[j].y - pos[i].y];
        const [upper, lower] = dy >= 0 ? [i, j] : [j, i];
        const [ox, oy] = [88 - Math.abs(dx), (sizes[upper] + sizes[lower]) / 2 + labels[upper] + 10 - Math.abs(dy)];
        if (ox <= 0 || oy <= 0) continue;
        const [sx, sy] = ox < oy ? [(Math.sign(dx) || 1) * ox * 0.5, 0] : [0, (Math.sign(dy) || 1) * oy * 0.5];
        [push(i, -sx, -sy), push(j, sx, sy)];
      }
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

const FriendGraph = ({ players, friendships, mutuals, shared }: FriendGraphProps) => {
  const t = useT();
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
              <p className="mb-1.5 text-sm font-medium">{t.mutualFriends(common.length)}</p>
              <ul className="space-y-0.5">
                {common.slice(0, 12).map((name, i) => (
                  <li key={i}>{name}</li>
                ))}
              </ul>
              {common.length > 12 && <p className="mt-1 text-muted-foreground">{t.andMore(common.length - 12)}</p>}
            </>
          ) : (
            <>
              <p className="mb-1.5 text-sm font-medium">{card.name}</p>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
                <dt className="text-muted-foreground">{t.friends}</dt>
                <dd className="text-right">{card.friendCount}</dd>
                <dt className="text-muted-foreground">{t.family}</dt>
                <dd className="text-right">{card.familyCount}</dd>
                <dt className="text-muted-foreground">{t.connections}</dt>
                <dd className="text-right">{count(friendships, card.id)}</dd>
                <dt className="text-muted-foreground">{t.mutualFriendWith}</dt>
                <dd className="text-right">{count(mutuals, card.id)}</dd>
              </dl>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface MasterKeyFormProps {
  error?: string;
  onSave: (key: string) => void;
}

const MasterKeyForm = ({ error, onSave }: MasterKeyFormProps) => {
  const t = useT();
  const [value, setValue] = useState("");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-xl font-bold">{t.adminKey}</h1>
      <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), value.trim() && onSave(value.trim())]}>
        <Input
          type="password"
          aria-label={t.adminKey}
          className="h-14 font-mono text-base"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <Button type="submit" size="xl" disabled={!value.trim()}>
          {t.logIn}
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
};

const MasterAdminPage = () => {
  const t = useT();
  const [masterKey, setMasterKey] = useState<string | null>();
  const [attempt, setAttempt] = useState(0);
  const [deletingCode, setDeletingCode] = useState<string>();
  const [deletingPlayerId, setDeletingPlayerId] = useState<string>();
  const [view, setView] = useState<"table" | "graph">("table");

  useEffect(() => {
    const fromLink = location.hash.slice(1);
    if (fromLink) [saved.set(STORAGE_KEY, fromLink), history.replaceState(null, "", location.pathname)];
    setMasterKey(saved.get(STORAGE_KEY));
  }, []);

  const { overview, error } = useMasterAdmin(masterKey, attempt);

  const submitKey = (key: string) => {
    saved.set(STORAGE_KEY, key);
    setMasterKey(key);
    setAttempt((n) => n + 1);
  };

  const logout = () => {
    saved.set(STORAGE_KEY, null);
    setMasterKey(null);
    setAttempt(0);
  };

  const removeRoom = async (code: string) => {
    setDeletingCode(code);
    try {
      const res = await fetch(`/api/admin/rooms/${code}`, {
        method: "DELETE",
        headers: masterKey ? { "x-admin-key": masterKey } : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t.deleteRoomFailed);
      toast.success(t.roomDeleted(code));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeletingCode(undefined);
    }
  };

  const removeImportedList = async (id: string) => {
    setDeletingPlayerId(id);
    try {
      const res = await fetch(`/api/admin/friends/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: masterKey ? { "x-admin-key": masterKey } : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t.deleteListFailed);
      toast.success(t.listDeleted);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeletingPlayerId(undefined);
    }
  };

  const bar = (
    <TopBar admin>
      {overview?.authRequired && error?.status !== 403 && (
        <Button variant="ghost" onClick={logout}>
          <LogOut /> {t.logOut}
        </Button>
      )}
    </TopBar>
  );
  if (masterKey === undefined) return bar;
  if (error?.status === 403)
    return (
      <>
        {bar}
        <MasterKeyForm error={attempt > 0 || masterKey ? error.message : undefined} onSave={submitKey} />
      </>
    );
  if (!overview)
    return (
      <>
        {bar}
        <main className="grid min-h-dvh place-items-center text-muted-foreground">{error?.message ?? "…"}</main>
      </>
    );

  const canGraph = overview.importedPlayers.length > 1;
  const showGraph = canGraph && view === "graph";

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 pt-20 pb-6">
      {bar}
      <h1 className="sr-only">Admin</h1>

      {error && <p className="text-sm text-destructive">{error.message}</p>}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{t.games(overview.games.length)}</h2>
        {overview.games.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noGames}</p>
        ) : (
          <GamesTable games={overview.games} deletingCode={deletingCode} onDelete={removeRoom} />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t.importedLists(overview.importedPlayers.length)}</h2>
          {canGraph && (
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(v) => v[0] && setView(v[0] as typeof view)}
              aria-label={t.view}
            >
              <ToggleGroupItem value="table">{t.table}</ToggleGroupItem>
              <ToggleGroupItem value="graph">{t.graph}</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        {overview.importedPlayers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noLists}</p>
        ) : showGraph ? (
          <FriendGraph
            players={overview.importedPlayers}
            friendships={overview.friendships}
            mutuals={overview.mutuals}
            shared={overview.shared}
          />
        ) : (
          <ImportedTable players={overview.importedPlayers} deletingId={deletingPlayerId} onDelete={removeImportedList} />
        )}
      </section>
    </main>
  );
};

export default MasterAdminPage;
