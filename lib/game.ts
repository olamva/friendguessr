import { hasPhoto } from "./facebook";
import type { ErrorKey } from "./i18n";
import type { Friend, FriendData, Player, PublicTurn, Turn } from "./types";

type Rand = () => number;
type DataMap = Record<string, FriendData | undefined>;

const tokens = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);

const nameKey = (name: string) => tokens(name).join(" ");

export const sharesSurname = (a: string, b: string) => {
  const surnames = new Set(tokens(a).slice(1));
  return tokens(b)
    .slice(1)
    .some((t) => surnames.has(t));
};

const pickOne = <T>(items: T[], rand: Rand) => items[Math.floor(rand() * items.length)];

const shuffle = <T>(items: T[], rand: Rand) =>
  items
    .map((item) => ({ item, sort: rand() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ item }) => item);

const countBy = (ids: string[]) => ids.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

export const pickMystery = (
  ownerId: string,
  rivalIds: string[],
  players: Player[],
  data: DataMap,
  used: Set<string>,
  rand: Rand = Math.random,
): Friend | undefined => {
  const own = data[ownerId];
  const owner = players.find((p) => p.id === ownerId);
  if (!own || !owner) return undefined;
  const known = new Map(players.map((p) => [p.id, new Set(data[p.id]?.friends.map((f) => f.id))]));
  const playerIds = new Set(players.map((p) => p.id));
  const playerNames = new Set(players.map((p) => nameKey(p.name)));
  const family = new Set(own.family.map((f) => f.id));
  const familyNames = new Set(own.family.map((f) => nameKey(f.name)));
  const candidates = own.friends.filter(
    (f) =>
      hasPhoto(f.photoUrl) &&
      !used.has(f.id) &&
      !playerIds.has(f.id) &&
      !playerNames.has(nameKey(f.name)) &&
      !family.has(f.id) &&
      !familyNames.has(nameKey(f.name)) &&
      !sharesSurname(owner.name, f.name) &&
      !rivalIds.some((r) => known.get(r)?.has(f.id)),
  );
  const others = players.filter((p) => p.id !== ownerId && !rivalIds.includes(p.id));
  const fresh = candidates.filter((f) => !others.some((p) => known.get(p.id)?.has(f.id)));
  return pickOne(fresh.length ? fresh : candidates, rand);
};

const newTurn = (tiebreak: boolean, speakers: string[], ownerId: string, mystery: Friend): Turn => ({
  id: crypto.randomUUID(),
  tiebreak,
  speakers,
  ownerId,
  mystery,
  status: "intro",
  manualVotes: {},
  votes: {},
});

const pairKey = (a: string, b: string) => [a, b].sort().join("|");

export const unplayed = (ids: string[], turns: Turn[]) => ids.filter((id) => !turns.some((t) => !t.tiebreak && t.speakers.includes(id)));

export const buildTurns = (
  players: Player[],
  data: DataMap,
  history: Turn[],
  rand: Rand = Math.random,
  exclude: string[] = [],
  speakers = players.map((p) => p.id),
): Turn[] => {
  if (players.length < 3) throw new Error("tooFewPlayers" satisfies ErrorKey);
  const played = history.filter((t) => !t.tiebreak);
  const pastPairs = new Set(played.map((t) => pairKey(t.speakers[0], t.speakers[1])));
  const talks = countBy(played.flatMap((t) => t.speakers));

  const assign = (pairs: string[][], odd: boolean) => {
    const used = new Set([...exclude, ...history.map((t) => t.mystery.id)]);
    const turns: Turn[] = [];
    for (const pair of pairs) {
      const made = shuffle(pair, rand)
        .map((ownerId) => ({
          ownerId,
          mystery: pickMystery(
            ownerId,
            pair.filter((id) => id !== ownerId),
            players,
            data,
            used,
            rand,
          ),
        }))
        .find((m) => m.mystery);
      if (!made?.mystery) return undefined;
      used.add(made.mystery.id);
      turns.push({
        ...newTurn(false, shuffle(pair, rand), made.ownerId, made.mystery),
        ...(odd && pair === pairs.at(-1) && { extra: pair[1] }),
      });
    }
    return turns;
  };

  let best: Turn[] | undefined;
  let bestRepeats = Infinity;
  for (let attempt = 0; attempt < 200 && bestRepeats > 0; attempt++) {
    const order = shuffle(speakers, rand);
    const pairs: string[][] = [];
    for (let i = 0; i + 1 < order.length; i += 2) pairs.push([order[i], order[i + 1]]);
    if (order.length % 2) {
      const rest = players.map((p) => p.id).filter((id) => id !== order.at(-1));
      const fewest = Math.min(...rest.map((id) => talks[id] ?? 0));
      pairs.push([
        order[order.length - 1],
        pickOne(
          rest.filter((id) => (talks[id] ?? 0) === fewest),
          rand,
        ),
      ]);
    }
    const repeats = pairs.filter(([a, b]) => pastPairs.has(pairKey(a, b))).length;
    if (repeats >= bestRepeats) continue;
    const turns = assign(pairs, order.length % 2 === 1);
    if (turns) [best, bestRepeats] = [turns, repeats];
  }
  if (!best) throw new Error("noMystery" satisfies ErrorKey);
  return best;
};

