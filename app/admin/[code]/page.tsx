"use client";

import { Check, Copy, House, Loader2, Monitor, RotateCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type Dispatch, type SetStateAction, use, useEffect, useState } from "react";
import { toast } from "sonner";
import { profileUrlOf, searchByName } from "@/lib/facebook";
import {
  isImporting,
  nameOf,
  post,
  saved,
  scrapeCommand,
  useAdminKey,
  useFriends,
  usePlayer,
  useRoom,
  useScraperStopped,
} from "@/lib/client";
import { useT } from "@/lib/lang";
import type { Friend, ImportStatus, RoomView } from "@/lib/types";
import { Board, CastButton, Loading, PlayerName, Podium, RoomMissing } from "@/components/game";
import { JoinPicker } from "@/components/player";
import { Dock, TurnControls, type Act, type ViewProps } from "@/components/turn-controls";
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
import { FriendSearch } from "@/components/friend-search";
import { ComboboxInput } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

interface ImportBadgeProps {
  status: ImportStatus;
  onRetry: () => void;
}

const ImportBadge = ({ status, onRetry }: ImportBadgeProps) => {
  const t = useT();
  return status === "imported" ? (
    <Check aria-label={t.imported} className="size-5 text-good" />
  ) : status === "importing" ? (
    <Loader2 aria-label={t.importing} className="size-5 animate-spin text-muted-foreground" />
  ) : status === "pending" ? (
    <Badge variant="secondary">{t.queued}</Badge>
  ) : (
    <Button variant="ghost" size="sm" className="rounded-4xl bg-bad/15 text-bad hover:bg-bad/25 hover:text-bad" onClick={onRetry}>
      <RotateCw /> {status === "hidden" ? t.hiddenList : t.failed}
    </Button>
  );
};

interface RemoveButtonProps {
  room: RoomView;
  id: string;
  disabled: boolean;
  onRemove: () => void;
}

const RemoveButton = ({ room, id, disabled, onRemove }: RemoveButtonProps) => {
  const t = useT();
  const name = nameOf(room, id);
  return room.claimed.includes(id) ? (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-xl" aria-label={t.remove(name)} disabled={disabled} />}>
        <Trash2 />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t.removeNow(name)}</AlertDialogTitle>{" "}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" className="h-11">
            {t.cancel}
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" size="lg" className="h-11" onClick={onRemove}>
            {t.removeAction}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : (
    <Button variant="ghost" size="icon-xl" aria-label={t.remove(name)} disabled={disabled} onClick={onRemove}>
      <Trash2 />
    </Button>
  );
};

interface LobbyProps extends ViewProps {
  adminKey: string;
  playerId: string | null;
  onSelfRemoved: () => void;
}

