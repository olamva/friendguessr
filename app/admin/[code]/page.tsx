"use client";

import { Check, Loader2, Monitor, Pencil, RotateCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { nameMatches, profileUrlOf } from "@/lib/facebook";
import { isImporting, nameOf, post, saved, scraperStopped, useAdminKey, useFriends, useRoom, voterIds } from "@/lib/client";
import type { Friend, ImportStatus, RoomView } from "@/lib/types";
import { Board, CastButton, Person, PlayerName, Podium, Presenters, voteCounts } from "@/components/game";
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

interface ImportBadgeProps {
  status: ImportStatus;
  onRetry: () => void;
}

const ImportBadge = ({ status, onRetry }: ImportBadgeProps) =>
  status === "imported" ? (
    <Check aria-label="Importert" className="size-5 text-good" />
  ) : status === "importing" ? (
    <Loader2 aria-label="Importerer" className="size-5 animate-spin text-muted-foreground" />
  ) : status === "pending" ? (
    <Badge variant="secondary">I kø</Badge>
  ) : (
    <Button variant="ghost" size="sm" className="rounded-4xl bg-bad/15 text-bad hover:bg-bad/25 hover:text-bad" onClick={onRetry}>
      <RotateCw /> {status === "hidden" ? "Skjult liste" : "Feilet"}
    </Button>
  );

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
}

const Lobby = ({ room, act, busy, adminKey }: LobbyProps) => {
  const loaded = useFriends(room, adminKey);
  const friends = loaded ?? [];
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [profileUrl, setProfileUrl] = useState("");

  const query = search.trim();
  const matches = friends.filter((f) => !room.players.some((p) => p.id === f.id) && nameMatches(f.name, query));
  const importing = isImporting(room);
  const add = (name: string, url: string) =>
    act("addPlayer", { name, profileUrl: url }).then((ok) => ok && [setSearch(""), setProfileUrl("")]);

  return (
    <>
      {scraperStopped(room, loaded) && <p className="text-bad">Skraperen kjører ikke. Kjør kommandoen på storskjermen.</p>}
      <Combobox
        items={matches}
        filter={null}
        itemToStringLabel={(f: Friend) => f.name}
        value={null}
        onValueChange={(f: Friend | null) => f && add(f.name, profileUrlOf(f.id))}
        inputValue={search}
        onInputValueChange={(value, { reason }) => reason !== "input-clear" && setSearch(value)}
        open={open && matches.length > 0}
        onOpenChange={setOpen}
        limit={8}
        autoHighlight
      >
        <ComboboxInput
          className="h-12 [&_input]:text-base"
          placeholder={friends.length ? "Legg til spiller" : "Venter på skraperen"}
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
            aria-label={`Facebook-profillenke for ${search.trim()}`}
            className="h-12 text-base"
            value={profileUrl}
            onChange={(e) => setProfileUrl(e.target.value)}
            placeholder={`Profillenke for ${search.trim()}`}
            inputMode="url"
          />
          <Button type="submit" size="xl" disabled={!profileUrl || busy}>
            Legg til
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
                    aria-label={`Fjern ${nameOf(room, p.id)}`}
                    onClick={() => act("removePlayer", { id: p.id })}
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
          {room.players.length < 3 ? `Legg til ${3 - room.players.length} til` : importing ? "Importerer…" : "Start"}
        </Button>
      </Dock>
    </>
  );
};

