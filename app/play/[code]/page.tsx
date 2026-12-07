"use client";

import { use, useEffect, useState } from "react";
import { boardRows, nameOf, playerRows, post, saved, useRoom } from "@/lib/client";
import type { RoomView } from "@/lib/types";
import { Avatar, Button, Leaderboard } from "../../components";

interface JoinProps {
  room: RoomView;
  onJoin: (voterId: string) => void;
}

const Join = ({ room, onJoin }: JoinProps) => {
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string>();
  const join = async () => {
    try {
      onJoin((await post<{ viewerId: string }>(`/api/rooms/${room.code}/join`, { nickname })).viewerId);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      <section className="card">
        <h2>Watching? Pick a nickname</h2>
        <form className="row" onSubmit={(e) => [e.preventDefault(), join()]}>
          <input className="grow" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nickname" maxLength={24} />
          <button className="primary" disabled={!nickname.trim()}>Join</button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>
      {room.players.length > 0 && (
        <section className="card">
          <h2>Playing? Pick your name</h2>
          <div className="row">
            {room.players.map((p) => (
              <Button key={p.id} kind="ghost" onClick={() => onJoin(p.id)}>{p.name}</Button>
            ))}
          </div>
        </section>
      )}
    </>
  );
};

interface VoteProps {
  room: RoomView;
  voterId: string;
}

const Vote = ({ room, voterId }: VoteProps) => {
  const turn = room.turn!;
  const [choice, setChoice] = useState(() => saved.get(`vote:${turn.id}`));
  const [error, setError] = useState<string>();
  const onStage = turn.speakers.includes(voterId);
  const myPick = turn.votes[voterId] ?? choice;

  const vote = async (id: string) => {
    try {
      await post(`/api/rooms/${room.code}/vote`, { voterId, choice: id });
      saved.set(`vote:${turn.id}`, id);
      [setChoice(id), setError(undefined)];
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <section className="mystery card">
        <p className="muted">{turn.tiebreak ? "Tiebreaker" : `Round ${turn.round} · Turn ${room.turnNumber} of ${room.turnsInRound}`}</p>
        <Avatar name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} size={140} />
        <h2>{turn.mystery.name}</h2>
      </section>
      {onStage ? (
        <section className="card center">
          <h2>You are on stage!</h2>
          <p className="muted">Convince everyone that you know this person.</p>
        </section>
      ) : turn.status === "stage" ? (
        <p className="muted center">Listen to {turn.speakers.map((id) => nameOf(room, id)).join(" and ")}. The vote opens soon.</p>
      ) : turn.status === "voting" ? (
        <section className="vote-buttons">
          <h2 className="center">Who really knows them?</h2>
          {turn.speakers.map((id, i) => (
            <button key={id} className={`primary ${myPick === id ? "chosen" : ""}`} style={{ background: `var(--${"abc"[i]})` }} onClick={() => vote(id)}>
              {nameOf(room, id)}
            </button>
          ))}
          {error && <p className="error">{error}</p>}
        </section>
      ) : null}
      {turn.status === "revealed" && (
        <section className="card center">
          <h2>{nameOf(room, turn.ownerId!)} knows them!</h2>
          {!onStage && myPick && (
            <p className={myPick === turn.ownerId ? "correct" : "wrong"}>{myPick === turn.ownerId ? "You guessed right. +1 point" : "You guessed wrong."}</p>
          )}
          {onStage && <p>You got {Object.values(turn.votes).filter((id) => id === voterId).length} votes.</p>}
        </section>
      )}
    </>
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
  if (!room) return <main>{error ?? "Loading…"}</main>;

  const join = (id: string | null) => {
    saved.set(`voter:${code}`, id);
    setVoterId(id);
  };
  const known = voterId && (room.players.some((p) => p.id === voterId) || voterId in room.viewers);
  const boards = (
    <>
      <Leaderboard title="Players" rows={playerRows(room)} highlight={voterId ?? undefined} />
      <Leaderboard title="Viewers" rows={boardRows(room, Object.keys(room.viewers))} highlight={voterId ?? undefined} />
    </>
  );

  return (
    <main>
      <header className="row">
        <h1 className="grow">Room {room.code}</h1>
        {known && (
          <span className="small row">
            <span>{nameOf(room, voterId)}</span>
            {room.phase !== "playing" && <Button kind="ghost" onClick={() => join(null)}>Change</Button>}
          </span>
        )}
      </header>
      {error && <p className="error">{error}</p>}
      {!known ? (
        <Join room={room} onJoin={join} />
      ) : room.phase === "lobby" ? (
        <p className="muted center">You are in. Wait for the host to start the game.</p>
      ) : room.phase === "playing" && room.turn ? (
        <Vote key={room.turn.id} room={room} voterId={voterId} />
      ) : room.phase === "leaderboard" ? (
        <>
          <h2 className="center">Leaderboard after round {room.round}</h2>
          {boards}
        </>
      ) : (
        <>
          <section className="mystery card">
            <p className="muted">Champion</p>
            <div className="champion">{nameOf(room, room.ranking[0] ?? "")}</div>
          </section>
          {boards}
        </>
      )}
    </main>
  );
};

export default PlayPage;
