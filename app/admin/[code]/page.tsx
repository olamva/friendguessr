"use client";

import { Check, ChevronDown, Copy, Loader2, Monitor, Trash2, X } from "lucide-react";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { nameOf, post, saved, useRoom, voterIds } from "@/lib/client";
import type { Friend, ImportStatus, RoomView } from "@/lib/types";
import { Board, Person, roundLabel, speakerTint, voteCounts } from "@/components/game";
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
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

const profileUrlOf = (id: string) => `https://www.facebook.com/${id.startsWith("id=") ? `profile.php?${id}` : id}`;

const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied"));

interface ImportBadgeProps {
  status: ImportStatus;
}

const ImportBadge = ({ status }: ImportBadgeProps) =>
  status === "imported" ? (
    <Check aria-label="Imported" className="size-4 text-good" />
  ) : status === "importing" ? (
    <Loader2 aria-label="Importing" className="size-4 animate-spin text-muted-foreground" />
  ) : status === "pending" ? (
    <Badge variant="secondary">Queued</Badge>
  ) : (
    <Badge className="bg-bad/15 text-bad">{status === "hidden" ? "Hidden list" : "Failed"}</Badge>
  );

interface CommandProps {
  text: string;
}

const Command = ({ text }: CommandProps) => (
  <div className="flex items-center gap-2 rounded-lg bg-card py-1 pr-1 pl-3 font-mono text-xs ring-1 ring-foreground/10">
    <span className="min-w-0 flex-1 truncate">{text}</span>
    <Button variant="ghost" size="icon-sm" aria-label="Copy" onClick={() => copy(text)}>
      <Copy />
    </Button>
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
  const [friends, setFriends] = useState<Friend[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  useEffect(() => {
    const load = () =>
      fetch(`/api/rooms/${room.code}/import`, { headers: { "x-admin-key": adminKey } })
        .then((r) => r.json())
        .then(setFriends, () => {});
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [room.code, adminKey]);

  const candidates = friends.filter((f) => !room.players.some((p) => p.id === f.id));
  const importing = room.players.some((p) => p.importStatus === "pending" || p.importStatus === "importing");
  const stopped = !room.scraperRunning && (friends.length === 0 || importing);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      {stopped && <p className="-mb-4 text-sm text-bad">Scraper not running. Run this command:</p>}
      {friends.length === 0 || stopped ? (
        <Command text={`pnpm scrape --room ${room.code} --key ${adminKey}`} />
      ) : (
        <Collapsible>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group -ml-2 text-muted-foreground" />}>
            Scraper <ChevronDown className="transition-transform group-data-panel-open:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <Command text={`pnpm scrape --room ${room.code} --key ${adminKey}`} />
          </CollapsibleContent>
        </Collapsible>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Players</CardTitle>
          <CardAction className="text-sm text-muted-foreground tabular-nums">{room.players.length}</CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Combobox
            items={candidates}
            itemToStringLabel={(f: Friend) => f.name}
            value={null}
            onValueChange={(f: Friend | null) =>
              f && act("addPlayer", { name: f.name, profileUrl: profileUrlOf(f.id) }).then((ok) => ok && setSearch(""))
            }
            inputValue={search}
            onInputValueChange={setSearch}
            limit={8}
            autoHighlight
          >
            <ComboboxInput
              className="h-10"
              placeholder={friends.length ? "Add a friend" : "Waiting for scraper…"}
              disabled={!friends.length}
              showTrigger={false}
            />
            <ComboboxContent>
              <ComboboxEmpty>No match</ComboboxEmpty>
              <ComboboxList>
                {(f: Friend) => (
                  <ComboboxItem key={f.id} value={f}>
                    <Person name={f.name} photoUrl={f.photoUrl} className="size-7" />
                    {f.name}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          {room.players.length > 0 && (
            <Table>
              <TableBody>
                {room.players.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="w-full truncate font-medium">{nameOf(room, p.id)}</TableCell>
                    <TableCell>
                      <ImportBadge status={p.importStatus} />
                    </TableCell>
                    <TableCell className="w-8 p-0">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${nameOf(room, p.id)}`}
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
          <Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group -ml-2 text-muted-foreground" />}>
              Not a friend? <ChevronDown className="transition-transform group-data-panel-open:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <form
                className="flex flex-col gap-2 pt-2 sm:flex-row"
                onSubmit={(e) => [
                  e.preventDefault(),
                  act("addPlayer", { name, profileUrl }).then((ok) => ok && [setName(""), setProfileUrl("")]),
                ]}
              >
                <Input aria-label="Name" className="h-9" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
                <Input
                  aria-label="Profile URL"
                  className="h-9"
                  value={profileUrl}
                  onChange={(e) => setProfileUrl(e.target.value)}
                  placeholder="Profile URL"
                />
                <Button type="submit" size="lg" disabled={!name.trim() || !profileUrl || busy}>
                  Add
                </Button>
              </form>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
        <CardFooter>
          <Button
            size="lg"
            className="h-11 w-full text-base"
            onClick={() => act("startRound")}
            disabled={room.players.length < 3 || importing || busy}
          >
            {room.players.length < 3 ? `Add ${3 - room.players.length} more` : importing ? "Importing…" : "Start"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

const TurnControls = ({ room, act, busy }: ViewProps) => {
  const turn = room.turn!;
  const voters = voterIds(room);
  const counts = voteCounts(turn.votes);
  const [manual, setManual] = useState<Record<string, string>>({});
  const setVote = (voterId: string, choice: string | null) =>
    act("setVote", { voterId, choice }).then((ok) => ok && setManual((m) => ({ ...m, [voterId]: choice ?? "" })));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground">{roundLabel(room)}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-5">
          <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-28 [&_[data-slot=avatar-fallback]]:text-3xl" />
          {turn.mystery.name && <h2 className="text-center text-2xl font-extrabold tracking-tight">{turn.mystery.name}</h2>}
          <div className="grid w-full grid-cols-2 gap-3">
            {turn.speakers.map((id, i) => {
              const owner = turn.status === "revealed" && id === turn.ownerId;
              return (
                <div
                  key={id}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl p-3 text-center",
                    owner ? "bg-good/15 text-good ring-1 ring-good" : speakerTint[i],
                  )}
                >
                  <span className="font-bold text-foreground">{nameOf(room, id)}</span>
                  {turn.status === "revealed" && (
                    <span className="flex items-center gap-1 text-lg font-bold tabular-nums">
                      {counts[id] ?? 0}
                      {owner && <Check className="size-4" />}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-4">
          {turn.status === "stage" && (
            <Button size="lg" className="h-12 text-base" onClick={() => act("openVote")} disabled={busy}>
              Open vote
            </Button>
          )}
          {turn.status === "voting" && (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Votes</span>
                <span className="text-2xl font-bold tabular-nums">
                  {room.voted.length} / {voters.length}
                </span>
              </div>
              <Progress value={voters.length ? (room.voted.length / voters.length) * 100 : 0} />
              {room.voted.length < voters.length && (
                <div className="flex flex-wrap gap-1.5">
                  {voters
                    .filter((id) => !room.voted.includes(id))
                    .map((id) => (
                      <Badge key={id} variant="secondary">
                        {nameOf(room, id)}
                      </Badge>
                    ))}
                </div>
              )}
              <Button size="lg" className="h-12 text-base" onClick={() => act("reveal")} disabled={busy}>
                Reveal
              </Button>
              <Collapsible>
                <CollapsibleTrigger
                  render={<Button variant="ghost" size="sm" className="group w-full justify-between text-muted-foreground" />}
                >
                  Manual votes <ChevronDown className="transition-transform group-data-panel-open:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <Table>
                    <TableBody>
                      {voters.map((id) => (
                        <TableRow key={id}>
                          <TableCell className="w-5 p-0">{room.voted.includes(id) && <Check className="size-4 text-good" />}</TableCell>
                          <TableCell className="w-full max-w-0 truncate">{nameOf(room, id)}</TableCell>
                          <TableCell className="p-1">
                            <ToggleGroup
                              size="sm"
                              variant="outline"
                              spacing={0}
                              className="ml-auto"
                              value={manual[id] ? [manual[id]] : []}
                              onValueChange={(v) => setVote(id, v[0] ?? null)}
                            >
                              {turn.speakers.map((choice) => (
                                <ToggleGroupItem key={choice} value={choice} className="max-w-24 truncate">
                                  {nameOf(room, choice).split(" ")[0]}
                                </ToggleGroupItem>
                              ))}
                            </ToggleGroup>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CollapsibleContent>
              </Collapsible>
            </>
          )}
          {turn.status === "revealed" && (
            <>
              <Button size="lg" className="h-12 text-base" onClick={() => act("next")} disabled={busy}>
                Next
              </Button>
              {Object.keys(turn.votes).length > 0 && (
                <Table>
                  <TableBody>
                    {Object.entries(turn.votes).map(([voter, choice]) => (
                      <TableRow key={voter}>
                        <TableCell className="truncate">{nameOf(room, voter)}</TableCell>
                        <TableCell className="truncate text-muted-foreground">{nameOf(room, choice)}</TableCell>
                        <TableCell className="w-6">
                          {choice === turn.ownerId ? <Check className="size-4 text-good" /> : <X className="size-4 text-bad" />}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

interface KeyFormProps {
  onSave: (key: string) => void;
}

const KeyForm = ({ onSave }: KeyFormProps) => {
  const [value, setValue] = useState("");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4">
      <Card>
        <CardHeader>
          <CardTitle>Admin key</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="flex gap-2" onSubmit={(e) => [e.preventDefault(), onSave(value.trim())]}>
            <Input aria-label="Admin key" className="h-9 font-mono" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
            <Button type="submit" size="lg" disabled={!value.trim()}>
              Save
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
};

interface AdminPageProps {
  params: Promise<{ code: string }>;
}

const AdminPage = ({ params }: AdminPageProps) => {
  const { code } = use(params);
  const { room, setRoom, error } = useRoom(code);
  const [adminKey, setAdminKey] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  useEffect(() => setAdminKey(saved.get(`admin:${code}`)), [code]);

  if (adminKey === undefined) return null;
  if (!adminKey) return <KeyForm onSave={(key) => [saved.set(`admin:${code}`, key), setAdminKey(key)]} />;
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
  const champion = room.ranking[0];
  const live = room.phase === "playing" || room.phase === "leaderboard";

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5">
      <header className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="h-8 px-3 font-mono text-base tracking-widest">
          {code}
        </Badge>
        <div className="flex-1" />
        {live && (
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="ghost" className="text-muted-foreground" />}>End game</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>End game now?</AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => act("end")}>
                  End game
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button variant="secondary" nativeButton={false} render={<a href={`/present/${code}`} target="_blank" rel="noreferrer" />}>
          <Monitor /> Present
        </Button>
      </header>
      {error && <p className="text-sm text-bad">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} act={act} busy={busy} adminKey={adminKey} />}
      {room.phase === "playing" && room.turn && <TurnControls key={room.turn.id} room={room} act={act} busy={busy} />}
      {room.phase === "leaderboard" && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="flex-1 text-2xl font-bold">Round {room.round}</h1>
            <Button variant="outline" size="lg" onClick={() => act("finish")} disabled={busy}>
              Finish
            </Button>
            <Button size="lg" onClick={() => act("startRound")} disabled={busy}>
              Continue
            </Button>
          </div>
          <Board room={room} />
        </>
      )}
      {room.phase === "finished" && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="flex-1 text-2xl font-bold">
              {champion ? (
                <>
                  Champion: <span className="text-primary">{nameOf(room, champion)}</span>
                </>
              ) : (
                "Game over"
              )}
            </h1>
            <Button variant="outline" size="lg" onClick={() => act("newGame", { keepPlayers: false })} disabled={busy}>
              New game
            </Button>
            <Button size="lg" onClick={() => act("newGame", { keepPlayers: true })} disabled={busy}>
              Play again
            </Button>
          </div>
          <Board room={room} />
        </>
      )}
    </main>
  );
};

export default AdminPage;