const TurnControls = ({ room, act, busy }: ViewProps) => {
  const turn = room.turn!;
  const voters = voterIds(room);
  const counts = voteCounts(turn.votes);
  const [manual, setManual] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string>();
  const setVote = (voterId: string, choice: string | null) =>
    act("setVote", { voterId, choice }).then((ok) => ok && setManual((m) => ({ ...m, [voterId]: choice ?? "" })));
  const waiting = voters.filter((id) => !room.voted.includes(id) || id in manual);

  return (
    <>
      {turn.status === "intro" && <Presenters room={room} className="pt-4 text-3xl" />}
      <div className={cn("flex flex-col items-center gap-3", turn.status === "intro" && "hidden")}>
        <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-36 [&_[data-slot=avatar-fallback]]:text-4xl" />
        {turn.mystery.name && <h2 className="text-center text-2xl font-extrabold tracking-tight">{turn.mystery.name}</h2>}
      </div>
      <div className={cn("grid grid-cols-2 gap-3", turn.status === "intro" && "hidden")}>
        {turn.speakers.map((id) => {
          const owner = turn.status === "revealed" && id === turn.ownerId;
          return (
            <div
              key={id}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border bg-card p-3 text-center",
                owner && "text-good",
              )}
            >
              <span className="text-lg font-bold text-foreground">
                <PlayerName room={room} id={id} />
              </span>
              {turn.status === "revealed" && (
                <span className="flex items-center gap-1 text-2xl font-black tabular-nums">
                  {counts[id] ?? 0}
                  {owner && <Check className="size-5" strokeWidth={3} />}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {turn.status === "voting" && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">Stemmer</span>
            <span className="text-2xl font-bold tabular-nums">
              {room.voted.length} / {voters.length}
            </span>
          </div>
          <Progress value={voters.length ? (room.voted.length / voters.length) * 100 : 0} />
          {waiting.length > 0 && <h3 className="pt-2 text-sm text-muted-foreground">Venter på</h3>}
          {waiting.map((id) => (
            <div key={id} className="flex min-h-12 items-center gap-3">
              <PlayerName room={room} id={id} className="min-w-0 flex-1 text-base font-medium" />
              {editing !== id && !manual[id] ? (
                <Button variant="ghost" size="icon-xl" aria-label={`Stem for ${nameOf(room, id)}`} onClick={() => setEditing(id)}>
                  <Pencil />
                </Button>
              ) : (
                <ToggleGroup
                  variant="outline"
                  spacing={0}
                  value={manual[id] ? [manual[id]] : []}
                  onValueChange={(v) => setVote(id, v[0] ?? null)}
                >
                  {turn.speakers.map((choice) => (
                    <ToggleGroupItem
                      key={choice}
                      value={choice}
                      aria-label={`${nameOf(room, id)} stemmer på ${nameOf(room, choice)}`}
                      className="h-11 max-w-28 min-w-20 truncate px-3 text-base"
                    >
                      {nameOf(room, choice)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
            </div>
          ))}
        </section>
      )}
      <Dock>
        {turn.status === "intro" && (
          <Button size="xl" onClick={() => act("showPhoto")} disabled={busy}>
            Vis bilde
          </Button>
        )}
        {turn.status === "voting" && (
          <Button size="xl" onClick={() => act("reveal")} disabled={busy}>
            Vis svar
          </Button>
        )}
        {turn.status === "revealed" && (
          <Button size="xl" onClick={() => act("next")} disabled={busy}>
            Neste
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
  const [value, setValue] = useState("");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-xl font-bold">Adminnøkkel</h1>
      <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), onSave(value.trim())]}>
        <Input
          aria-label="Adminnøkkel"
          className="h-12 font-mono text-base"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <Button type="submit" size="xl" disabled={!value.trim()}>
          Lagre
        </Button>
      </form>
    </main>
  );
};

interface AdminPageProps {
  params: Promise<{ code: string }>;
}

const AdminPage = ({ params }: AdminPageProps) => {
  const { code } = use(params);
  const router = useRouter();
  const [adminKey, saveKey] = useAdminKey(code);
  const { room, setRoom, error } = useRoom(code, adminKey);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!room?.nextCode || room.code !== code.toUpperCase() || !adminKey) return;
    saved.set(`admin:${room.nextCode}`, adminKey);
    router.replace(`/admin/${room.nextCode}`);
  }, [room?.code, room?.nextCode, code, adminKey, router]);

  if (adminKey === undefined) return null;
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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-2 pb-28">
      <header className="flex h-12 items-center gap-1">
        <span className="flex-1 font-mono text-lg font-bold tracking-widest text-muted-foreground">{code}</span>
        <Button variant="ghost" size="lg" className="hidden md:inline-flex" nativeButton={false} render={<a href={`/present/${code}`} />}>
          <Monitor /> TV-visning
        </Button>
        <CastButton code={code} />
        {live && (
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="ghost" size="lg" className="h-11 text-muted-foreground" />}>
              Avslutt spill
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Avslutte spillet nå?</AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel size="lg" className="h-11">
                  Avbryt
                </AlertDialogCancel>
                <AlertDialogAction variant="destructive" size="lg" className="h-11" onClick={() => act("end")}>
                  Avslutt spill
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </header>
      {error && <p className="text-sm text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} act={act} busy={busy} adminKey={adminKey} />}
      {room.phase === "playing" && room.turn && <TurnControls key={room.turn.id} room={room} act={act} busy={busy} />}
      {room.phase === "leaderboard" && (
        <>
          <Podium room={room} className="pt-4 text-lg" />
          <Dock>
            <Button variant={room.more ? "secondary" : "default"} size="xl" onClick={() => act("finish")} disabled={busy}>
              Vis sluttresultat
            </Button>
            {room.more && (
              <Button size="xl" onClick={() => act("continue")} disabled={busy}>
                Fortsett
              </Button>
            )}
          </Dock>
        </>
      )}
      {room.phase === "finished" && (
        <>
          <Podium room={room} className="pt-4 text-lg" />
          <Board room={room} className="text-lg" />
          <Dock>
            <Button variant="secondary" size="xl" onClick={() => act("newRoom")} disabled={busy}>
              Nye spillere
            </Button>
            <Button size="xl" onClick={() => act("newGame")} disabled={busy}>
              Spill igjen
            </Button>
          </Dock>
        </>
      )}
    </main>
  );
};

export default AdminPage;