export const buildTiebreak = (
  group: string[],
  players: Player[],
  data: DataMap,
  history: Turn[],
  rand: Rand = Math.random,
  exclude: string[] = [],
): Turn => {
  const used = new Set([...exclude, ...history.map((t) => t.mystery.id)]);
  const pairs = group.flatMap((a, i) => group.slice(i + 1).map((b) => [a, b]));
  for (const pair of shuffle(pairs, rand)) {
    for (const ownerId of shuffle(pair, rand)) {
      const mystery = pickMystery(
        ownerId,
        pair.filter((id) => id !== ownerId),
        players,
        data,
        used,
        rand,
      );
      if (mystery) return newTurn(true, shuffle(pair, rand), ownerId, mystery);
    }
  }
  throw new Error("noTiebreakMystery" satisfies ErrorKey);
};

export const rerollMystery = (
  turn: Turn,
  players: Player[],
  data: DataMap,
  history: Turn[],
  exclude: string[] = [],
  rand: Rand = Math.random,
): Turn => {
  const used = new Set([...exclude, ...history.map((t) => t.mystery.id)]);
  for (const ownerId of [turn.ownerId, ...turn.speakers.filter((id) => id !== turn.ownerId)]) {
    const mystery = pickMystery(
      ownerId,
      turn.speakers.filter((id) => id !== ownerId),
      players,
      data,
      used,
      rand,
    );
    if (mystery) return { ...turn, id: crypto.randomUUID(), ownerId, mystery };
  }
  throw new Error("noOtherMystery" satisfies ErrorKey);
};

export const scoreboard = (turns: Turn[]) => {
  const scored = turns.filter((t) => t.status === "revealed" && !t.tiebreak);
  const stage = countBy(scored.flatMap((t) => t.speakers));
  const received = countBy(scored.flatMap((t) => Object.values(t.votes)));
  const correct = countBy(scored.flatMap((t) => Object.keys(t.votes).filter((voter) => t.votes[voter] === t.ownerId)));
  const ids = new Set([...Object.keys(received), ...Object.keys(correct)]);
  return Object.fromEntries(
    [...ids].map((id) => [id, Math.round(((correct[id] ?? 0) + (received[id] ?? 0) / (stage[id] ?? 1)) * 100) / 100]),
  );
};

const compare = (points: Record<string, number>, tb: Record<string, number>) => (a: string, b: string) =>
  (points[b] ?? 0) - (points[a] ?? 0) || (tb[b] ?? 0) - (tb[a] ?? 0);

export const rank = (ids: string[], points: Record<string, number>, tb: Record<string, number>) => [...ids].sort(compare(points, tb));

export const places = (ids: string[], points: Record<string, number>, tb: Record<string, number>) =>
  Object.fromEntries(ids.map((id) => [id, 1 + ids.filter((other) => compare(points, tb)(other, id) < 0).length]));

export const tiedGroup = (ids: string[], points: Record<string, number>, tb: Record<string, number>) => {
  const [first] = rank(ids, points, tb);
  const group = ids.filter((id) => compare(points, tb)(id, first) === 0);
  return group.length > 1 ? group : undefined;
};

export const tiebreakWinner = (turn: Turn) => {
  const counts = countBy(Object.values(turn.votes));
  const top = Math.max(...turn.speakers.map((id) => counts[id] ?? 0));
  const leaders = turn.speakers.filter((id) => (counts[id] ?? 0) === top);
  return leaders.length === 1 ? leaders[0] : undefined;
};

export const publicTurn = ({ ownerId, manualVotes, mystery, ...turn }: Turn): PublicTurn =>
  turn.status === "revealed"
    ? { ...turn, ownerId, mystery }
    : { ...turn, mystery: turn.status === "intro" ? {} : { photoUrl: mystery.photoUrl } };
