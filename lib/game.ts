import type { Friend, FriendData, Player, Turn } from "./types";

type Rand = () => number;
type DataMap = Record<string, FriendData | undefined>;

const tokens = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[\s-]+/).filter(Boolean);

const nameKey = (name: string) => tokens(name).join(" ");

export const sharesSurname = (a: string, b: string) => {
  const surnames = new Set(tokens(a).slice(1));
  return tokens(b).slice(1).some((t) => surnames.has(t));
};

const pickOne = <T>(items: T[], rand: Rand) => items[Math.floor(rand() * items.length)];

const shuffle = <T>(items: T[], rand: Rand) =>
  items
    .map((item) => ({ item, sort: rand() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ item }) => item);

const countBy = (ids: string[]) =>
  ids.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});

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

const newTurn = (round: number, tiebreak: boolean, speakers: string[], ownerId: string, mystery: Friend): Turn => ({
  id: crypto.randomUUID(),
  round,
  tiebreak,
  speakers,
  ownerId,
  mystery,
  status: "stage",
  manualVotes: {},
  votes: {},
});

const pairKey = (a: string, b: string) => [a, b].sort().join("|");

export const buildRound = (
  players: Player[],
  data: DataMap,
  history: Turn[],
  round: number,
  rand: Rand = Math.random,
  exclude: string[] = [],
): Turn[] => {
  if (players.length < 2) throw new Error("Add at least two players.");
  const played = history.filter((t) => !t.tiebreak);
  const pastPairs = new Set(played.map((t) => pairKey(t.speakers[0], t.speakers[1])));
  const talks = countBy(played.flatMap((t) => t.speakers));
  const owned = countBy(played.map((t) => t.ownerId));

  const assign = (pairs: string[][]) => {
    const used = new Set([...exclude, ...history.map((t) => t.mystery.id)]);
    const ownedNow = { ...owned };
    const turns: Turn[] = [];
    for (const pair of pairs) {
      const diff = (ownedNow[pair[0]] ?? 0) - (ownedNow[pair[1]] ?? 0);
      const owners = diff < 0 || (diff === 0 && rand() < 0.5) ? pair : [pair[1], pair[0]];
      const made = owners
        .map((ownerId) => ({ ownerId, mystery: pickMystery(ownerId, pair.filter((id) => id !== ownerId), players, data, used, rand) }))
        .find((m) => m.mystery);
      if (!made?.mystery) return undefined;
      used.add(made.mystery.id);
      ownedNow[made.ownerId] = (ownedNow[made.ownerId] ?? 0) + 1;
      turns.push(newTurn(round, false, shuffle(pair, rand), made.ownerId, made.mystery));
    }
    return turns;
  };

  let best: Turn[] | undefined;
  let bestRepeats = Infinity;
  for (let attempt = 0; attempt < 200 && bestRepeats > 0; attempt++) {
    const order = shuffle(players.map((p) => p.id), rand);
    const pairs: string[][] = [];
    for (let i = 0; i + 1 < order.length; i += 2) pairs.push([order[i], order[i + 1]]);
    if (order.length % 2) {
      const rest = order.slice(0, -1);
      const fewest = Math.min(...rest.map((id) => talks[id] ?? 0));
      pairs.push([order[order.length - 1], pickOne(rest.filter((id) => (talks[id] ?? 0) === fewest), rand)]);
    }
    const repeats = pairs.filter(([a, b]) => pastPairs.has(pairKey(a, b))).length;
    if (repeats >= bestRepeats) continue;
    const turns = assign(pairs);
    if (turns) [best, bestRepeats] = [turns, repeats];
  }
  if (!best) throw new Error("No valid mystery person for some pairs. Import more friend lists.");
  return best;
};

export const buildTiebreak = (
  group: string[],
  players: Player[],
  data: DataMap,
  history: Turn[],
  round: number,
  rand: Rand = Math.random,
  exclude: string[] = [],
): Turn => {
  const used = new Set([...exclude, ...history.map((t) => t.mystery.id)]);
  for (const ownerId of shuffle(group, rand)) {
    const mystery = pickMystery(ownerId, group.filter((id) => id !== ownerId), players, data, used, rand);
    if (mystery) return newTurn(round, true, shuffle(group, rand), ownerId, mystery);
  }
  throw new Error("No valid mystery person for the tiebreaker.");
};

export const scoreboard = (turns: Turn[]) => {
  const points: Record<string, number> = {};
  const add = (id: string) => (points[id] = (points[id] ?? 0) + 1);
  for (const t of turns.filter((t) => t.status === "revealed" && !t.tiebreak)) {
    for (const [voter, choice] of Object.entries(t.votes)) {
      add(choice);
      if (choice === t.ownerId) add(voter);
    }
  }
  return points;
};

const compare = (points: Record<string, number>, tb: Record<string, number>) => (a: string, b: string) =>
  (points[b] ?? 0) - (points[a] ?? 0) || (tb[b] ?? 0) - (tb[a] ?? 0);

export const rank = (ids: string[], points: Record<string, number>, tb: Record<string, number>) =>
  [...ids].sort(compare(points, tb));

export const tiedGroup = (ids: string[], points: Record<string, number>, tb: Record<string, number>) => {
  const order = rank(ids, points, tb);
  const same = compare(points, tb);
  for (let i = 0; i < Math.min(3, order.length); ) {
    const group = order.filter((id) => same(id, order[i]) === 0);
    if (group.length > 1) return group;
    i += group.length;
  }
  return undefined;
};

export const tiebreakWinner = (turn: Turn) => {
  const counts = countBy(Object.values(turn.votes));
  const top = Math.max(...turn.speakers.map((id) => counts[id] ?? 0));
  const leaders = turn.speakers.filter((id) => (counts[id] ?? 0) === top);
  return leaders.length === 1 ? leaders[0] : undefined;
};