const Lobby = ({ room, act, busy, adminKey, playerId, onSelfRemoved }: LobbyProps) => {
  const t = useT();
  const loaded = useFriends(room, adminKey);
  const friends = loaded ?? [];
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [profileUrl, setProfileUrl] = useState("");
  const [pending, setPending] = useState<RoomView["players"]>([]);
  const [removing, setRemoving] = useState<string[]>([]);
  const [retrying, setRetrying] = useState<string[]>([]);

  const during = (set: Dispatch<SetStateAction<string[]>>, id: string, run: () => Promise<boolean>) => {
    set((list) => [...list, id]);
    return run().finally(() => set((list) => list.filter((x) => x !== id)));
  };
  const players = room.players
    .filter((p) => !removing.includes(p.id))
    .map((p) => (retrying.includes(p.id) ? { ...p, importStatus: "pending" as const } : p));
  const shown = { ...room, players: [...players, ...pending.filter((p) => !room.players.some((q) => q.id === p.id))] };
  const query = search.trim();
  const matches = searchByName(
    friends.filter((f) => !shown.players.some((p) => p.id === f.id)),
    query,
  );
  const importing = isImporting(shown);
  const importingPlayer = room.players.some((p) => p.importStatus === "importing");
  const command = scrapeCommand(room.code, adminKey);
  const stopped = useScraperStopped(room, loaded);
  const add = (name: string, url: string) =>
    act("addPlayer", { name, profileUrl: url }).then((ok) => ok && [setSearch(""), setProfileUrl("")]);
  const pick = (f: Friend) => {
    const player = { id: f.id, name: f.name, profileUrl: profileUrlOf(f.id), photoUrl: f.photoUrl, importStatus: "pending" as const };
    setSearch("");
    setPending((list) => [...list, player]);
    act("addPlayer", { name: f.name, profileUrl: player.profileUrl }).then(() => setPending((list) => list.filter((p) => p !== player)));
  };

  return (
    <>
      {stopped && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-bad">{t.scraperStopped}</p>
          <div className="flex items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-3 font-mono text-xs">
            <span className="min-w-0 flex-1 truncate">{command}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t.copyCommand}
              onClick={() => navigator.clipboard.writeText(command).then(() => toast.success(t.copied))}
            >
              <Copy />
            </Button>
          </div>
        </div>
      )}
      <FriendSearch
        items={matches}
        value={null}
        onValueChange={(f) => f && pick(f)}
        inputValue={search}
        onInputValueChange={(value, { reason }) => !["input-clear", "item-press"].includes(reason) && setSearch(value)}
        open={open && matches.length > 0}
        onOpenChange={(next, { reason }) => reason !== "item-press" && setOpen(next)}
        autoHighlight
      >
        <ComboboxInput
          className="h-12 [&_input]:text-base"
          placeholder={friends.length ? t.addPlayer : t.waitingForScraper}
          disabled={!friends.length}
          showTrigger={false}
        />
      </FriendSearch>
      {query && !matches.length && friends.length > 0 && (
        <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), add(search.trim(), profileUrl)]}>
          <Input
            aria-label={t.profileLinkLabel(search.trim())}
            className="h-12 text-base"
            value={profileUrl}
            onChange={(e) => setProfileUrl(e.target.value)}
            placeholder={t.profileLinkPlaceholder(search.trim())}
            inputMode="url"
          />
          <Button type="submit" size="xl" disabled={!profileUrl || busy}>
            {t.add}
          </Button>
        </form>
      )}
      {shown.players.length > 0 && (
        <Table className="text-base">
          <TableBody>
            {shown.players.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="w-full max-w-0 truncate font-medium">
                  <PlayerName room={shown} id={p.id} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-center">
                    <ImportBadge
                      status={p.importStatus}
                      onRetry={() => during(setRetrying, p.id, () => act("retryImport", { id: p.id }))}
                    />
                  </div>
                </TableCell>
                <TableCell className="w-12 p-0">
                  <RemoveButton
                    room={shown}
                    id={p.id}
                    disabled={!room.players.some((q) => q.id === p.id)}
                    onRemove={() =>
                      during(setRemoving, p.id, () => act("removePlayer", { id: p.id })).then(
                        (ok) => ok && p.id === playerId && onSelfRemoved(),
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dock>
        <Button size="xl" onClick={() => act("start")} disabled={shown.players.length < 3 || importing || busy}>
          {shown.players.length < 3
            ? t.addMore(3 - shown.players.length)
            : importing
              ? !room.scraperRunning
                ? t.waitingScraper
                : importingPlayer
                  ? t.importingNow
                  : t.preparingImport
              : "Start"}
        </Button>
      </Dock>
    </>
  );
};

interface KeyFormProps {
  onSave: (key: string) => void;
}

const KeyForm = ({ onSave }: KeyFormProps) => {
  const t = useT();
  const [value, setValue] = useState("");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-xl font-bold">{t.adminKey}</h1>
      <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), onSave(value.trim())]}>
        <Input
          aria-label={t.adminKey}
          className="h-12 font-mono text-base"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <Button type="submit" size="xl" disabled={!value.trim()}>
          {t.save}
        </Button>
      </form>
    </main>
  );
};

interface AdminPageProps {
  params: Promise<{ code: string }>;
}

