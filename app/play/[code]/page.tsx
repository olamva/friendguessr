"use client";

import { Check, Eye, EyeOff, Hourglass, Lock, Mic, Sparkles, Trophy, UserPlus, Users, X } from "lucide-react";
import { use, useEffect, useState, type FormEvent } from "react";
import { cn } from "cn";
import { nameOf, post, saved, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Board, Person, PlayerName, StageBackdrop, roundLabel, speakerSolid, speakerTint, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const voteButtonSize = "h-[76px] w-full rounded-2xl px-5 text-xl font-extrabold";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
  onRefresh: () => Promise<void>;
}

const Join = ({ room, onJoin, onRefresh }: JoinProps) => {
  const canSelfJoin = room.phase === "lobby" || room.phase === "leaderboard";
  const [name, setName] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(undefined);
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

  if (!canSelfJoin) {
    return room.players.length === 0 ? (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
        <Hourglass className="size-10" />
        <p className="font-display text-2xl font-bold text-foreground">Venter på spillere</p>
      </div>
    ) : (
      <div className="flex flex-1 flex-col gap-4 pt-2">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Hvem er du?</h1>
          <p className="text-sm text-muted-foreground">Velg navnet ditt for å bli med tilbake</p>
        </div>
        <div className="flex flex-col gap-2.5">
          {room.players.map((p) => (
            <Button
              key={p.id}
              variant="outline"
              size="xl"
              className="h-16 justify-start rounded-2xl bg-card/80 px-4 text-lg font-bold ring-1 ring-white/10 backdrop-blur-sm"
              onClick={() => onJoin(p.id)}
            >
              <PlayerName room={room} id={p.id} />
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 pt-1">
      <div className="flex flex-col gap-1.5 text-center">
        <span className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-primary/14 px-3.5 py-1 text-xs font-bold tracking-[0.16em] text-primary uppercase ring-1 ring-primary/30">
          <Sparkles className="size-3.5" /> Hvem kjenner du?
        </span>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Bli med i rommet</h1>
      </div>

      <Card className="rounded-3xl bg-card/85 shadow-2xl ring-1 ring-white/10 backdrop-blur-md">
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="join-name" className="text-sm font-semibold text-foreground/90">
                Navn
              </label>
              <Input
                id="join-name"
                className="h-12 rounded-xl bg-background/70 px-4 text-base"
                placeholder="Fornavn og etternavn"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="join-url" className="text-sm font-semibold text-foreground/90">
                Facebook-profillenke
              </label>
              <Input
                id="join-url"
                className="h-12 rounded-xl bg-background/70 px-4 text-base"
                placeholder="facebook.com/navn"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Åpne profilen din i Facebook og kopier adressen, for eksempel facebook.com/navn.
              </p>
            </div>
            {error && <p className="rounded-xl bg-bad/14 px-3.5 py-2.5 text-sm font-medium text-bad ring-1 ring-bad/30">{error}</p>}
            <Button type="submit" size="xl" className="h-14 rounded-2xl font-display text-lg font-extrabold" disabled={pending}>
              <UserPlus /> {pending ? "Blir med…" : "Bli med"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {room.players.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border/80" />
            <span className="text-xs font-bold tracking-[0.14em] text-muted-foreground uppercase">Allerede lagt til?</span>
            <span className="h-px flex-1 bg-border/80" />
          </div>
          <div className="grid grid-cols-1 gap-2">
            {room.players.map((p) => (
              <Button
                key={p.id}
                variant="outline"
                size="xl"
                className="h-14 justify-start rounded-2xl bg-card/65 px-4 text-base font-semibold ring-1 ring-white/8"
                onClick={() => onJoin(p.id)}
              >
                <PlayerName room={room} id={p.id} />
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

interface LobbyWaitingProps {
  room: RoomView;
  voterId: string;
}

const LobbyWaiting = ({ room, voterId }: LobbyWaitingProps) => {
  const me = room.players.find((p) => p.id === voterId);
  const others = room.players.filter((p) => p.id !== voterId);
  return (
    <div className="flex flex-1 flex-col gap-5 pt-2">
      <div className="relative flex flex-col items-center gap-3 overflow-hidden rounded-3xl bg-card/85 px-6 py-7 text-center shadow-2xl ring-1 ring-primary/35 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="spotlight-pulse pointer-events-none absolute -top-12 left-1/2 -z-10 size-48 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
        />
        <span className="inline-flex items-center gap-1.5 rounded-full bg-good/16 px-3.5 py-1 text-xs font-bold tracking-[0.14em] text-good uppercase ring-1 ring-good/35">
          <Check className="size-3.5" strokeWidth={3} /> Du er med
        </span>
        <Person
          name={me?.name}
          photoUrl={me?.photoUrl}
          className="size-24 shadow-xl ring-4 ring-primary/50 [&_[data-slot=avatar-fallback]]:text-3xl"
        />
        <h1 className="max-w-full truncate font-display text-3xl font-extrabold tracking-tight">{nameOf(room, voterId)}</h1>
        <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Hourglass className="size-4 text-primary" /> Venter på at verten starter spillet
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <span className="flex items-center gap-2 text-sm font-bold text-foreground/90">
            <Users className="size-4 text-muted-foreground" /> I rommet
          </span>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-muted-foreground tabular-nums">
            {room.players.length}
          </span>
        </div>
        {others.length === 0 ? (
          <div className="rounded-2xl bg-card/55 px-4 py-6 text-center text-sm text-muted-foreground ring-1 ring-white/8">
            Flere spillere dukker opp her når de blir med.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {others.map((p) => (
              <div
                key={p.id}
                className="player-enter flex min-w-0 items-center gap-2.5 rounded-2xl bg-card/75 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm"
              >
                <Person name={p.name} photoUrl={p.photoUrl} className="size-9 shrink-0 [&_[data-slot=avatar-fallback]]:text-xs" />
                <span className="truncate text-sm font-semibold">{nameOf(room, p.id)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

interface StageTurnBannerProps {
  room: RoomView;
  voterId: string;
  showMystery: boolean;
}

const StageTurnBanner = ({ room, voterId, showMystery }: StageTurnBannerProps) => {
  const turn = room.turn!;
  const opponentId = turn.speakers.find((id) => id !== voterId);
  const opponent = room.players.find((p) => p.id === opponentId);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <div className="relative flex w-full flex-col items-center gap-4 overflow-hidden rounded-3xl bg-card/85 px-6 py-8 shadow-2xl ring-2 ring-primary/45 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="spotlight-pulse pointer-events-none absolute top-1/3 left-1/2 -z-10 size-60 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/22 blur-3xl"
        />
        <div className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_0_40px_rgba(250,204,72,0.4)]">
          <Mic className="size-8" />
        </div>
        <h1 className="font-display text-5xl font-extrabold tracking-tight text-primary">Din tur!</h1>
        <p className="text-base font-medium text-muted-foreground">
          {showMystery ? "Overbevis de andre om at du kjenner personen" : "Gå frem til scenen"}
        </p>
        {showMystery && (
          <Person
            name={turn.mystery.name}
            photoUrl={turn.mystery.photoUrl}
            className="mt-1 size-40 shadow-2xl ring-4 ring-primary/45 [&_[data-slot=avatar-fallback]]:text-5xl"
          />
        )}
        {opponentId && (
          <div className="mt-2 inline-flex max-w-full items-center gap-2.5 rounded-full bg-secondary/90 py-1.5 pr-4 pl-2 text-sm font-semibold ring-1 ring-white/10">
            <Person name={opponent?.name} photoUrl={opponent?.photoUrl} className="size-7 [&_[data-slot=avatar-fallback]]:text-xs" />
            <span className="truncate text-muted-foreground">
              Mot <strong className="text-foreground">{nameOf(room, opponentId)}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface VoteProps {
  room: RoomView;
  voterId: string;
}

const Vote = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const [savedChoice, setSavedChoice] = useState<string | null>(() => saved.get(`vote:${turn.id}`));
  const [selected, setSelected] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [showChoice, setShowChoice] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const onStage = turn.speakers.includes(voterId);
  const hasVoted = locked || !!savedChoice || room.voted.includes(voterId);
  const myPick = turn.votes[voterId] ?? savedChoice;
  const right = myPick === turn.ownerId;
  const counts = voteCounts(turn.votes);
  const received = counts[voterId] ?? 0;

  const confirmVote = async () => {
    if (!selected) return;
    setPending(true);
    setError(undefined);
    try {
      const res = await fetch(`/api/rooms/${room.code}/vote`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ voterId, choice: selected }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (res.status === 409) {
        setLocked(true);
        setSelected(null);
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Kunne ikke lagre stemmen.");
      saved.set(`vote:${turn.id}`, selected);
      setSavedChoice(selected);
      setLocked(true);
      setShowChoice(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  };

  const chosenIndex = savedChoice ? turn.speakers.indexOf(savedChoice) : -1;

  if (turn.status === "intro") {
    return (
      <div className="flex flex-1 animate-in flex-col gap-4 fade-in">
        <span className="mx-auto rounded-full bg-card/85 px-4 py-1 text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase ring-1 ring-white/10">
          {roundLabel(room)}
        </span>
        {onStage ? (
          <StageTurnBanner room={room} voterId={voterId} showMystery={false} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-xs font-bold tracking-[0.16em] text-primary uppercase">På scenen neste</span>
              <h1 className="font-display text-3xl font-extrabold tracking-tight">Gjør deg klar til å stemme</h1>
            </div>
            <div className="relative grid w-full grid-cols-2 gap-3">
              {turn.speakers.map((id, i) => {
                const player = room.players.find((p) => p.id === id);
                return (
                  <div
                    key={id}
                    className={cn(
                      "flex min-w-0 flex-col items-center gap-3 rounded-3xl px-4 py-7 text-center shadow-xl backdrop-blur-md",
                      speakerTint[i % speakerTint.length],
                    )}
                  >
                    <Person
                      name={player?.name}
                      photoUrl={player?.photoUrl}
                      className="size-20 shadow-lg ring-2 ring-white/15 [&_[data-slot=avatar-fallback]]:text-2xl"
                    />
                    <span className="max-w-full truncate font-display text-xl font-extrabold text-foreground">{nameOf(room, id)}</span>
                  </div>
                );
              })}
              <span className="pointer-events-none absolute top-1/2 left-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary font-display text-xs font-black text-primary-foreground shadow-lg ring-4 ring-background">
                VS
              </span>
            </div>
            <p className="text-sm text-muted-foreground">Følg med på storskjermen</p>
          </div>
        )}
      </div>
    );
  }

  if (turn.status === "voting" && onStage) {
    return (
      <div className="flex flex-1 animate-in flex-col gap-4 fade-in">
        <span className="mx-auto rounded-full bg-card/85 px-4 py-1 text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase ring-1 ring-white/10">
          {roundLabel(room)}
        </span>
        <StageTurnBanner room={room} voterId={voterId} showMystery />
      </div>
    );
  }

  if (turn.status === "voting") {
    return (
      <div className="flex flex-1 animate-in flex-col gap-4 fade-in">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="rounded-full bg-card/85 px-4 py-1 text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase ring-1 ring-white/10">
            {roundLabel(room)}
          </span>
          <div className="relative">
            <div
              aria-hidden="true"
              className="spotlight-pulse pointer-events-none absolute -inset-3 -z-10 rounded-full bg-primary/20 blur-2xl"
            />
            <Person
              name={turn.mystery.name}
              photoUrl={turn.mystery.photoUrl}
              className="size-40 shadow-2xl ring-4 ring-primary/40 [&_[data-slot=avatar-fallback]]:text-5xl"
            />
          </div>
          {!hasVoted && <p className="font-display text-xl font-extrabold tracking-tight">Hvem kjenner personen?</p>}
        </div>

        {hasVoted ? (
          <div className="my-auto flex flex-col gap-4">
            <div className="winner-pop flex flex-col items-center gap-3.5 rounded-3xl bg-card/90 px-6 py-7 text-center shadow-2xl ring-1 ring-good/35 backdrop-blur-md">
              <div className="flex size-14 items-center justify-center rounded-full bg-good/18 text-good ring-1 ring-good/40">
                <Lock className="size-6" />
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-2xl font-extrabold tracking-tight">Du har stemt</h2>
                <p className="text-sm text-muted-foreground">Valget er låst. Venter på fasit.</p>
              </div>
              {savedChoice && (
                <div className="flex w-full flex-col items-center gap-3 pt-1">
                  {showChoice && (
                    <div
                      className={cn(
                        "flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-lg font-extrabold",
                        speakerTint[chosenIndex >= 0 ? chosenIndex % speakerTint.length : 0],
                      )}
                    >
                      <PlayerName room={room} id={savedChoice} className="text-foreground" />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="xl"
                    className="h-12 w-full rounded-xl text-base font-semibold"
                    onClick={() => setShowChoice((v) => !v)}
                  >
                    {showChoice ? <EyeOff /> : <Eye />}
                    {showChoice ? "Skjul" : "Vis valget mitt"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-auto flex flex-col gap-3">
            {turn.speakers.map((id, i) => {
              const isSelected = selected === id;
              return (
                <Button
                  key={id}
                  type="button"
                  className={cn(
                    voteButtonSize,
                    "justify-between transition-all",
                    speakerSolid[i % speakerSolid.length],
                    selected && !isSelected && "opacity-45",
                    isSelected && "scale-[1.01] shadow-xl ring-4 ring-foreground",
                  )}
                  aria-pressed={isSelected}
                  disabled={pending}
                  onClick={() => [setSelected(id), setError(undefined)]}
                >
                  <PlayerName room={room} id={id} />
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      isSelected ? "bg-background/25" : "bg-background/12",
                    )}
                  >
                    {isSelected && <Check className="size-5" strokeWidth={3} />}
                  </span>
                </Button>
              );
            })}
            <Button
              type="button"
              className={cn(
                voteButtonSize,
                "font-display tracking-tight transition-all",
                selected
                  ? "bg-primary text-primary-foreground shadow-[0_12px_36px_rgba(250,204,72,0.3)] hover:bg-primary/90"
                  : "bg-secondary/85 text-muted-foreground ring-1 ring-white/10 disabled:opacity-75",
              )}
              disabled={!selected || pending}
              onClick={confirmVote}
            >
              {pending ? "Lagrer…" : "Stem"}
            </Button>
            {error && <p className="text-center text-sm font-medium text-bad">{error}</p>}
          </div>
        )}
      </div>
    );
  }

  const ownerPlayer = room.players.find((p) => p.id === turn.ownerId);
  return (
    <div className="flex flex-1 animate-in flex-col gap-4 fade-in">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="rounded-full bg-card/85 px-4 py-1 text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase ring-1 ring-white/10">
          {roundLabel(room)}
        </span>
        <Person
          name={turn.mystery.name}
          photoUrl={turn.mystery.photoUrl}
          className="size-36 shadow-2xl ring-4 ring-good/50 [&_[data-slot=avatar-fallback]]:text-4xl"
        />
        {turn.mystery.name && <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance">{turn.mystery.name}</h1>}
      </div>

      <Card
        className={cn(
          "winner-pop my-auto rounded-3xl shadow-2xl backdrop-blur-md",
          onStage
            ? "bg-card/90 ring-1 ring-white/12"
            : myPick
              ? right
                ? "bg-good/16 ring-2 ring-good"
                : "bg-bad/16 ring-2 ring-bad"
              : "bg-card/90 ring-1 ring-white/12",
        )}
      >
        <CardContent className="flex flex-col items-center gap-3.5 py-2 text-center">
          <span className="text-xs font-bold tracking-[0.16em] text-muted-foreground uppercase">Ekte venn</span>
          <div className="flex items-center gap-3">
            <Person
              name={ownerPlayer?.name}
              photoUrl={ownerPlayer?.photoUrl}
              className="size-12 ring-2 ring-good/60 [&_[data-slot=avatar-fallback]]:text-base"
            />
            <span className="font-display text-3xl font-extrabold">{nameOf(room, turn.ownerId!)}</span>
          </div>

          {onStage ? (
            <Badge className="h-10 rounded-full bg-primary/18 px-5 font-display text-lg font-extrabold text-primary ring-1 ring-primary/35">
              Du fikk {received} {received === 1 ? "stemme" : "stemmer"}
            </Badge>
          ) : myPick ? (
            <Badge
              className={cn("h-10 rounded-full px-5 font-display text-lg font-extrabold text-background", right ? "bg-good" : "bg-bad")}
            >
              {right ? <Check className="size-5" strokeWidth={3} /> : <X className="size-5" strokeWidth={3} />}
              {right ? "Riktig! +1" : "Feil"}
            </Badge>
          ) : (
            <Badge variant="secondary" className="h-9 rounded-full px-4 text-sm font-semibold">
              Ingen stemme
            </Badge>
          )}

          <div className="grid w-full grid-cols-2 gap-2 pt-2">
            {turn.speakers.map((id) => {
              const isOwner = id === turn.ownerId;
              const count = counts[id] ?? 0;
              return (
                <div
                  key={id}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-sm font-semibold",
                    isOwner ? "bg-good/18 text-foreground ring-1 ring-good/45" : "bg-secondary/75 text-muted-foreground",
                  )}
                >
                  <span className="truncate">{nameOf(room, id)}</span>
                  <span className="font-display text-base font-extrabold tabular-nums">{count}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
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
  if (!room) {
    return (
      <main className="relative grid min-h-dvh place-items-center text-muted-foreground">
        <StageBackdrop />
        {error ?? "…"}
      </main>
    );
  }

  const join = (id: string | null) => {
    saved.set(`voter:${code}`, id);
    setVoterId(id);
  };

  const refreshRoom = async () => {
    const res = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
    if (res.ok) setRoom((await res.json()) as RoomView);
  };

  const known = voterId && room.players.some((p) => p.id === voterId);
  const champion = room.ranking[0];
  const winner = room.players.find((p) => p.id === champion);
  const myPlace = known ? room.places[voterId] : undefined;
  const myPoints = known ? (room.points[voterId] ?? 0) : 0;

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <StageBackdrop />
      <header className="flex h-12 items-center justify-between gap-2">
        <span className="rounded-full bg-card/85 px-3.5 py-1 font-mono text-sm font-extrabold tracking-[0.22em] text-primary ring-1 ring-primary/30">
          {room.code}
        </span>
        {known && (
          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate text-sm font-bold">
              <PlayerName room={room} id={voterId} />
            </span>
            {room.phase !== "playing" && (
              <Button variant="ghost" size="lg" className="h-11 rounded-xl px-3 text-muted-foreground" onClick={() => join(null)}>
                Bytt
              </Button>
            )}
          </div>
        )}
      </header>

      {error && <p className="rounded-xl bg-bad/14 px-3 py-2 text-center text-sm font-medium text-bad">{error}</p>}

      {!known ? (
        <Join room={room} onJoin={join} onRefresh={refreshRoom} />
      ) : room.phase === "lobby" ? (
        <LobbyWaiting room={room} voterId={voterId} />
      ) : room.phase === "playing" && room.turn ? (
        <Vote key={room.turn.id} room={room} voterId={voterId} />
      ) : (
        <div className="flex flex-1 flex-col gap-4 pt-1">
          {room.phase === "finished" && champion && (
            <div className="winner-pop relative flex flex-col items-center gap-2.5 overflow-hidden rounded-3xl bg-card/85 px-5 py-6 text-center shadow-2xl ring-2 ring-primary/40 backdrop-blur-md">
              <div
                aria-hidden="true"
                className="spotlight-pulse pointer-events-none absolute -top-10 left-1/2 -z-10 size-48 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl"
              />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1 font-display text-xs font-extrabold tracking-widest text-primary-foreground uppercase">
                <Trophy className="size-3.5" /> {champion === voterId ? "Du vant!" : "Vinner"}
              </span>
              <Person
                name={winner?.name}
                photoUrl={winner?.photoUrl}
                className="size-20 shadow-xl ring-4 ring-primary [&_[data-slot=avatar-fallback]]:text-2xl"
              />
              <span className="max-w-full truncate font-display text-3xl font-extrabold text-primary">{nameOf(room, champion)}</span>
              <span className="text-sm font-bold text-muted-foreground tabular-nums">{room.points[champion] ?? 0} poeng</span>
            </div>
          )}

          {room.phase === "leaderboard" && (
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-xs font-bold tracking-[0.16em] text-primary uppercase">Etter runde {room.round}</span>
              <h1 className="font-display text-3xl font-extrabold tracking-tight">Stillingsoversikt</h1>
              {myPlace && (
                <p className="text-sm font-medium text-muted-foreground tabular-nums">
                  Du ligger på {myPlace}. plass · {myPoints} poeng
                </p>
              )}
            </div>
          )}

          <Board room={room} highlight={voterId} className="rounded-3xl text-base" />
        </div>
      )}
    </main>
  );
};

export default PlayPage;
