"use client";

import { use, useEffect, useState } from "react";
import { boardRows, nameOf, playerRows, post, saved, useRoom, voterIds } from "@/lib/client";
import type { Friend, RoomView } from "@/lib/types";
import { Avatar, Button, Leaderboard, Qr, Stage } from "../../components";
import { Button as UIButton } from "@/components/ui/button";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<void>;

const profileUrlOf = (id: string) => `https://www.facebook.com/${id.startsWith("id=") ? `profile.php?${id}` : id}`;

interface LobbyProps {
  room: RoomView;
  adminKey: string;
  origin: string;
  act: Act;
}

const Lobby = ({ room, adminKey, origin, act }: LobbyProps) => {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [name, setName] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const loadFriends = async () =>
    setFriends(await (await fetch(`/api/rooms/${room.code}/import`, { headers: { "x-admin-key": adminKey } })).json());
  useEffect(() => void loadFriends(), []);

  const candidates = friends.filter((f) => !room.players.some((p) => p.id === f.id));

  const add = async (playerName = name, url = profileUrl) => {
    await act("addPlayer", { name: playerName, profileUrl: url });
    [setName(""), setProfileUrl("")];
  };

  return (
    <>
      <section className="card">
        <h2>1. Import friend lists</h2>
        <ol>
          <li>Copy <code>.env.example</code> to <code>.env.local</code>. Set <code>APP_URL={origin}</code> and set <code>ROOM_ADMIN_KEY</code> to the admin key above.</li>
          <li>Run <code>pnpm scrape login</code> and log in to Facebook in the browser that opens. Close the browser when you are done.</li>
          <li>Run <code>pnpm scrape me --room {room.code}</code> to load your friends into the autocomplete. Then click <em>Reload friends</em>.</li>
          <li>Add the players below. Then run <code>pnpm scrape players --room {room.code}</code>.</li>
        </ol>
      </section>
      <section className="card">
        <h2>2. Add players</h2>
        <p className="muted">{friends.length} of your friends are in the autocomplete. For a player who is not your friend, paste their profile URL.</p>
        <form className="row" onSubmit={(e) => [e.preventDefault(), add()]}>
          <Combobox
            items={candidates}
            itemToStringLabel={(f: Friend) => f.name}
            value={null}
            onValueChange={(f: Friend | null) => f && add(f.name, profileUrlOf(f.id))}
            inputValue={name}
            onInputValueChange={setName}
            limit={8}
            autoHighlight
          >
            <ComboboxInput className="grow h-9" placeholder="Name" showTrigger={false} />
            <ComboboxContent>
              <ComboboxEmpty>No friend has that name.</ComboboxEmpty>
              <ComboboxList>
                {(f: Friend) => (
                  <ComboboxItem key={f.id} value={f}>
                    <Avatar name={f.name} photoUrl={f.photoUrl} size={28} />
                    {f.name}
                    <span className="text-muted-foreground">{f.id}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <Input className="grow h-9" value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder="https://www.facebook.com/…" />
          <UIButton type="submit" size="lg" disabled={!name || !profileUrl}>Add</UIButton>
          <UIButton type="button" size="lg" variant="outline" onClick={loadFriends}>Reload friends</UIButton>
        </form>
        <ul className="list">
          {room.players.map((p) => (
            <li key={p.id}>
              <span className="grow">{p.name} <span className="muted">· {p.id}</span></span>
              <span className={`badge ${p.importStatus}`}>{p.importStatus}</span>
              <span className="small"><Button kind="ghost" onClick={() => act("removePlayer", { id: p.id })}>Remove</Button></span>
            </li>
          ))}
        </ul>
      </section>
      <div className="row">
        <Button onClick={() => act("startRound")} disabled={room.players.length < 2}>Start round 1</Button>
      </div>
    </>
  );
};

interface TurnControlsProps {
  room: RoomView;
  act: Act;
}

const TurnControls = ({ room, act }: TurnControlsProps) => {
  const turn = room.turn!;
  const voters = voterIds(room);
  return (
    <section className="card">
      {turn.status === "stage" && <Button onClick={() => act("openVote")}>Open the vote</Button>}
      {turn.status === "voting" && (
        <>
          <div className="row">
            <h2 className="grow">{room.voted.length} of {voters.length} votes in</h2>
            <Button onClick={() => act("reveal")}>Close the vote and reveal</Button>
          </div>
          <details>
            <summary>Enter votes by hand</summary>
            <ul className="list">
              {voters.map((id) => (
                <li key={id} className="small">
                  <span className="grow">{room.voted.includes(id) ? "✓ " : ""}{nameOf(room, id)}</span>
                  {turn.speakers.map((choice) => (
                    <Button key={choice} kind="ghost" onClick={() => act("setVote", { voterId: id, choice })}>{nameOf(room, choice)}</Button>
                  ))}
                  <Button kind="ghost" onClick={() => act("setVote", { voterId: id, choice: null })}>Clear</Button>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {turn.status === "revealed" && (
        <>
          <div className="row">
            <h2 className="grow">{nameOf(room, turn.ownerId!)} knows {turn.mystery.name}</h2>
            <Button onClick={() => act("next")}>Next</Button>
          </div>
          <ul className="list">
            {Object.entries(turn.votes).map(([voter, choice]) => (
              <li key={voter}>
                <span className="grow">{nameOf(room, voter)} picked {nameOf(room, choice)}</span>
                <span className={choice === turn.ownerId ? "correct" : "wrong"}>{choice === turn.ownerId ? "✓" : "✗"}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

interface BoardsProps {
  room: RoomView;
}

const Boards = ({ room }: BoardsProps) => (
  <div className="grid2">
    <Leaderboard title="Players" rows={playerRows(room)} />
    <Leaderboard title="Viewers" rows={boardRows(room, Object.keys(room.viewers))} />
  </div>
);

interface KeyFormProps {
  onSave: (key: string) => void;
}

const KeyForm = ({ onSave }: KeyFormProps) => {
  const [value, setValue] = useState("");
  return (
    <main>
      <section className="card">
        <h2>Admin key</h2>
        <p className="muted">This browser does not have the admin key for this room. Paste it below.</p>
        <form className="row" onSubmit={(e) => [e.preventDefault(), onSave(value.trim())]}>
          <input className="grow" value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="primary">Save</button>
        </form>
      </section>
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
  const [origin, setOrigin] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [message, setMessage] = useState<string>();
  useEffect(() => {
    setAdminKey(saved.get(`admin:${code}`));
    setOrigin(location.origin);
  }, [code]);

  if (adminKey === undefined) return null;
  if (!adminKey) return <KeyForm onSave={(key) => [saved.set(`admin:${code}`, key), setAdminKey(key)]} />;
  if (!room) return <main>{error ?? "Loading…"}</main>;

  const act: Act = async (action, extra) => {
    try {
      setRoom(await post(`/api/rooms/${code}/admin`, { action, ...extra }, adminKey));
      setMessage(undefined);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };
  const joinUrl = `${origin}/play/${code}`;
  const champion = room.ranking[0];

  return (
    <main>
      <header className="row card">
        <div className="grow">
          <h1>Room {code}</h1>
          <p className="muted">Join on your phone: <a href={joinUrl}>{joinUrl}</a></p>
          <span className="small">
            <Button kind="ghost" onClick={() => setShowKey(!showKey)}>{showKey ? "Hide" : "Show"} admin key</Button>
          </span>
          {showKey && <p><code>{adminKey}</code></p>}
        </div>
        {origin && <Qr url={joinUrl} size={150} />}
      </header>
      {message && <p className="error">{message}</p>}
      {error && <p className="error">{error}</p>}
      {room.phase === "lobby" && <Lobby room={room} adminKey={adminKey} origin={origin} act={act} />}
      {room.phase === "playing" && room.turn && (
        <>
          <Stage room={room} />
          <TurnControls room={room} act={act} />
        </>
      )}
      {room.phase === "leaderboard" && (
        <>
          <h1 className="center">Leaderboard after round {room.round}</h1>
          <Boards room={room} />
          {room.tiedGroup && (
            <p className="muted center">
              {room.tiedGroup.map((id) => nameOf(room, id)).join(", ")} share a top-3 place. "Finish" starts a tiebreaker.
            </p>
          )}
          <div className="row">
            <Button onClick={() => act("startRound")}>Continue playing</Button>
            <Button kind="ghost" onClick={() => act("finish")}>Finish</Button>
          </div>
        </>
      )}
      {room.phase === "finished" && champion && (
        <>
          <section className="mystery card">
            <p className="muted">Champion</p>
            <Avatar name={nameOf(room, champion)} size={120} />
            <div className="champion">{nameOf(room, champion)}</div>
          </section>
          <Boards room={room} />
          <div className="row">
            <Button onClick={() => act("newGame", { keepPlayers: true })}>Play again with same players</Button>
            <Button kind="ghost" onClick={() => act("newGame", { keepPlayers: false })}>New game</Button>
          </div>
        </>
      )}
      {(room.phase === "playing" || room.phase === "leaderboard") && (
        <div className="row small">
          <Button kind="ghost" onClick={() => (confirm("End the game now, with no tiebreaker?") ? act("end") : undefined)}>End game now</Button>
        </div>
      )}
    </main>
  );
};

export default AdminPage;
