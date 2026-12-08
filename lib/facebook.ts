import type { Friend } from "./types";

export interface RawLink {
  href: string;
  text: string;
  img?: string;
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

export const nameMatches = (name: string, query: string) =>
  fold(query)
    .split(/\s+/)
    .every((word) => fold(name).includes(word));

export const sortFriendSuggestions = (friends: Friend[], importedIds: Set<string>) =>
  [...friends].sort((a, b) => Number(importedIds.has(b.id)) - Number(importedIds.has(a.id)) || a.name.localeCompare(b.name, "nb"));

const isName = (text: string) => text.length > 1 && !/\d|mutual|friends?$|followers?$/i.test(text);

export const hasPhoto = (url?: string) => !!url && !url.includes("/t1.30497-1/");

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

export const withoutPages = (friends: Friend[], family: Friend[] = []) => {
  const tail = sharedLength(friends.toReversed(), family.toReversed());
  const head = Math.min(sharedLength(friends, family), family.length - tail);
  const pictured = (list: Friend[]) => list.filter((f) => f.photoUrl);
  return { friends: pictured(friends.slice(0, friends.length - tail)), family: pictured(family.slice(head, family.length - tail)) };
};
