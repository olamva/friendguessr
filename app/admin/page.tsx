"use client";

import { LogOut, Monitor, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { saved, useMasterAdmin } from "@/lib/client";
import type { Dict } from "@/lib/i18n";
import { useT } from "@/lib/lang";
import type { MasterGame, MasterImportedPlayer, MasterOverview, Phase } from "@/lib/types";
import { FriendGraph } from "@/components/friend-graph";
import { Loading, Person, TopBar } from "@/components/game";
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
  onConfirm: () => void;
}

const DeleteDialog = ({ title, label, onConfirm }: DeleteDialogProps) => {
  const t = useT();
  const confirm = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} />}>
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
  onDelete: (code: string) => void;
}

const GamesTable = ({ games, onDelete }: GamesTableProps) => {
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
  onDelete: (id: string) => void;
}

const ImportedTable = ({ players, onDelete }: ImportedTableProps) => {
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
                onConfirm={() => onDelete(player.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
      <p role="alert" className="min-h-5 text-sm text-destructive">
        {error}
      </p>
    </main>
  );
};

const LingeringGraph = ({ shown, ...props }: { shown: boolean } & ComponentProps<typeof FriendGraph>) => {
  const [kept, setKept] = useState(shown);

  useEffect(() => {
    if (shown) return void setKept(true);
    const timer = setTimeout(() => setKept(false), 60_000);
    return () => clearTimeout(timer);
  }, [shown]);

  return (
    (shown || kept) && (
      <div className={shown ? "mx-[calc(50%-50vw)]" : "invisible fixed inset-x-0 top-0"}>
        <FriendGraph {...props} />
      </div>
    )
  );
};

const useRemoval = (overview: MasterOverview | undefined, masterKey: string | null | undefined) => {
  const [hidden, setHidden] = useState<string[]>([]);
  const [seen, setSeen] = useState("");
  const present = overview ? [...overview.games.map((g) => g.code), ...overview.importedPlayers.map((p) => p.id)] : [];
  if (seen !== present.join()) [setSeen(present.join()), setHidden((h) => h.filter((id) => present.includes(id)))];

  const remove = async (id: string, url: string, failed: string, done: string) => {
    setHidden((h) => [...h, id]);
    try {
      const res = await fetch(url, { method: "DELETE", headers: masterKey ? { "x-admin-key": masterKey } : undefined });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? failed);
      toast.success(done);
    } catch (e) {
      setHidden((h) => h.filter((x) => x !== id));
      toast.error((e as Error).message);
    }
  };
  return [hidden, remove] as const;
};

const MasterAdminPage = () => {
  const t = useT();
  const [masterKey, setMasterKey] = useState<string | null>();
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<"table" | "graph">("table");

  useEffect(() => {
    const fromLink = location.hash.slice(1);
    if (fromLink) [saved.set(STORAGE_KEY, fromLink), history.replaceState(null, "", location.pathname + location.search)];
    setMasterKey(saved.get(STORAGE_KEY));
    if (new URLSearchParams(location.search).get("view") === "graph") setView("graph");
  }, []);

  const changeView = (next: typeof view) => {
    setView(next);
    history.replaceState(null, "", next === "graph" ? "?view=graph" : location.pathname);
  };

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

  const [hidden, remove] = useRemoval(overview, masterKey);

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
        <Loading error={error?.message} />
      </>
    );

  const games = overview.games.filter((g) => !hidden.includes(g.code));
  const lists = overview.importedPlayers.filter((p) => !hidden.includes(p.id));
  const canGraph = overview.importedPlayers.length > 1;
  const showGraph = canGraph && view === "graph";

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-8 px-4 pt-20 pb-6">
      {bar}
      <h1 className="sr-only">Admin</h1>

      {error && <p className="text-sm text-destructive">{error.message}</p>}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{t.games(games.length)}</h2>
        {games.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noGames}</p>
        ) : (
          <GamesTable
            games={games}
            onDelete={(code) => remove(code, `/api/admin/rooms/${code}`, t.deleteRoomFailed, t.roomDeleted(code))}
          />
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t.importedLists(lists.length)}</h2>
          {canGraph && (
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(v) => v[0] && changeView(v[0] as typeof view)}
              aria-label={t.view}
            >
              <ToggleGroupItem value="table">{t.table}</ToggleGroupItem>
              <ToggleGroupItem value="graph">{t.graph}</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        {lists.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noLists}</p>
        ) : (
          <>
            {canGraph && (
              <LingeringGraph
                shown={showGraph}
                players={overview.importedPlayers}
                friendships={overview.friendships}
                mutuals={overview.mutuals}
                shared={overview.shared}
              />
            )}
            {!showGraph && (
              <ImportedTable
                players={lists}
                onDelete={(id) => remove(id, `/api/admin/friends/${encodeURIComponent(id)}`, t.deleteListFailed, t.listDeleted)}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
};

export default MasterAdminPage;
