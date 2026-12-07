"use client";

import { LogOut, Monitor, Play, RefreshCw, SlidersHorizontal, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { saved } from "@/lib/client";
import type { MasterGame, MasterImportedPlayer, MasterOverview, Phase, TurnStatus } from "@/lib/types";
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
  stage: "På scenen",
  voting: "Avstemning",
  revealed: "Avslørt",
};

const gameDetail = (game: MasterGame) => {
  if (game.phase === "playing") {
    const step = game.turnStatus ? TURN_LABEL[game.turnStatus] : undefined;
    if (game.tiebreak) return step;
    const progress = `Runde ${game.round}, ${game.turnNumber}/${game.turnsInRound}`;
    return step ? `${progress} · ${step}` : progress;
  }
  if (game.phase === "leaderboard" || (game.phase === "finished" && game.round > 0)) return `Runde ${game.round}`;
  return undefined;
};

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
                <Badge variant={PHASE_VARIANT[game.phase]}>
                  {game.tiebreak && game.phase === "playing" ? "Omspill" : PHASE_LABEL[game.phase]}
                </Badge>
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
}

const ImportedTable = ({ players }: ImportedTableProps) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead className="pl-0">Spiller</TableHead>
        <TableHead className="text-right">Venner</TableHead>
        <TableHead className="text-right">Familie</TableHead>
        <TableHead className="pr-0 text-right">Rom</TableHead>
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
          <TableCell className="text-right text-muted-foreground tabular-nums">{player.familyCount}</TableCell>
          <TableCell className="pr-0 text-right">
            <div className="inline-flex flex-wrap justify-end gap-1">
              {player.rooms.map((code) => (
                <Badge key={code} variant="secondary" className="font-mono">
                  {code}
                </Badge>
              ))}
            </div>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);

interface MasterKeyFormProps {
  error?: string;
  busy: boolean;
  onSave: (key: string) => void;
}

const MasterKeyForm = ({ error, busy, onSave }: MasterKeyFormProps) => {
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
        <Button type="submit" size="xl" disabled={!value.trim() || busy}>
          Logg inn
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </main>
  );
};

const MasterAdminPage = () => {
  const [masterKey, setMasterKey] = useState<string | null>();
  const [overview, setOverview] = useState<MasterOverview>();
  const [authNeeded, setAuthNeeded] = useState(false);
  const [authError, setAuthError] = useState<string>();
  const [serverError, setServerError] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string>();
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async (key: string | null, explicit = false) => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin", {
        cache: "no-store",
        headers: key ? { "x-admin-key": key } : undefined,
      });
      const json = await res.json();
      if (res.status === 403) {
        setOverview(undefined);
        setAuthNeeded(true);
        setAuthError(explicit || key ? json.error : undefined);
        setServerError(undefined);
        return;
      }
      if (!res.ok) {
        setServerError(json.error ?? "Kunne ikke laste oversikten.");
        return;
      }
      setOverview(json as MasterOverview);
      setAuthNeeded(false);
      setAuthError(undefined);
      setServerError(undefined);
    } catch {
      setServerError("Kunne ikke kontakte serveren.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const fromLink = location.hash.slice(1);
    if (fromLink) [saved.set(STORAGE_KEY, fromLink), history.replaceState(null, "", location.pathname)];
    const initial = saved.get(STORAGE_KEY);
    setMasterKey(initial);
    void load(initial);
  }, [load]);

  useEffect(() => {
    if (!overview || masterKey === undefined) return;
    const refresh = () => document.visibilityState === "visible" && void load(masterKey);
    const timer = setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [overview, masterKey, load]);

  const submitKey = (key: string) => {
    saved.set(STORAGE_KEY, key);
    setMasterKey(key);
    void load(key, true);
  };

  const logout = () => {
    saved.set(STORAGE_KEY, null);
    setOverview(undefined);
    setAuthNeeded(true);
    setAuthError(undefined);
    setMasterKey(null);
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
      await load(masterKey ?? null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setDeletingCode(undefined);
    }
  };

  const toggleScraper = async (enabled: boolean) => {
    setToggling(true);
    try {
      const res = await fetch("/api/admin", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...(masterKey && { "x-admin-key": masterKey }) },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Kunne ikke endre skraperen.");
      await load(masterKey ?? null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setToggling(false);
    }
  };

  if (masterKey === undefined) return null;
  if (authNeeded) return <MasterKeyForm error={authError} busy={refreshing} onSave={submitKey} />;
  if (serverError && !overview) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-destructive">{serverError}</p>
        <Button variant="secondary" onClick={() => void load(masterKey)} disabled={refreshing}>
          Prøv igjen
        </Button>
      </main>
    );
  }
  if (!overview) return <main className="grid min-h-dvh place-items-center text-muted-foreground">…</main>;

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 py-6">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Admin</h1>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Oppdater" onClick={() => void load(masterKey)} disabled={refreshing}>
            <RefreshCw className={cn(refreshing && "animate-spin")} />
          </Button>
          {overview.authRequired && (
            <Button variant="ghost" size="sm" onClick={logout}>
              <LogOut /> Logg ut
            </Button>
          )}
        </div>
      </header>

      {serverError && <p className="text-sm text-destructive">{serverError}</p>}

      <section className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-medium text-muted-foreground">Skraper på Mac</h2>
          <span className="text-sm">
            {overview.macScraper.enabled ? "På" : "Av"} · {overview.macScraper.online ? "Macen er tilkoblet" : "Macen er frakoblet"}
          </span>
        </div>
        <Button
          variant={overview.macScraper.enabled ? "secondary" : "default"}
          onClick={() => void toggleScraper(!overview.macScraper.enabled)}
          disabled={toggling}
        >
          {overview.macScraper.enabled ? <Square /> : <Play />}
          {overview.macScraper.enabled ? "Stopp" : "Start"}
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Spill ({overview.games.length})</h2>
        {overview.games.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ingen aktive spill.</p>
        ) : (
          <GamesTable games={overview.games} deletingCode={deletingCode} onDelete={removeRoom} />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Importerte vennelister ({overview.importedPlayers.length})</h2>
        {overview.importedPlayers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ingen importerte vennelister.</p>
        ) : (
          <ImportedTable players={overview.importedPlayers} />
        )}
      </section>
    </main>
  );
};

export default MasterAdminPage;
