import { describe, expect, it } from "vitest";
import {
  nameMatches,
  parseProfileLinks,
  photoExpired,
  profileId,
  profilePage,
  searchByName,
  searchFriends,
  withoutPages,
} from "./facebook";

describe("photoExpired", () => {
  const url = "https://scontent.fbcdn.net/v/t39.30808-1/1_n.jpg?stp=dst-jpg&_nc_ohc=x&oh=00_A&oe=6B1DB4EC";
  it.each([
    [url, "2026-12-12T20:56:11Z", false],
    [url, "2026-12-12T20:56:13Z", true],
    ["https://cdn/ola.jpg", "2030-01-01T00:00:00Z", false],
  ])("reads %s at %s as expired: %s", (photoUrl, at, expected) => {
    expect(photoExpired(photoUrl, Date.parse(at))).toBe(expected);
  });
});

describe("profileId", () => {
  it.each([
    ["https://www.facebook.com/Kari.Hansen.5?__tn__=x", "kari.hansen.5"],
    ["https://m.facebook.com/profile.php?id=1000123", "id=1000123"],
    ["https://www.facebook.com/profile.php?id=1000123&sk=friends", undefined],
    ["https://www.facebook.com/kari.hansen/friends_mutual", undefined],
    ["https://www.facebook.com/groups", undefined],
    ["https://example.com/kari", undefined],
  ])("reads %s as %s", (href, expected) => {
    expect(profileId(href)).toBe(expected);
  });
});

describe("profilePage", () => {
  it.each([
    ["https://www.facebook.com/kari.hansen?ref=bookmarks", "https://www.facebook.com/kari.hansen/friends"],
    ["https://www.facebook.com/profile.php?id=42", "https://www.facebook.com/profile.php?id=42&sk=friends"],
  ])("builds the friends page for %s", (url, expected) => {
    expect(profilePage(url, "friends")).toBe(expected);
  });
});

describe("nameMatches", () => {
  it.each([
    ["Siri Dahl", true],
    ["siri nord", true],
    ["Dahl Siri", true],
    ["Siri Hansen", false],
  ])("matches %s to Siri Nordmann Dahl: %s", (query, expected) => {
    expect(nameMatches("Siri Nordmann Dahl", query)).toBe(expected);
  });
});

describe("searchByName", () => {
  it("ranks exact and word-start matches before matches inside a word, and keeps the input order for equal matches", () => {
    const names = ["Nicolai Skjerven", "Per Olaussen", "Olav Berg", "Ola Munthe Vassbotn", "Ola Hansen", "Kari Dahl"];
    expect(
      searchByName(
        names.map((name) => ({ name })),
        "ola",
      ).map((p) => p.name),
    ).toEqual(["Ola Munthe Vassbotn", "Ola Hansen", "Olav Berg", "Per Olaussen", "Nicolai Skjerven"]);
  });
});

describe("searchFriends", () => {
  it("ranks friends with an imported list before better name matches, and ranks by match quality inside each group", () => {
    const friends = ["Ola Hansen", "Per Olaussen", "Olav Berg", "Ola Dahl"].map((name) => ({ id: name, name }));
    expect(searchFriends(friends, new Set(["Per Olaussen", "Olav Berg"]), "ola").map((f) => f.name)).toEqual([
      "Olav Berg",
      "Per Olaussen",
      "Ola Dahl",
      "Ola Hansen",
    ]);
  });
});

describe("parseProfileLinks", () => {
  it("merges the photo link and the name link of one friend card", () => {
    const links = [
      { href: "https://www.facebook.com/tor.lund", text: "", img: "https://cdn/tor.jpg" },
      { href: "https://www.facebook.com/tor.lund", text: "12 mutual friends" },
      { href: "https://www.facebook.com/tor.lund", text: "Tor Lund" },
      { href: "https://www.facebook.com/ola", text: "Ola Nordmann" },
      { href: "https://www.facebook.com/photo", text: "Photos" },
    ];
    expect(parseProfileLinks(links, "ola")).toEqual([{ id: "tor.lund", name: "Tor Lund", photoUrl: "https://cdn/tor.jpg" }]);
  });
});

describe("withoutPages", () => {
  const person = (id: string) => ({ id, name: id, photoUrl: `https://cdn/${id}.jpg` });
  const page = (id: string) => ({ id, name: id });
  const header = [person("silje"), person("mathea")];
  const sections = [person("egon"), page("festiss")];

  it("keeps the friends grid and drops the sections below the grid", () => {
    const friends = [...header, person("tor"), person("kari"), ...sections];
    const details = [person("mor"), ...header, ...sections];
    expect(withoutPages(friends, details)).toEqual([...header, person("tor"), person("kari")]);
  });

  it("drops entries without a photo from a list without a details page", () => {
    expect(withoutPages([page("ntnu"), ...header])).toEqual(header);
  });

  it("returns no friends when the friends page shows only the profile sections", () => {
    expect(withoutPages([...header, ...sections], [...header, ...sections])).toEqual([]);
  });
});
