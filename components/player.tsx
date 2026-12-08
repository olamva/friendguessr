"use client";

import { Check, ChevronRight, Eye, EyeOff, Mic, Minus, Search, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { fullPhoto, nameMatches, profileUrlOf, SUGGESTION_PAGE } from "@/lib/facebook";
import { castVote, deviceId, post, saved } from "@/lib/client";
import { useT } from "@/lib/lang";
import type { Friend, RoomView } from "@/lib/types";
import { BallotDrop, HomeButton, Mystery, Person, PlayerName, Presenters, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";

interface JoinPickerProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
  heading?: boolean;
}

interface JoinHeadingProps {
  room: RoomView;
  ended: boolean;
}

const JoinHeading = ({ room, ended }: JoinHeadingProps) => {
  const t = useT();
  const joined = room.players.filter((p) => room.claimed.includes(p.id));
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 py-8 text-center">
      <div className="flex flex-col gap-3">
        <h1 className="text-5xl font-black tracking-tight">{t.whoAreYou}</h1>
        {ended && <p className="text-balance text-muted-foreground">{t.gameOver}</p>}
      </div>
      {ended && <HomeButton />}
      <div className="flex flex-col items-center gap-3">
        <div className="flex -space-x-3">
          {joined.length > 0
            ? joined
                .slice(0, 5)
                .map((p) => <Person key={p.id} name={p.name} photoUrl={p.photoUrl} className="size-14 ring-4 ring-background" />)
            : [0, 1, 2].map((i) => (
                <span key={i} className="size-14 rounded-full border-2 border-dashed border-muted-foreground/40 bg-background" />
              ))}
        </div>
        <span className="text-sm text-muted-foreground">{joined.length > 0 ? t.playersJoined(joined.length) : t.nobodyJoined}</span>
      </div>
    </div>
  );
};

interface ProfileLinkFormProps {
  pending: boolean;
  onSubmit: (profileUrl: string) => void;
}

