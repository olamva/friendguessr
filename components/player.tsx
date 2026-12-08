"use client";

import { Check, ChevronRight, Mic, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { profileUrlOf, SUGGESTION_PAGE } from "@/lib/facebook";
import { deviceId, post } from "@/lib/client";
import { useT } from "@/lib/lang";
import type { Friend, RoomView } from "@/lib/types";
import { Or, Person, PlayerName, voteCounts } from "@/components/game";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";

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

interface FreePlayersProps {
  room: RoomView;
  free: RoomView["players"];
  open: boolean;
  heading: boolean;
  pending: boolean;
  join: (name: string, url: string) => void;
}

const FreePlayers = ({ room, free, open, heading, pending, join }: FreePlayersProps) => {
  const t = useT();
  return (
    <section className={cn("flex flex-col gap-4", heading && "flex-col-reverse")}>
      {open && <Or>{heading ? t.orSearch : t.orPickName}</Or>}
      <div className={cn("divide-y divide-border overflow-y-auto rounded-xl border bg-card/50", !heading && "max-h-60")}>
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
  );
};

export const JoinPicker = ({ room, onJoin, heading = false }: JoinPickerProps) => {
  const t = useT();
  const open = room.phase !== "finished";
  const free = room.players.filter((p) => !room.claimed.includes(p.id));
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(SUGGESTION_PAGE);
  const [found, setFound] = useState<{ query: string; people: Friend[] }>();
  const [listOpen, setListOpen] = useState(false);
  const [profileUrl, setProfileUrl] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/rooms/${room.code}/people?q=${encodeURIComponent(search)}&limit=${limit}`)
      .then((r) => r.json())
      .then(
        (people: Friend[]) => live && setFound({ query: search, people }),
        () => {},
      );
    return () => void (live = false);
  }, [room.code, search, limit]);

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
    <div className={cn("flex flex-col gap-6", heading && "flex-1")}>
      {heading && <JoinHeading room={room} ended={!open && !free.length} />}
      {(open || error) && (
        <div className={cn("flex flex-col gap-4", heading && "order-last flex-col-reverse")}>
          {open && (
            <Combobox
              items={matches}
              filter={null}
              itemToStringLabel={(f: Friend) => f.name}
              value={null}
              onValueChange={(f: Friend | null) => f && join(f.name, profileUrlOf(f.id))}
              inputValue={search}
              onInputValueChange={(value, { reason }) =>
                reason !== "input-clear" && [setSearch(value), setLimit(SUGGESTION_PAGE), setError(undefined)]
              }
              open={listOpen && matches.length > 0}
              onOpenChange={setListOpen}
              autoHighlight
            >
              <ComboboxInput
                className="h-14 w-full rounded-xl px-1 dark:bg-card [&_input]:text-base"
                placeholder={t.searchName}
                autoComplete="name"
                autoFocus={heading}
                disabled={pending}
                showTrigger={false}
              >
                <InputGroupAddon align="inline-start" className="pl-3">
                  <Search className="size-5" />
                </InputGroupAddon>
              </ComboboxInput>
              <ComboboxContent side={heading ? "top" : "bottom"}>
                <ComboboxList onEndReached={() => matches.length >= limit && setLimit(limit + SUGGESTION_PAGE)}>
                  {(f: Friend) => (
                    <ComboboxItem key={f.id} value={f} className="min-h-12 text-base">
                      <Person name={f.name} photoUrl={f.photoUrl} className="size-8" />
                      {f.name}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          )}
          {notFound && (
            <Card size="sm">
              <CardContent>
                <form className="flex flex-col gap-3" onSubmit={(e) => [e.preventDefault(), join(search.trim(), profileUrl)]}>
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
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      {free.length > 0 && <FreePlayers room={room} free={free} open={open} heading={heading} pending={pending} join={join} />}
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

export const OutcomeBadge = ({ room, voterId }: PlayerViewProps) => {
  const t = useT();
  const turn = room.turn!;
  const onStage = turn.speakers.includes(voterId);
  const pick = turn.votes[voterId];
  const counts = voteCounts(turn.votes);
  const received = counts[voterId] ?? 0;
  if (onStage)
    return (
      <Badge variant="secondary" className="h-8 px-3 text-base">
        {t.youGotVotes(received)}
      </Badge>
    );
  if (pick)
    return (
      <Badge
        variant={pick === turn.ownerId ? "default" : "destructive"}
        className={cn("h-8 gap-1.5 px-3 text-base", pick === turn.ownerId && "bg-good text-black")}
      >
        {pick === turn.ownerId ? <Check /> : <X />}
        {pick === turn.ownerId ? t.correctPlusOne : t.wrong}
      </Badge>
    );
  return (
    <Badge variant="outline" className="h-8 px-3 text-base">
      {t.noVote}
    </Badge>
  );
};
