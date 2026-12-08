"use client";

import { Check, Copy, Eye, EyeOff, Loader2, Mic, Monitor, Pencil, RotateCw, Shuffle, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { fullPhoto, nameMatches, profileUrlOf } from "@/lib/facebook";
import {
  castVote,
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
  voterIds,
} from "@/lib/client";
import { useT } from "@/lib/lang";
import type { Friend, ImportStatus, RoomView } from "@/lib/types";
import { Board, CastButton, Mystery, Person, PlayerName, Podium, Presenters, voteCounts } from "@/components/game";
import { JoinPicker, OnStage, OutcomeBadge } from "@/components/player";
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
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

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

interface DockProps {
  children: ReactNode;
}

const Dock = ({ children }: DockProps) => (
  <div className="fixed inset-x-0 bottom-0 border-t bg-background/90 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
    <div className="mx-auto flex max-w-md gap-3 *:flex-1">{children}</div>
  </div>
);

interface ViewProps {
  room: RoomView;
  act: Act;
  busy: boolean;
}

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

  const query = search.trim();
  const matches = friends.filter((f) => !room.players.some((p) => p.id === f.id) && nameMatches(f.name, query));
  const importing = isImporting(room);
  const importingPlayer = room.players.some((p) => p.importStatus === "importing");
  const command = scrapeCommand(room.code, adminKey);
  const stopped = useScraperStopped(room, loaded);
  const add = (name: string, url: string) =>
    act("addPlayer", { name, profileUrl: url }).then((ok) => ok && [setSearch(""), setProfileUrl("")]);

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
      <Combobox
        items={matches}
        filter={null}
        itemToStringLabel={(f: Friend) => f.name}
        value={null}
        onValueChange={(f: Friend | null) => f && add(f.name, profileUrlOf(f.id))}
        inputValue={search}
        onInputValueChange={(value, { reason }) => reason !== "input-clear" && setSearch(value)}
        open={open && matches.length > 0}
        onOpenChange={(next, { reason }) => reason !== "item-press" && setOpen(next)}
        limit={8}
        autoHighlight
      >
        <ComboboxInput
          className="h-12 [&_input]:text-base"
          placeholder={friends.length ? t.addPlayer : t.waitingForScraper}
          disabled={!friends.length}
          showTrigger={false}
        />
        <ComboboxContent>
          <ComboboxList>
            {(f: Friend) => (
              <ComboboxItem key={f.id} value={f} className="min-h-12 text-base">
                <Person name={f.name} photoUrl={f.photoUrl} className="size-8" />
                {f.name}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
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
      {room.players.length > 0 && (
        <Table className="text-base">
          <TableBody>
            {room.players.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="w-full max-w-0 truncate font-medium">
                  <PlayerName room={room} id={p.id} />
                </TableCell>
                <TableCell>
                  <ImportBadge status={p.importStatus} onRetry={() => act("retryImport", { id: p.id })} />
                </TableCell>
                <TableCell className="w-12 p-0">
                  <Button
                    variant="ghost"
                    size="icon-xl"
                    aria-label={t.remove(nameOf(room, p.id))}
                    onClick={() => act("removePlayer", { id: p.id }).then((ok) => ok && p.id === playerId && onSelfRemoved())}
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dock>
        <Button size="xl" onClick={() => act("start")} disabled={room.players.length < 3 || importing || busy}>
          {room.players.length < 3
            ? t.addMore(3 - room.players.length)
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

interface TurnControlsProps extends ViewProps {
  playerId: string | null;
  adminKey: string;
}

const TurnControls = ({ room, act, busy, playerId, adminKey }: TurnControlsProps) => {
  const t = useT();
  const turn = room.turn!;
  const voters = voterIds(room);
  const counts = voteCounts(turn.votes);
  const onStage = !!playerId && turn.speakers.includes(playerId);
  const canVote = !!playerId && !onStage && turn.status === "voting";
  const [manual, setManual] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string>();
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [selected, setSelected] = useState<string>();
  const [locked, setLocked] = useState(false);
  const [shown, setShown] = useState(false);
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState<string>();
  const hasVoted = !!playerId && (locked || !!choice || room.voted.includes(playerId));
  const [preview, setPreview] = useState<string>();
  const intro = turn.status === "intro";

  useEffect(() => {
    if (!intro) return;
    fetch(`/api/rooms/${room.code}/admin`, { headers: { "x-admin-key": adminKey } })
      .then((r) => r.json())
      .then(
        (body: { photoUrl?: string }) => setPreview(body.photoUrl),
        () => {},
      );
  }, [room.code, adminKey, intro]);

  const setVote = (voterId: string, pick: string | null) =>
    act("setVote", { voterId, choice: pick }).then((ok) => ok && setManual((m) => ({ ...m, [voterId]: pick ?? "" })));
  const confirmVote = async () => {
    setVoting(true);
    const result = await castVote(room.code, turn.id, playerId!, selected!, t);
    if (result.ok) [result.choice && setChoice(result.choice), setLocked(true)];
    else setVoteError(result.error);
    setVoting(false);
  };
  const others = voters.filter((id) => id !== playerId);
  const groups = [
    [t.waitingFor, others.filter((id) => !room.voted.includes(id))],
    [t.votedByYou, others.filter((id) => room.voted.includes(id) && id in manual)],
  ] as const;

  return (
    <>
      {turn.status === "intro" &&
        (onStage ? <OnStage room={room} voterId={playerId!} /> : <Presenters room={room} className="pt-4 text-3xl" />)}
      <div className={cn("flex flex-col items-center gap-3", intro && !preview && "hidden")}>
        {onStage && turn.status === "voting" && (
          <Badge variant="secondary" className="h-8 gap-1.5 px-3 text-sm">
            <Mic className="size-4" /> {t.yourTurn}
          </Badge>
        )}
        <Mystery
          name={turn.mystery.name}
          photoUrl={fullPhoto(turn.mystery.photoUrl ?? preview)}
          className="size-36 [&_[data-slot=avatar-fallback]]:text-4xl"
        />
        {intro ? (
          <Button variant="outline" size="lg" className="h-11" onClick={() => act("reroll")} disabled={busy}>
            <Shuffle /> {t.changePerson}
          </Button>
        ) : (
          <h2 className="min-h-8 text-center text-2xl font-extrabold tracking-tight">{turn.mystery.name}</h2>
        )}
      </div>
      {canVote && !hasVoted ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            {turn.speakers.map((id) => (
              <Button
                key={id}
                variant={selected === id ? "secondary" : "outline"}
                className={cn("h-16 justify-between rounded-xl px-4 text-lg", selected === id && "ring-2 ring-ring")}
                aria-pressed={selected === id}
                disabled={voting}
                onClick={() => [setSelected(id), setVoteError(undefined)]}
              >
                <PlayerName room={room} id={id} />
                {selected === id && <Check className="size-5 shrink-0" />}
              </Button>
            ))}
          </div>
          <Button size="xl" className="w-full" disabled={!selected || voting} onClick={confirmVote}>
            {t.vote}
          </Button>
          {voteError && <p className="text-center text-sm text-destructive">{voteError}</p>}
        </div>
      ) : (
        <div className={cn("grid grid-cols-2 gap-3", turn.status === "intro" && "hidden")}>
          {turn.speakers.map((id) => {
            const owner = turn.status === "revealed" && id === turn.ownerId;
            return (
              <div key={id} className="flex flex-col gap-2">
                <div
                  className={cn(
                    "flex min-h-16 items-center justify-center rounded-xl border bg-card p-3 text-center text-lg font-bold transition-colors duration-200",
                    owner && "border-good bg-good text-black",
                  )}
                >
                  <PlayerName room={room} id={id} />
                </div>
                <span
                  className={cn(
                    "flex items-center justify-center gap-1.5 text-xl font-black tabular-nums",
                    turn.status !== "revealed" && "invisible",
                  )}
                  aria-label={t.votesLabel(counts[id] ?? 0)}
                >
                  <Users className="size-5" /> {counts[id] ?? 0}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {canVote && hasVoted && (
        <div className="flex items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <Check className="size-4 shrink-0 text-good" />
            {shown && choice ? <PlayerName room={room} id={choice} /> : t.voteSent}
          </span>
          {choice && (
            <Button variant="ghost" size="sm" onClick={() => setShown((v) => !v)}>
              {shown ? <EyeOff /> : <Eye />}
              {shown ? t.hide : t.showChoice}
            </Button>
          )}
        </div>
      )}
      {turn.status === "revealed" && playerId && (
        <div className="flex justify-center">
          <OutcomeBadge room={room} voterId={playerId} />
        </div>
      )}
      {turn.status === "voting" && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">{t.votesHeading}</span>
            <span className="text-2xl font-bold tabular-nums">
              {room.voted.length} / {voters.length}
            </span>
          </div>
          <Progress value={voters.length ? (room.voted.length / voters.length) * 100 : 0} />
          {groups.flatMap(([title, ids]) => [
            ids.length > 0 && (
              <h3 key={title} className="pt-2 text-sm text-muted-foreground">
                {title}
              </h3>
            ),
            ...ids.map((id) => (
              <div key={id} className="flex min-h-12 items-center gap-3">
                <PlayerName room={room} id={id} className="min-w-0 flex-1 text-base font-medium" />
                {manual[id] && <span className="truncate text-muted-foreground">{nameOf(room, manual[id])}</span>}
                <Popover open={editing === id} onOpenChange={(open) => setEditing(open ? id : undefined)}>
                  <PopoverTrigger render={<Button variant="ghost" size="icon-xl" aria-label={t.voteFor(nameOf(room, id))} />}>
                    <Pencil />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto">
                    <ToggleGroup
                      variant="outline"
                      spacing={0}
                      value={manual[id] ? [manual[id]] : []}
                      onValueChange={(v) => [setVote(id, v[0] ?? null), setEditing(undefined)]}
                    >
                      {turn.speakers.map((speaker) => (
                        <ToggleGroupItem
                          key={speaker}
                          value={speaker}
                          aria-label={t.votesOn(nameOf(room, id), nameOf(room, speaker))}
                          className="h-11 max-w-28 min-w-20 truncate px-3 text-base"
                        >
                          {nameOf(room, speaker)}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </PopoverContent>
                </Popover>
              </div>
            )),
          ])}
        </section>
      )}
      <Dock>
        {turn.status === "intro" && (
          <Button size="xl" onClick={() => act("showPhoto")} disabled={busy}>
            {t.showPhoto}
          </Button>
        )}
        {turn.status === "voting" && (
          <Button size="xl" variant={canVote && !hasVoted ? "secondary" : "default"} onClick={() => act("reveal")} disabled={busy}>
            {t.showAnswer}
          </Button>
        )}
        {turn.status === "revealed" && (
          <Button size="xl" onClick={() => act("next")} disabled={busy}>
            {t.next}
          </Button>
        )}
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
  const { room, setRoom, error } = useRoom(code, adminKey);
  const { ready, playerId, join, leave } = usePlayer(code, room);
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!room?.nextCode || room.code !== code.toUpperCase() || !adminKey) return;
    saved.set(`admin:${room.nextCode}`, adminKey);
    router.replace(`/admin/${room.nextCode}`);
  }, [room?.code, room?.nextCode, code, adminKey, router]);

  if (adminKey === undefined || !ready) return null;
  if (!adminKey) return <KeyForm onSave={saveKey} />;
  if (!room) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error ?? "…"}</main>;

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
  const live = room.phase === "playing" || room.phase === "leaderboard";
  const canJoin = room.phase !== "finished" || room.players.some((p) => !room.claimed.includes(p.id));

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-2 pb-28">
      <header className="flex h-12 items-center gap-1">
        <span className="flex-1 font-mono text-lg font-bold tracking-widest text-muted-foreground">{code}</span>
        <Button variant="ghost" size="lg" className="hidden md:inline-flex" nativeButton={false} render={<a href={`/present/${code}`} />}>
          <Monitor /> {t.tvView}
        </Button>
        <CastButton code={code} />
        {playerId ? (
          <div className="flex min-w-0 items-center gap-1">
            <PlayerName room={room} id={playerId} className="font-medium" />
            {!live && (
              <Button variant="ghost" size="lg" className="h-11 text-base text-muted-foreground" onClick={leave}>
                {t.change}
              </Button>
            )}
          </div>
        ) : (
          canJoin && (
            <Button variant="secondary" size="lg" className="h-11" onClick={() => setJoining(true)}>
              {t.playToo}
            </Button>
          )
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
      <Dialog open={joining} onOpenChange={setJoining}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.playToo}</DialogTitle>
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
      {room.phase === "leaderboard" && (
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
      )}
      {room.phase === "finished" && (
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
      )}
    </main>
  );
};

export default AdminPage;
