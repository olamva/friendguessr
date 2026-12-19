"use client";

import { ChevronDown, Pencil, Shuffle, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { fullPhoto } from "@/lib/facebook";
import { useT } from "@/lib/lang";
import { nameOf, voterIds } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { MissingVoters, Mystery, PlayerName, Presenters, voteCounts } from "@/components/game";
import { PlayerTurn } from "@/components/player";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type Act = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

interface DockProps {
  children: ReactNode;
  className?: string;
}

export const Dock = ({ children, className }: DockProps) => (
  <div
    className={cn(
      "fixed inset-x-0 bottom-0 border-t bg-background/90 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur",
      className,
    )}
  >
    <div className="mx-auto flex max-w-md gap-3 *:flex-1">{children}</div>
  </div>
);

export interface ViewProps {
  room: RoomView;
  act: Act;
  busy: boolean;
}

interface RoomProps {
  room: RoomView;
}

const Tallies = ({ room }: RoomProps) => {
  const t = useT();
  const turn = room.turn!;
  const counts = voteCounts(turn.votes);
  return (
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
  );
};

interface ManualVotesProps {
  room: RoomView;
  act: Act;
  playerId: string | null;
}

const ManualVotes = ({ room, act, playerId }: ManualVotesProps) => {
  const t = useT();
  const turn = room.turn!;
  const voters = voterIds(room);
  const [manual, setManual] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string>();
  const [flight, setFlight] = useState<Record<string, string>>({});
  const setVote = (voterId: string, pick: string | null) => {
    setFlight((f) => ({ ...f, [voterId]: pick ?? "" }));
    act("setVote", { voterId, choice: pick }).then((ok) => [
      ok && setManual((m) => ({ ...m, [voterId]: pick ?? "" })),
      setFlight((f) => Object.fromEntries(Object.entries(f).filter(([id]) => id !== voterId))),
    ]);
  };
  const picks = { ...manual, ...flight };
  const voted = voters.filter((id) => (id in flight ? !!flight[id] : room.voted.includes(id)));
  const others = voters.filter((id) => id !== playerId);
  const groups = [
    [t.waitingFor, others.filter((id) => !voted.includes(id))],
    [t.votedByYou, others.filter((id) => voted.includes(id) && id in picks)],
  ] as const;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">{t.votesHeading}</span>
        <span className="text-2xl font-bold tabular-nums">
          {voted.length} / {voters.length}
        </span>
      </div>
      <Progress value={voters.length ? (voted.length / voters.length) * 100 : 0} />
      <MissingVoters room={room} className="min-h-10 gap-x-3 pt-1 text-lg" />
      <Collapsible>
        <CollapsibleTrigger render={<Button variant="outline" size="lg" className="h-11 w-full justify-between px-4 text-base" />}>
          <span className="flex items-center gap-2">
            <Pencil /> {t.manualVotes}
          </span>
          <ChevronDown className="transition-transform duration-200 in-data-[panel-open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col">
          {groups.flatMap(([title, ids]) => [
            ids.length > 0 && (
              <h3 key={title} className="pt-2 text-sm text-muted-foreground">
                {title}
              </h3>
            ),
            ...ids.map((id) => (
              <div key={id} className="flex min-h-12 items-center gap-3">
                <PlayerName room={room} id={id} className="min-w-0 flex-1 text-base font-medium" />
                {picks[id] && <span className="truncate text-muted-foreground">{nameOf(room, picks[id])}</span>}
                <Popover open={editing === id} onOpenChange={(open) => setEditing(open ? id : undefined)}>
                  <PopoverTrigger render={<Button variant="ghost" size="icon-xl" aria-label={t.voteFor(nameOf(room, id))} />}>
                    <Pencil />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto">
                    <ToggleGroup
                      variant="outline"
                      spacing={0}
                      value={picks[id] ? [picks[id]] : []}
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
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
};

interface TurnDockProps extends ViewProps {
  clear: boolean;
}

const TurnDock = ({ room, act, busy, clear }: TurnDockProps) => {
  const t = useT();
  const status = room.turn!.status;
  return (
    <Dock className={cn(clear && "border-transparent bg-transparent")}>
      {status === "intro" && (
        <Button size="xl" onClick={() => act("showPhoto")} disabled={busy}>
          {t.showPhoto}
        </Button>
      )}
      {status === "voting" && (
        <Button size="xl" onClick={() => act("reveal")} disabled={busy}>
          {t.showAnswer}
        </Button>
      )}
      {status === "revealed" && (
        <Button size="xl" onClick={() => act("next")} disabled={busy}>
          {t.next}
        </Button>
      )}
    </Dock>
  );
};

interface MysteryCardProps extends ViewProps {
  preview?: string;
  onReroll: () => void;
}

const MysteryCard = ({ room, act, busy, preview, onReroll }: MysteryCardProps) => {
  const t = useT();
  const turn = room.turn!;
  const intro = turn.status === "intro";
  return (
    <div className={cn("flex flex-col items-center gap-3", intro && !preview && "hidden")}>
      <Mystery
        name={turn.mystery.name}
        photoUrl={fullPhoto(turn.mystery.photoUrl ?? preview)}
        className="size-36 [&_[data-slot=avatar-fallback]]:text-4xl"
      />
      {intro ? (
        <Button variant="outline" size="lg" className="h-11" onClick={() => act("reroll").then((ok) => ok && onReroll())} disabled={busy}>
          <Shuffle /> {t.changePerson}
        </Button>
      ) : (
        <h2 className="min-h-8 text-center text-2xl font-extrabold tracking-tight">{turn.mystery.name}</h2>
      )}
    </div>
  );
};

interface TurnControlsProps extends ViewProps {
  playerId: string | null;
  adminKey: string;
}

export const TurnControls = ({ room, act, busy, playerId, adminKey }: TurnControlsProps) => {
  const turn = room.turn!;
  const [preview, setPreview] = useState<string>();
  const [rolls, setRolls] = useState(0);
  const intro = turn.status === "intro";

  useEffect(() => {
    if (!intro) return;
    fetch(`/api/rooms/${room.code}/admin`, { headers: { "x-admin-key": adminKey } })
      .then((r) => r.json())
      .then(
        (body: { photoUrl?: string }) => setPreview(body.photoUrl),
        () => {},
      );
  }, [room.code, adminKey, intro, rolls]);

  return (
    <>
      {playerId ? <PlayerTurn room={room} voterId={playerId} /> : intro && <Presenters room={room} className="pt-4 text-3xl" />}
      {(intro || !playerId) && <MysteryCard room={room} act={act} busy={busy} preview={preview} onReroll={() => setRolls((n) => n + 1)} />}
      {!playerId && <Tallies room={room} />}
      {turn.status === "voting" && <ManualVotes room={room} act={act} playerId={playerId} />}
      <TurnDock room={room} act={act} busy={busy} clear={!!playerId && turn.status === "revealed"} />
    </>
  );
};
