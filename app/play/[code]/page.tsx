"use client";

import { Check, Eye, EyeOff, Mic, Trophy, X } from "lucide-react";
import { use, useEffect, useState, type FormEvent } from "react";
import { cn } from "cn";
import { post, saved, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Marquee, Person, PlayerName, Presenters, roundLabel, SlidingShapes, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
  onRefresh: () => Promise<void>;
}

const Join = ({ room, onJoin, onRefresh }: JoinProps) => {
  const open = room.phase === "lobby" || room.phase === "leaderboard";
  const [name, setName] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    try {
      const { voterId } = await post<{ voterId: string }>(`/api/rooms/${room.code}/join`, { name, profileUrl });
      onJoin(voterId);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-8 pt-2">
      {open && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Bli med</CardTitle>
            <CardDescription>Skriv navnet ditt og lim inn lenken til Facebook-profilen din.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={submit}>
              <div className="flex flex-col gap-2">
                <label htmlFor="join-name" className="text-sm font-medium">
                  Navn
                </label>
                <Input
                  id="join-name"
                  className="h-12 text-base"
                  placeholder="Fornavn og etternavn"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="join-url" className="text-sm font-medium">
                  Facebook-profil
                </label>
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
                <p className="text-sm text-muted-foreground">Åpne profilen din på Facebook og kopier adressen.</p>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" size="xl" disabled={pending || !name.trim() || !profileUrl.trim()}>
                Bli med
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      {room.players.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm text-muted-foreground">{open ? "Allerede lagt til? Velg navnet ditt." : "Hvem er du?"}</h2>
          {room.players.map((p) => (
            <Button key={p.id} variant="outline" size="xl" className="h-14 justify-start text-base" onClick={() => onJoin(p.id)}>
              <PlayerName room={room} id={p.id} />
            </Button>
          ))}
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
  const turn = room.turn!;
  const rival = turn.speakers.find((id) => id !== voterId)!;
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-8 text-center fade-in">
      {turn.status === "voting" ? (
        <Person name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} className="size-40 [&_[data-slot=avatar-fallback]]:text-5xl" />
      ) : (
        <Mic className="size-12" />
      )}
      <div className="flex flex-col gap-2">
        <h1 className="text-5xl font-semibold tracking-tight">Din tur!</h1>
        <p className="text-muted-foreground">
          {turn.status === "voting" ? "Overbevis de andre om at du kjenner personen." : "Gå frem til TV-en."}
        </p>
      </div>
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
        body: JSON.stringify({ voterId, choice: selected }),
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
      <Waiting visual={<SlidingShapes />} title="Stemmen er levert" text="Venter på de andre.">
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
    <div className="flex flex-1 animate-in flex-col justify-center gap-8 text-center fade-in">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Neste på scenen</h1>
        <p className="text-muted-foreground">Gjør deg klar til å stemme.</p>
      </div>
      <Presenters room={room} className="text-2xl" />
    </div>
  );
};

interface PlayPageProps {
  params: Promise<{ code: string }>;
}

const PlayPage = ({ params }: PlayPageProps) => {
  const { code } = use(params);
  const { room, setRoom, error } = useRoom(code);
  const [voterId, setVoterId] = useState<string | null>();
  useEffect(() => setVoterId(saved.get(`voter:${code}`)), [code]);

  if (voterId === undefined) return null;
  if (!room) return <main className="grid min-h-dvh place-items-center text-muted-foreground">{error ?? "…"}</main>;

  const join = (id: string | null) => [saved.set(`voter:${code}`, id), setVoterId(id)];
  const refresh = async () => {
    const res = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
    if (res.ok) setRoom(await res.json());
  };
  const known = voterId && room.players.some((p) => p.id === voterId);
  const champion = room.ranking[0];

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center justify-between gap-2">
        <span className="font-mono text-lg font-semibold tracking-widest text-muted-foreground">{room.code}</span>
        {known && (
          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate font-medium">
              <PlayerName room={room} id={voterId} />
            </span>
            {room.phase !== "playing" && (
              <Button variant="ghost" size="lg" className="h-11 text-muted-foreground" onClick={() => join(null)}>
                Bytt
              </Button>
            )}
          </div>
        )}
      </header>
      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      {!known ? (
        <Join room={room} onJoin={join} onRefresh={refresh} />
      ) : room.phase === "lobby" ? (
        <Waiting
          title="Du er med"
          visual={
            room.players.length > 2 ? (
              <Marquee room={room} ids={room.players.map((p) => p.id)} />
            ) : (
              <div className="flex gap-3">
                {room.players.map((p) => (
                  <Person key={p.id} name={p.name} photoUrl={p.photoUrl} className="size-16" />
                ))}
              </div>
            )
          }
        />
      ) : room.phase === "playing" && room.turn ? (
        <Turn key={room.turn.id} room={room} voterId={voterId} />
      ) : (
        <div className="flex flex-col gap-6 pt-2">
          {room.phase === "finished" && champion && (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <Trophy className="size-10" />
              <span className="text-3xl font-semibold tracking-tight">
                <PlayerName room={room} id={champion} />
              </span>
              <span className="text-muted-foreground">{champion === voterId ? "Du vant!" : "Vinneren"}</span>
            </div>
          )}
          {room.phase === "leaderboard" && <h1 className="text-center text-2xl font-semibold tracking-tight">Etter runde {room.round}</h1>}
          <Board room={room} highlight={voterId} className="text-lg" />
        </div>
      )}
    </main>
  );
};

export default PlayPage;
