import type { Friend } from "./types";

export interface RawLink {
  href: string;
  text: string;
  img?: string;
  family?: boolean;
}

const RESERVED = new Set([
  "friends",
  "groups",
  "pages",
  "photo",
  "photos",
  "photo.php",
  "watch",
  "events",
  "marketplace",
  "gaming",
  "stories",
  "reel",
  "reels",
  "hashtag",
  "help",
  "settings",
  "notifications",
  "messages",
  "bookmarks",
  "me",
  "login",
  "search",
  "saved",
  "memories",
  "privacy",
  "policies",
  "ads",
  "business",
  "people",
  "story.php",
]);

export const profileId = (href: string) => {
  const url = new URL(href, "https://www.facebook.com");
  if (!/(^|\.)facebook\.com$/.test(url.hostname)) return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "profile.php")
    return url.searchParams.get("id") && !url.searchParams.get("sk") ? `id=${url.searchParams.get("id")}` : undefined;
  return parts.length === 1 && !RESERVED.has(parts[0].toLowerCase()) ? parts[0].toLowerCase() : undefined;
};

export const profileUrlOf = (id: string) => `https://www.facebook.com/${id.startsWith("id=") ? `profile.php?${id}` : id}`;

export const profilePage = (profileUrl: string, section: string) => {
  const url = new URL(profileUrl, "https://www.facebook.com");
  if (url.pathname === "/profile.php") return `https://www.facebook.com/profile.php?id=${url.searchParams.get("id")}&sk=${section}`;
  return `https://www.facebook.com/${url.pathname.split("/").filter(Boolean)[0]}/${section}`;
};

export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const SUGGESTION_PAGE = 50;

export const nameMatches = (name: string, query: string) =>
  fold(query)
    .split(/\s+/)
    .every((word) => fold(name).includes(word));

const wordRank = (words: string[], word: string) => {
  const index = words.findIndex((w) => w.startsWith(word));
  return index < 0 ? 4 : (index ? 2 : 0) + Number(words[index] !== word);
};

const matchRank = (name: string, query: string) =>
  fold(query)
    .split(/\s+/)
    .reduce((rank, word) => rank + wordRank(fold(name).split(/[\s-]+/), word), 0);

export const searchByName = <T extends { name: string }>(people: T[], query: string) =>
  people.filter((p) => nameMatches(p.name, query)).sort((a, b) => matchRank(a.name, query) - matchRank(b.name, query));

const importedFirst = (importedIds: Set<string>) => (a: Friend, b: Friend) => Number(importedIds.has(b.id)) - Number(importedIds.has(a.id));

export const sortFriendSuggestions = (friends: Friend[], importedIds: Set<string>) =>
  [...friends].sort((a, b) => importedFirst(importedIds)(a, b) || a.name.localeCompare(b.name, "nb"));

export const searchFriends = (friends: Friend[], importedIds: Set<string>, query: string) =>
  searchByName(sortFriendSuggestions(friends, importedIds), query).sort(importedFirst(importedIds));

const isName = (text: string) => text.length > 1 && !/\d|mutual|friends?$|followers?$/i.test(text);

export const photoExpired = (url?: string, now = Date.now()) => parseInt(/[?&]oe=([0-9a-f]+)/i.exec(url ?? "")?.[1] ?? "", 16) * 1000 < now;

export const hasPhoto = (url?: string) => !!url && !url.includes("/t1.30497-1/") && !photoExpired(url);

export const stalePhotos = (people: Friend[]) => people.filter((f) => photoExpired(f.photoUrl)).length > people.length / 2;

export const fullPhoto = (url?: string) => url?.replace(/&ctp=[^&]*/, "");

export const parseProfileLinks = (links: RawLink[], ownerId: string): Friend[] => {
  const people = new Map<string, Friend>();
  for (const link of links) {
    const id = profileId(link.href);
    if (!id || id === ownerId) continue;
    const person = people.get(id) ?? { id, name: "" };
    const text = link.text.trim();
    if (!person.name && isName(text)) person.name = text;
    if (!person.photoUrl && link.img) person.photoUrl = link.img;
    people.set(id, person);
  }
  return [...people.values()].filter((p) => p.name);
};

const sharedLength = (a: Friend[], b: Friend[]) => {
  let n = 0;
  while (n < Math.min(a.length, b.length) && a[n].id === b[n].id) n++;
  return n;
};

export const withoutPages = (friends: Friend[], details: Friend[] = []) =>
  friends.slice(0, friends.length - sharedLength(friends.toReversed(), details.toReversed())).filter((f) => f.photoUrl);