const AdminPage = ({ params }: AdminPageProps) => {
  const t = useT();
  const { code } = use(params);
  const router = useRouter();
  const [adminKey, saveKey] = useAdminKey(code);
  const { room, setRoom, error, missing } = useRoom(code, adminKey);
  const { ready, playerId, join } = usePlayer(code, room);
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!room?.nextCode || room.code !== code.toUpperCase() || !adminKey) return;
    saved.set(`admin:${room.nextCode}`, adminKey);
    router.replace(`/admin/${room.nextCode}`);
  }, [room?.code, room?.nextCode, code, adminKey, router]);

  if (adminKey === undefined || !ready) return null;
  if (!adminKey) return <KeyForm onSave={saveKey} />;
  if (missing) return <RoomMissing code={code} />;
  if (!room) return <Loading error={error} />;

  const act: Act = async (action, extra) => {
    setBusy(true);
    try {
      setRoom(await post(`/api/rooms/${code}/admin`, { action, ...extra }, adminKey));
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-2 pb-28">
      <AdminHeader room={room} act={act} code={code} playerId={playerId} onJoin={() => setJoining(true)} />
      <Dialog open={joining} onOpenChange={setJoining}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.joinGame}</DialogTitle>
          </DialogHeader>
          <JoinPicker
            room={room}
            onJoin={(id) => {
              join(id);
              setJoining(false);
            }}
          />
        </DialogContent>
      </Dialog>
      {error && <p className="text-sm text-bad">{error}</p>}
      {room.phase === "lobby" && (
        <Lobby room={room} act={act} busy={busy} adminKey={adminKey} playerId={playerId} onSelfRemoved={() => join(null)} />
      )}
      {room.phase === "playing" && room.turn && (
        <TurnControls key={room.turn.id} room={room} act={act} busy={busy} playerId={playerId} adminKey={adminKey} />
      )}
      {(room.phase === "leaderboard" || room.phase === "finished") && <Results room={room} act={act} busy={busy} playerId={playerId} />}
    </main>
  );
};

interface AdminHeaderProps {
  room: RoomView;
  act: Act;
  code: string;
  playerId: string | null;
  onJoin: () => void;
}

const AdminHeader = ({ room, act, code, playerId, onJoin }: AdminHeaderProps) => {
  const t = useT();
  const live = room.phase === "playing" || room.phase === "leaderboard";
  const canJoin = room.phase !== "finished" || room.players.some((p) => !room.claimed.includes(p.id));
  return (
    <header className="flex h-12 items-center gap-1">
      <span className="flex-1 font-mono text-lg font-bold tracking-widest text-muted-foreground">{code}</span>
      <Button variant="ghost" size="lg" className="hidden md:inline-flex" nativeButton={false} render={<a href={`/present/${code}`} />}>
        <Monitor /> {t.tvView}
      </Button>
      <CastButton code={code} />
      {!playerId && canJoin && (
        <Button variant="secondary" size="lg" className="h-11" onClick={onJoin}>
          {t.joinGame}
        </Button>
      )}
      {room.phase === "finished" && (
        <Button variant="ghost" size="icon-xl" aria-label={t.toHome} nativeButton={false} render={<a href="/" />}>
          <House />
        </Button>
      )}
      {live && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="ghost" size="lg" className="h-11 text-muted-foreground" />}>
            {t.endGame}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t.endGameNow}</AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="lg" className="h-11">
                {t.cancel}
              </AlertDialogCancel>
              <AlertDialogAction variant="destructive" size="lg" className="h-11" onClick={() => act("end")}>
                {t.endGame}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </header>
  );
};

interface ResultsProps extends ViewProps {
  playerId: string | null;
}

const Results = ({ room, act, busy, playerId }: ResultsProps) => {
  const t = useT();
  return room.phase === "leaderboard" ? (
    <>
      <Podium room={room} highlight={playerId ?? undefined} className="pt-4 text-lg" />
      <Dock>
        {room.more ? (
          <Button size="xl" onClick={() => act("continue")} disabled={busy}>
            {t.continue}
          </Button>
        ) : (
          <Button size="xl" onClick={() => act("finish")} disabled={busy}>
            {t.showFinal}
          </Button>
        )}
      </Dock>
    </>
  ) : (
    <>
      <Podium room={room} highlight={playerId ?? undefined} className="pt-4 text-lg" />
      <Board room={room} highlight={playerId ?? undefined} className="text-lg" />
      <Dock>
        <Button variant="secondary" size="xl" onClick={() => act("newRoom")} disabled={busy}>
          {t.newPlayers}
        </Button>
        <Button size="xl" onClick={() => act("newGame")} disabled={busy}>
          {t.playAgain}
        </Button>
      </Dock>
    </>
  );
};

export default AdminPage;
