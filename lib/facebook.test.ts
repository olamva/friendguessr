import { describe, expect, it } from "vitest";
import { parseProfileLinks, profileId, profilePage } from "./facebook";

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
