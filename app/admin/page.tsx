"use client";

import { LogOut, Monitor, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { saved, useMasterAdmin } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { MasterGame, MasterImportedPlayer, Phase, TurnStatus } from "@/lib/types";
import { Person } from "@/components/game";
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

const PHASE_LABEL: Record<Phase, string> = {
  lobby: "Lobby",
  playing: "Spiller",
  leaderboard: "Poengtavle",
  finished: "Fullført",
};

const PHASE_VARIANT: Record<Phase, "default" | "secondary" | "outline"> = {
  lobby: "secondary",
  playing: "default",
  leaderboard: "outline",
  finished: "secondary",
};

const TURN_LABEL: Record<TurnStatus, string> = {
  intro: "Intro",
  voting: "Avstemning",
  revealed: "Avslørt",
};

const gameDetail = (game: MasterGame) =>
  game.phase === "playing"
    ? [!game.tiebreak && `Tur ${game.turnNumber}`, game.turnStatus && TURN_LABEL[game.turnStatus]].filter(Boolean).join(" · ")
    : undefined;

interface GamesTableProps {
  games: MasterGame[];
  deletingCode?: string;
  onDelete: (code: string) => void;
}

const GamesTable = ({ games, deletingCode, onDelete }: GamesTableProps) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead className="pl-0">Rom</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="text-right">Spillere</TableHead>
        <TableHead className="pr-0" />
      </TableRow>
    </TableHeader>
    <TableBody>
      {games.map((game) => {
        const detail = gameDetail(game);
        return (
          <TableRow key={game.code}>
            <TableCell className="pl-0 font-mono font-bold tracking-widest">{game.code}</TableCell>
            <TableCell className="whitespace-normal">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Badge variant={PHASE_VARIANT[game.phase]}>{PHASE_LABEL[game.phase]}</Badge>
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
                <AlertDialog>
                  <AlertDialogTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" aria-label={`Slett rom ${game.code}`} disabled={deletingCode === game.code} />
                    }
                  >
                    <Trash2 />
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Slette rom {game.code}?</AlertDialogTitle>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel size="lg">Avbryt</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" size="lg" onClick={() => onDelete(game.code)}>
                        Slett
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);

interface ImportedTableProps {
  players: MasterImportedPlayer[];
  deletingId?: string;
  onDelete: (id: string) => void;
}

const ImportedTable = ({ players, deletingId, onDelete }: ImportedTableProps) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead className="pl-0">Spiller</TableHead>
        <TableHead className="text-right">Venner</TableHead>
        <TableHead className="pr-0 text-right">Familie</TableHead>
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
            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Slett vennelisten til ${player.name}`}
                    disabled={deletingId === player.id}
                  />
                }
              >
                <Trash2 />
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Slette vennelisten til {player.name}?</AlertDialogTitle>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel size="lg">Avbryt</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" size="lg" onClick={() => onDelete(player.id)}>
                    Slett
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);

const layout = (ids: string[], edges: [string, string][]) => {
  const pos = ids.map((_, i) => ({ x: Math.cos((2 * Math.PI * i) / ids.length), y: Math.sin((2 * Math.PI * i) / ids.length) }));
  const index = new Map(ids.map((id, i) => [id, i]));
  const links = edges.map(([a, b]) => [index.get(a)!, index.get(b)!]);
  for (let step = 0, steps = 300; step < steps; step++) {
    const force = pos.map((p) => ({ x: -p.x * 0.05, y: -p.y * 0.05 }));
    for (let i = 0; i < pos.length; i++)
      for (let j = 0; j < pos.length; j++) {
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy + 1e-3;
        if (i !== j) [(force[i].x += (dx / d2) * 0.04), (force[i].y += (dy / d2) * 0.04)];
      }
    for (const [a, b] of links) {
      const dx = (pos[b].x - pos[a].x) * 0.1;
      const dy = (pos[b].y - pos[a].y) * 0.1;
      [(force[a].x += dx), (force[a].y += dy), (force[b].x -= dx), (force[b].y -= dy)];
    }
    const heat = 0.5 * (1 - step / steps);
    pos.forEach((p, i) => [(p.x += force[i].x * heat), (p.y += force[i].y * heat)]);
  }
  const [cx, cy] = [pos.reduce((s, p) => s + p.x, 0) / pos.length, pos.reduce((s, p) => s + p.y, 0) / pos.length];
  pos
    .map((p) => ({ p, r: Math.hypot(p.x - cx, p.y - cy) || 1 }))
    .sort((a, b) => a.r - b.r)
    .forEach(({ p, r }, rank) => {
      const k = Math.sqrt((rank + 0.5) / pos.length) / r;
      [(p.x = (p.x - cx) * k), (p.y = (p.y - cy) * k)];
    });
  const [minX, maxX, minY, maxY] = [
    Math.min(...pos.map((p) => p.x)),
    Math.max(...pos.map((p) => p.x)),
    Math.min(...pos.map((p) => p.y)),
    Math.max(...pos.map((p) => p.y)),
  ];
  return new Map(
    ids.map((id, i) => [
      id,
      { x: 10 + (80 * (pos[i].x - minX)) / (maxX - minX || 1), y: 10 + (80 * (pos[i].y - minY)) / (maxY - minY || 1) },
    ]),
  );
};

interface FriendGraphProps {
  players: MasterImportedPlayer[];
  friendships: [string, string][];
  mutuals: [string, string][];
}

const FriendGraph = ({ players, friendships, mutuals }: FriendGraphProps) => {
  const [selected, setSelected] = useState<string>();
  const [hovered, setHovered] = useState<string>();
  const [scaleBy, setScaleBy] = useState<"links" | "friends">("links");
  const ids = players.map((p) => p.id).sort();
  const key = JSON.stringify([ids, friendships]);
  const pos = useMemo(() => layout(ids, friendships), [key]);
  const touches = (pairs: [string, string][], id: string) => pairs.some((pair) => pair.includes(selected!) && pair.includes(id));
  const count = (pairs: [string, string][], id: string) => pairs.filter((pair) => pair.includes(id)).length;
  const weight = (p: MasterImportedPlayer) => (scaleBy === "links" ? count(friendships, p.id) : p.friendCount);
  const maxWeight = Math.max(1, ...players.map(weight));
  const sizeOf = (p: MasterImportedPlayer) => 24 + 32 * Math.sqrt(weight(p) / maxWeight);
  const card = players.find((p) => p.id === (hovered ?? selected));
  const cardPos = card && pos.get(card.id);
  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        value={[scaleBy]}
        onValueChange={(v) => v[0] && setScaleBy(v[0] as typeof scaleBy)}
        aria-label="Størrelse etter"
      >
        <ToggleGroupItem value="links">Koblinger</ToggleGroupItem>
        <ToggleGroupItem value="friends">Venner</ToggleGroupItem>
      </ToggleGroup>
      <div className="relative aspect-square w-full rounded-lg border bg-card sm:aspect-[4/3]" onClick={() => setSelected(undefined)}>
        <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {mutuals.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={pos.get(a)?.x}
              y1={pos.get(a)?.y}
              x2={pos.get(b)?.x}
              y2={pos.get(b)?.y}
              vectorEffect="non-scaling-stroke"
              strokeDasharray="4 4"
              className={cn(
                "stroke-muted-foreground/25 transition-opacity",
                selected && (a === selected || b === selected ? "stroke-muted-foreground/70" : "opacity-0"),
              )}
            />
          ))}
          {friendships.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={pos.get(a)?.x}
              y1={pos.get(a)?.y}
              x2={pos.get(b)?.x}
              y2={pos.get(b)?.y}
              vectorEffect="non-scaling-stroke"
              className={cn(
                "stroke-muted-foreground/40 transition-opacity",
                selected && (a === selected || b === selected ? "stroke-primary stroke-2" : "opacity-10"),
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
                "absolute flex w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 transition-opacity",
                selected &&
                  player.id !== selected &&
                  (touches(friendships, player.id) ? "" : touches(mutuals, player.id) ? "opacity-60" : "opacity-20"),
              )}
              style={{ left: `${pos.get(player.id)?.x}%`, top: `${pos.get(player.id)?.y}%` }}
              aria-pressed={selected === player.id}
              onMouseEnter={() => setHovered(player.id)}
              onMouseLeave={() => setHovered(undefined)}
              onClick={(e) => [e.stopPropagation(), setSelected(selected === player.id ? undefined : player.id)]}
            >
              <div className="transition-[width,height]" style={{ width: size, height: size }}>
                <Person
                  name={player.name}
                  photoUrl={player.photoUrl}
                  className={cn("size-full", selected === player.id && "ring-2 ring-primary")}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] leading-tight sm:text-xs">{player.name}</span>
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
                : { top: `calc(${cardPos.y}% + ${sizeOf(card) / 2 + 20}px)` }),
            }}
          >
            <p className="mb-1.5 truncate text-sm font-medium">{card.name}</p>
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
          </div>
        )}
      </div>
    </div>
  );
};

interface MasterKeyFormProps {
  error?: string;
  onSave: (key: string) => void;
}

const MasterKeyForm = ({ error, onSave }: MasterKeyFormProps) => {
  const [value, setValue] = useState("");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-xl font-bold">Adminnøkkel</h1>
      <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), value.trim() && onSave(value.trim())]}>
        <Input
          type="password"
          aria-label="Adminnøkkel"
          className="h-14 font-mono text-base"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <Button type="submit" size="xl" disabled={!value.trim()}>
          Logg inn
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
};

const MasterAdminPage = () => {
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
      if (!res.ok) throw new Error(json.error ?? "Kunne ikke slette rommet.");
      toast.success(`Rom ${code} slettet`);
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
      if (!res.ok) throw new Error(json.error ?? "Kunne ikke slette vennelisten.");
      toast.success("Venneliste slettet");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeletingPlayerId(undefined);
    }
  };

  if (masterKey === undefined) return null;
  if (error?.status === 403) return <MasterKeyForm error={attempt > 0 || masterKey ? error.message : undefined} onSave={submitKey} />;
  if (!overview) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error?.message ?? "…"}</main>;

  const canGraph = overview.importedPlayers.length > 1;
  const showGraph = canGraph && view === "graph";

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 py-6">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Admin</h1>
        {overview.authRequired && (
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut /> Logg ut
          </Button>
        )}
      </header>

      {error && <p className="text-sm text-destructive">{error.message}</p>}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Spill ({overview.games.length})</h2>
        {overview.games.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ingen aktive spill.</p>
        ) : (
          <GamesTable games={overview.games} deletingCode={deletingCode} onDelete={removeRoom} />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            Importerte vennelister ({overview.importedPlayers.length}){showGraph && ` · ${overview.friendships.length} vennskap`}
          </h2>
          {canGraph && (
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(v) => v[0] && setView(v[0] as typeof view)}
              aria-label="Visning"
            >
              <ToggleGroupItem value="table">Tabell</ToggleGroupItem>
              <ToggleGroupItem value="graph">Graf</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        {overview.importedPlayers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ingen importerte vennelister.</p>
        ) : showGraph ? (
          <FriendGraph players={overview.importedPlayers} friendships={overview.friendships} mutuals={overview.mutuals} />
        ) : (
          <ImportedTable players={overview.importedPlayers} deletingId={deletingPlayerId} onDelete={removeImportedList} />
        )}
      </section>
    </main>
  );
};

export default MasterAdminPage;
