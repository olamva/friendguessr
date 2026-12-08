"use client";

import { Check, Eye, EyeOff, Mic, Pencil, Shuffle, Users } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { fullPhoto } from "@/lib/facebook";
import { useT } from "@/lib/lang";
import { castVote, nameOf, saved, voterIds } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Mystery, PlayerName, Presenters, voteCounts } from "@/components/game";
import { OnStage, OutcomeBadge } from "@/components/player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export type Act = (action: string, extra?: Record<string, unknown>) => Promise<boolean>;

interface DockProps {
  children: ReactNode;
}

export const Dock = ({ children }: DockProps) => (
  <div className="fixed inset-x-0 bottom-0 border-t bg-background/90 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
    <div className="mx-auto flex max-w-md gap-3 *:flex-1">{children}</div>
  </div>
);

export interface ViewProps {
  room: RoomView;
  act: Act;
  busy: boolean;
}

interface BallotProps {
  room: RoomView;
  playerId: string;
  onVoted: (choice?: string) => void;
}

const Ballot = ({ room, playerId, onVoted }: BallotProps) => {
  const t = useT();
  const turn = room.turn!;
  const [selected, setSelected] = useState<string>();
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState<string>();
  const confirmVote = async () => {
    setVoting(true);
    const result = await castVote(room.code, turn.id, playerId, selected!, t);
    if (result.ok) onVoted(result.choice);
    else setVoteError(result.error);
    setVoting(false);
  };
  return (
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
  );
};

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

interface VoteReceiptProps {
  room: RoomView;
  choice: string | null;
}

const VoteReceipt = ({ room, choice }: VoteReceiptProps) => {
  const t = useT();
  const [shown, setShown] = useState(false);
  return (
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
  const setVote = (voterId: string, pick: string | null) =>
    act("setVote", { voterId, choice: pick }).then((ok) => ok && setManual((m) => ({ ...m, [voterId]: pick ?? "" })));
  const others = voters.filter((id) => id !== playerId);
  const groups = [
    [t.waitingFor, others.filter((id) => !room.voted.includes(id))],
    [t.votedByYou, others.filter((id) => room.voted.includes(id) && id in manual)],
  ] as const;
  return (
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
  );
};

interface TurnDockProps extends ViewProps {
  ballotOpen: boolean;
}

const TurnDock = ({ room, act, busy, ballotOpen }: TurnDockProps) => {
  const t = useT();
  const status = room.turn!.status;
  return (
    <Dock>
      {status === "intro" && (
        <Button size="xl" onClick={() => act("showPhoto")} disabled={busy}>
          {t.showPhoto}
        </Button>
      )}
      {status === "voting" && (
        <Button size="xl" variant={ballotOpen ? "secondary" : "default"} onClick={() => act("reveal")} disabled={busy}>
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
  onStage: boolean;
  preview?: string;
}

const MysteryCard = ({ room, act, busy, onStage, preview }: MysteryCardProps) => {
  const t = useT();
  const turn = room.turn!;
  const intro = turn.status === "intro";
  return (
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
  );
};

interface TurnControlsProps extends ViewProps {
  playerId: string | null;
  adminKey: string;
}

export const TurnControls = ({ room, act, busy, playerId, adminKey }: TurnControlsProps) => {
  const turn = room.turn!;
  const onStage = !!playerId && turn.speakers.includes(playerId);
  const canVote = !!playerId && !onStage && turn.status === "voting";
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [locked, setLocked] = useState(false);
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

  return (
    <>
      {intro && (onStage ? <OnStage room={room} voterId={playerId!} /> : <Presenters room={room} className="pt-4 text-3xl" />)}
      <MysteryCard room={room} act={act} busy={busy} onStage={onStage} preview={preview} />
      {canVote && !hasVoted ? (
        <Ballot room={room} playerId={playerId} onVoted={(picked) => [picked && setChoice(picked), setLocked(true)]} />
      ) : (
        <Tallies room={room} />
      )}
      {canVote && hasVoted && <VoteReceipt room={room} choice={choice} />}
      {turn.status === "revealed" && playerId && (
        <div className="flex justify-center">
          <OutcomeBadge room={room} voterId={playerId} />
        </div>
      )}
      {turn.status === "voting" && <ManualVotes room={room} act={act} playerId={playerId} />}
      <TurnDock room={room} act={act} busy={busy} ballotOpen={canVote && !hasVoted} />
    </>
  );
};
