"use client";

import { Check, ChevronRight, Eye, EyeOff, Mic, Search, X } from "lucide-react";
import { use, useEffect, useState } from "react";
import { cn } from "cn";
import { profileUrlOf } from "@/lib/facebook";
import { deviceId, post, saved, useRoom } from "@/lib/client";
import type { Friend, RoomView } from "@/lib/types";
import { BallotDrop, Board, CastButton, Person, PlayerName, Podium, Presenters, StackingShapes, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
}

const Join = ({ room, onJoin }: JoinProps) => {
  const open = room.phase !== "finished";
  const free = room.players.filter((p) => !room.claimed.includes(p.id));
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<{ query: string; people: Friend[] }>();
  const [listOpen, setListOpen] = useState(false);
  const [profileUrl, setProfileUrl] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch(`/api/rooms/${room.code}/people?q=${encodeURIComponent(search)}`)
      .then((r) => r.json())
      .then(
        (people: Friend[]) => live && setFound({ query: search, people }),
        () => {},
      );
    return () => void (live = false);
  }, [open, room.code, search]);

  const matches = found?.people ?? [];
  const notFound = search.trim().length > 1 && found?.query === search && !matches.length;

  const join = async (name: string, url: string) => {
    setPending(true);
    try {
      const { voterId } = await post<{ voterId: string }>(`/api/rooms/${room.code}/join`, { name, profileUrl: url, device: deviceId() });
      onJoin(voterId);
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pt-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">Hvem er du?</h1>
        <p className="text-sm text-muted-foreground">
          {open
            ? "Søk etter navnet ditt for å bli med i spillet."
            : free.length > 0
              ? "Velg navnet ditt for å se resultatet."
              : "Spillet er ferdig."}
        </p>
      </div>
      {open && (
        <div className="flex flex-col gap-4">
          <Combobox
            items={matches}
            filter={null}
            itemToStringLabel={(f: Friend) => f.name}
            value={null}
            onValueChange={(f: Friend | null) => f && join(f.name, profileUrlOf(f.id))}
            inputValue={search}
            onInputValueChange={(value, { reason }) => reason !== "input-clear" && [setSearch(value), setError(undefined)]}
            open={listOpen && matches.length > 0}
            onOpenChange={setListOpen}
            autoHighlight
          >
            <ComboboxInput
              className="h-14 w-full rounded-xl px-1 dark:bg-card [&_input]:text-base"
              placeholder="Søk etter fornavn og etternavn"
              autoComplete="name"
              disabled={pending}
              showTrigger={false}
            >
              <InputGroupAddon align="inline-start" className="pl-3">
                <Search className="size-5" />
              </InputGroupAddon>
            </ComboboxInput>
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
          {notFound && (
            <Card size="sm">
              <CardContent>
                <form className="flex flex-col gap-3" onSubmit={(e) => [e.preventDefault(), join(search.trim(), profileUrl)]}>
                  <label htmlFor="join-url" className="text-sm text-muted-foreground">
                    Fant vi deg ikke? Lim inn lenken til Facebook-profilen din.
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="join-url"
                      className="h-12 text-base"
                      placeholder="facebook.com/navn"
                      inputMode="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={profileUrl}
                      onChange={(e) => setProfileUrl(e.target.value)}
                    />
                    <Button type="submit" size="xl" className="h-12" disabled={pending || !profileUrl.trim()}>
                      Bli med
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {free.length > 0 && (
        <section className="flex flex-col gap-2.5 pt-2">
          {open && <h2 className="text-sm font-medium text-muted-foreground">Allerede lagt til? Velg navnet ditt.</h2>}
          <div className="divide-y divide-border overflow-hidden rounded-xl border bg-card/50">
            {free.map((p) => (
              <button
                key={p.id}
                type="button"
                className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-base transition-colors hover:bg-muted/60 active:bg-muted disabled:pointer-events-none disabled:opacity-50"
                disabled={pending}
                onClick={() => join(p.name, p.profileUrl)}
              >
                <PlayerName room={room} id={p.id} className="font-medium" />
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

interface WaitingProps {
  visual: React.ReactNode;
  title: string;
  text?: string;
  children?: React.ReactNode;
}

const Waiting = ({ visual, title, text, children }: WaitingProps) => (
  <div className="flex flex-1 animate-in flex-col items-center justify-center gap-10 text-center fade-in">
    {visual}
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {text && <p className="text-muted-foreground">{text}</p>}
    </div>
    {children}
  </div>
);

interface OnStageProps {
  room: RoomView;
  voterId: string;
}

const OnStage = ({ room, voterId }: OnStageProps) => {
  const rival = room.turn!.speakers.find((id) => id !== voterId)!;
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-8 text-center fade-in">
      <Mic className="size-12" />
      <h1 className="text-5xl font-semibold tracking-tight">Din tur!</h1>
      <Badge variant="secondary" className="h-9 px-3 text-sm">
        Mot <PlayerName room={room} id={rival} />
      </Badge>
    </div>
  );
};

interface VoteProps {
  room: RoomView;
  voterId: string;
}

const Vote = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [selected, setSelected] = useState<string>();
  const [locked, setLocked] = useState(false);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    try {
      const res = await fetch(`/api/rooms/${room.code}/vote`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ voterId, choice: selected, device: deviceId() }),
      });
      if (res.ok) [saved.set(`vote:${turn.id}`, selected!), setChoice(selected!)];
      if (res.ok || res.status === 409) setLocked(true);
      else setError((await res.json()).error);
    } catch {
      setError("Mistet forbindelsen. Prøv igjen.");
    } finally {
      setPending(false);
    }
  };

  if (locked || choice || room.voted.includes(voterId))
    return (
      <Waiting visual={<BallotDrop />} title="Stemmen er levert">
        {choice && (
          <div className="flex w-full flex-col items-center gap-3">
            <div className={cn("flex h-12 items-center text-lg font-medium", !shown && "invisible")}>
              <PlayerName room={room} id={choice} />
            </div>
            <Button variant="outline" size="lg" className="h-11 px-4" onClick={() => setShown((v) => !v)}>
              {shown ? <EyeOff /> : <Eye />}
              {shown ? "Skjul valget" : "Vis valget mitt"}
            </Button>
          </div>
        )}
      </Waiting>
    );

  return (
    <div className="flex flex-1 animate-in flex-col gap-6 fade-in">
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-40 [&_[data-slot=avatar-fallback]]:text-5xl" />
        <h1 className="text-xl font-semibold tracking-tight">Hvem kjenner personen?</h1>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        {turn.speakers.map((id) => (
          <Button
            key={id}
            variant={selected === id ? "secondary" : "outline"}
            className={cn("h-20 justify-between rounded-xl px-5 text-xl", selected === id && "ring-2 ring-ring")}
            aria-pressed={selected === id}
            disabled={pending}
            onClick={() => [setSelected(id), setError(undefined)]}
          >
            <PlayerName room={room} id={id} />
            {selected === id && <Check className="size-6" />}
          </Button>
        ))}
        <Button className="h-20 rounded-xl text-xl" disabled={!selected || pending} onClick={confirm}>
          Stem
        </Button>
        {error && <p className="text-center text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
};

const Reveal = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const onStage = turn.speakers.includes(voterId);
  const pick = turn.votes[voterId];
  const counts = voteCounts(turn.votes);
  const received = counts[voterId] ?? 0;
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-8 text-center fade-in">
      <div className="flex flex-col items-center gap-4">
        <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-32 [&_[data-slot=avatar-fallback]]:text-4xl" />
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{turn.mystery.name}</h1>
      </div>
      <Card className="w-full">
        <CardContent className="flex flex-col items-center gap-4">
          <span className="text-sm text-muted-foreground">Ekte venn</span>
          <span className="text-3xl font-semibold">
            <PlayerName room={room} id={turn.ownerId!} />
          </span>
          {onStage ? (
            <Badge variant="secondary" className="h-8 px-3 text-base">
              Du fikk {received} {received === 1 ? "stemme" : "stemmer"}
            </Badge>
          ) : pick ? (
            <Badge
              variant={pick === turn.ownerId ? "default" : "destructive"}
              className={cn("h-8 gap-1.5 px-3 text-base", pick === turn.ownerId && "bg-good text-black")}
            >
              {pick === turn.ownerId ? <Check /> : <X />}
              {pick === turn.ownerId ? "Riktig, +1" : "Feil"}
            </Badge>
          ) : (
            <Badge variant="outline" className="h-8 px-3 text-base">
              Ingen stemme
            </Badge>
          )}
          <div className="flex w-full flex-col border-t pt-3 text-sm">
            {turn.speakers.map((id) => (
              <div key={id} className="flex items-center justify-between py-1">
                <PlayerName room={room} id={id} />
                <span className="text-muted-foreground tabular-nums">
                  {counts[id] ?? 0} {counts[id] === 1 ? "stemme" : "stemmer"}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

const Turn = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  if (turn.status === "revealed") return <Reveal room={room} voterId={voterId} />;
  if (turn.speakers.includes(voterId)) return <OnStage room={room} voterId={voterId} />;
  if (turn.status === "voting") return <Vote room={room} voterId={voterId} />;
  return (
    <div className="flex flex-1 flex-col justify-center">
      <Presenters room={room} className="text-2xl" />
    </div>
  );
};

interface PlayPageProps {
  params: Promise<{ code: string }>;
}

const PlayPage = ({ params }: PlayPageProps) => {
  const { code } = use(params);
  const { room, error } = useRoom(code);
  const [voterId, setVoterId] = useState<string | null>();
  useEffect(() => setVoterId(saved.get(`voter:${code}`)), [code]);

  if (voterId === undefined) return null;
  if (!room) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error ?? "…"}</main>;

  const join = (id: string | null) => [saved.set(`voter:${code}`, id), setVoterId(id)];
  const leave = () => [
    fetch(`/api/rooms/${code}/join`, { method: "DELETE", body: JSON.stringify({ id: voterId, device: deviceId() }) }),
    join(null),
  ];
  const known = voterId && room.players.some((p) => p.id === voterId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center gap-2">
        <div className="flex-1">
          <Badge variant="secondary" className="h-7 px-2.5 font-mono text-sm font-semibold tracking-widest text-muted-foreground">
            {room.code}
          </Badge>
        </div>
        <CastButton code={room.code} />
        {!known && room.players.length > 0 && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {room.players.length} {room.players.length === 1 ? "spiller" : "spillere"}
          </span>
        )}
        {known && (
          <div className="flex min-w-0 items-center gap-1">
            <PlayerName room={room} id={voterId} className="font-medium" />
            {room.phase !== "playing" && (
              <Button variant="ghost" size="lg" className="h-11 text-base text-muted-foreground" onClick={leave}>
                Bytt
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {!known ? (
        <Join room={room} onJoin={join} />
      ) : room.phase === "lobby" ? (
        <Waiting title="Du er med" visual={<StackingShapes />} />
      ) : room.phase === "playing" && room.turn ? (
        <Turn key={room.turn.id} room={room} voterId={voterId} />
      ) : (
        <div className="flex flex-col gap-6 pt-6">
          <Podium room={room} highlight={voterId} className="text-lg" />
          {room.phase === "finished" && <Board room={room} highlight={voterId} className="text-lg" />}
        </div>
      )}
    </main>
  );
};

export default PlayPage;