const ProfileLinkForm = ({ pending, onSubmit }: ProfileLinkFormProps) => {
  const t = useT();
  const [profileUrl, setProfileUrl] = useState("");
  return (
    <Card size="sm">
      <CardContent>
        <form className="flex flex-col gap-3" onSubmit={(e) => [e.preventDefault(), onSubmit(profileUrl)]}>
          <label htmlFor="join-url" className="text-sm text-muted-foreground">
            {t.notFound}
          </label>
          <div className="flex gap-2">
            <Input
              id="join-url"
              className="h-12 text-base"
              placeholder={t.profilePlaceholder}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
            />
            <Button type="submit" size="xl" className="h-12" disabled={pending || !profileUrl.trim()}>
              {t.join}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};

export const JoinPicker = ({ room, onJoin, heading = false }: JoinPickerProps) => {
  const t = useT();
  const open = room.phase !== "finished";
  const free = room.players.filter((p) => !room.claimed.includes(p.id));
  const [search, setSearch] = useState("");
  const [pages, setPages] = useState(1);
  const [found, setFound] = useState<{ query: string; people: Friend[] }>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let live = true;
    const offset = (pages - 1) * SUGGESTION_PAGE;
    fetch(`/api/rooms/${room.code}/people?q=${encodeURIComponent(search)}&offset=${offset}`)
      .then((r) => r.json())
      .then(
        (people: Friend[]) =>
          live && setFound((prev) => ({ query: search, people: offset ? [...(prev?.people ?? []), ...people] : people })),
        () => {},
      );
    return () => void (live = false);
  }, [room.code, search, pages]);

  const query = search.trim();
  const matches = found?.query === search ? found.people : [];
  const people = [
    ...free.filter((p) => nameMatches(p.name, query)),
    ...matches.filter((f) => !room.players.some((p) => p.id === f.id)).map((f) => ({ ...f, profileUrl: profileUrlOf(f.id) })),
  ];
  const notFound = query.length > 1 && found?.query === search && !people.length;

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
    <div className={cn("flex flex-col gap-6", heading && "flex-1")}>
      {heading && <JoinHeading room={room} ended={!open && !free.length} />}
      <div className={cn("flex flex-col gap-4", heading && "flex-col-reverse")}>
        {(open || people.length > 0) && (
          <div
            className={cn(
              "flex flex-col overflow-hidden rounded-xl border border-input bg-card transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50",
              heading && "flex-col-reverse",
            )}
          >
            {open && (
              <InputGroup className="h-14 shrink-0 rounded-none border-0 has-[[data-slot=input-group-control]:focus-visible]:ring-0 dark:bg-transparent">
                <InputGroupAddon className="pl-4">
                  <Search className="size-5" />
                </InputGroupAddon>
                <InputGroupInput
                  className="text-base"
                  placeholder={t.searchName}
                  aria-label={t.searchName}
                  autoComplete="name"
                  autoFocus={heading}
                  disabled={pending}
                  value={search}
                  onChange={(e) => [setSearch(e.target.value), setPages(1), setError(undefined)]}
                  onKeyDown={(e) => e.key === "Enter" && people[0] && join(people[0].name, people[0].profileUrl)}
                />
              </InputGroup>
            )}
            {people.length > 0 && (
              <div
                className={cn("max-h-[45dvh] divide-y overflow-y-auto", open && (heading ? "border-b" : "border-t"))}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const more = found?.query === search && found.people.length === pages * SUGGESTION_PAGE;
                  if (more && el.scrollHeight - el.scrollTop - el.clientHeight < 200) setPages(pages + 1);
                }}
              >
                {people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-base transition-colors hover:bg-muted/60 active:bg-muted disabled:pointer-events-none disabled:opacity-50"
                    disabled={pending}
                    onClick={() => join(p.name, p.profileUrl)}
                  >
                    <span className="flex min-w-0 items-center gap-3 font-medium">
                      <Person name={p.name} photoUrl={p.photoUrl} className="size-8" />
                      <span className="truncate">{p.name}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {notFound && <ProfileLinkForm pending={pending} onSubmit={(url) => join(query, url)} />}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
};

interface PlayerViewProps {
  room: RoomView;
  voterId: string;
}

export const OnStage = ({ room, voterId }: PlayerViewProps) => {
  const t = useT();
  const rival = room.turn!.speakers.find((id) => id !== voterId)!;
  return (
    <div className="flex flex-1 animate-in flex-col items-center justify-center gap-8 text-center duration-500 fade-in slide-in-from-bottom-4">
      <Mic className="size-12" />
      <h1 className="text-5xl font-semibold tracking-tight">{t.yourTurnShout}</h1>
      <Badge variant="secondary" className="h-9 px-3 text-sm">
        {t.against} <PlayerName room={room} id={rival} />
      </Badge>
    </div>
  );
};

interface WaitingProps {
  visual: ReactNode;
  title: string;
  children?: ReactNode;
}

export const Waiting = ({ visual, title, children }: WaitingProps) => (
  <div className="flex flex-1 animate-in flex-col items-center justify-center gap-10 text-center fade-in">
    {visual}
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    {children}
  </div>
);

const Vote = ({ room, voterId }: PlayerViewProps) => {
  const t = useT();
  const turn = room.turn!;
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [selected, setSelected] = useState<string>();
  const [locked, setLocked] = useState(false);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    const result = await castVote(room.code, turn.id, voterId, selected!, t);
    if (result.ok) [result.choice && setChoice(result.choice), setLocked(true)];
    else setError(result.error);
    setPending(false);
  };

  if (locked || choice || room.voted.includes(voterId))
    return (
      <Waiting visual={<BallotDrop />} title={t.voteDelivered}>
        {choice && (
          <div className="flex w-full flex-col items-center">
            <div className="w-full pb-3 [clip-path:inset(0)]" aria-hidden={!shown}>
              <div
                className={cn(
                  "flex h-12 items-center justify-center text-lg font-medium transition-transform duration-300 ease-out motion-reduce:transition-none",
                  !shown && "translate-y-15",
                )}
              >
                <PlayerName room={room} id={choice} />
              </div>
            </div>
            <Button variant="outline" size="lg" className="h-11 px-4" onClick={() => setShown((v) => !v)}>
              <span className="grid *:col-start-1 *:row-start-1 *:inline-flex *:items-center *:justify-center *:gap-1.5">
                <span className={cn(shown && "invisible")}>
                  <Eye /> {t.showMyChoice}
                </span>
                <span className={cn(!shown && "invisible")}>
                  <EyeOff /> {t.hideMyChoice}
                </span>
              </span>
            </Button>
          </div>
        )}
      </Waiting>
    );

  return (
    <div className="flex flex-1 animate-in flex-col gap-6 fade-in">
      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        <Mystery
          name={turn.mystery.name}
          photoUrl={fullPhoto(turn.mystery.photoUrl)}
          className="photo-reveal size-40 [&_[data-slot=avatar-fallback]]:text-5xl"
        />
        <h1 className="text-xl font-semibold tracking-tight">{t.whoKnows}</h1>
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
          {t.vote}
        </Button>
        <p role="alert" className="min-h-5 text-center text-sm text-destructive">
          {error}
        </p>
      </div>
    </div>
  );
};

const Reveal = ({ room, voterId }: PlayerViewProps) => {
  const t = useT();
  const turn = room.turn!;
  const pick = turn.votes[voterId];
  const received = voteCounts(turn.votes)[voterId] ?? 0;
  const extra = turn.extra === voterId;
  const right = turn.speakers.includes(voterId) || !pick ? undefined : pick === turn.ownerId;
  const [Icon, title, points] = turn.speakers.includes(voterId)
    ? [Mic, t.votes(received), extra ? 0 : received]
    : right
      ? [Check, t.correct, 1]
      : [pick ? X : Minus, pick ? t.wrong : t.noVote, 0];

  useEffect(() => {
    if (right === undefined) return;
    const color = right ? "bg-green-600" : "bg-red-600";
    document.body.classList.add(color);
    return () => document.body.classList.remove(color);
  }, [right]);

  return (
    <div className={cn("flex flex-1 flex-col items-center justify-center text-center", right !== undefined && "text-white")}>
      <div className="flex animate-in flex-col items-center gap-5 duration-500 fade-in zoom-in-75">
        <span className="grid size-28 place-items-center rounded-full bg-white/20">
          <Icon className="size-16" strokeWidth={3} />
        </span>
        <h1 className="text-5xl font-black tracking-tight">{title}</h1>
        <span
          className={cn("rounded-full bg-black/20 px-4 py-1.5 text-xl font-bold tabular-nums", !points && !extra && "invisible")}
          aria-hidden={!points && !extra}
        >
          {extra ? t.extraTurn : `+${t.points(points)}`}
        </span>
      </div>
    </div>
  );
};

export const PlayerTurn = ({ room, voterId }: PlayerViewProps) => {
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
