import { afterEach, expect, test, vi } from "vitest";
import { castVote, nameOf, roomTarget, scrapeCommand } from "./client";
import { dicts } from "./i18n";

const room = {
  players: [
    { id: "a", name: "Kari Nordmann", profileUrl: "", importStatus: "imported" as const },
    { id: "b", name: "Kari Lie Hansen", profileUrl: "", importStatus: "imported" as const },
    { id: "c", name: "Per Olsen", profileUrl: "", importStatus: "imported" as const },
  ],
};

afterEach(() => vi.unstubAllGlobals());

test("shows the first name, and the last-name initial when a first name is shared", () => {
  expect(["a", "b", "c"].map((id) => nameOf(room, id))).toEqual(["Kari N.", "Kari H.", "Per"]);
});

test("omits --url from the scrape command on localhost and includes it on remote hosts", () => {
  vi.stubGlobal("location", { hostname: "localhost", origin: "http://localhost:3000" });
  expect(scrapeCommand("ABCD", "secret")).toBe("pnpm scrape --room ABCD --key secret");

  vi.stubGlobal("location", { hostname: "example.com", origin: "https://example.com" });
  expect(scrapeCommand("ABCD", "secret")).toBe("pnpm scrape --room ABCD --key secret --url https://example.com");
});

test("castVote saves the choice on success, locks on duplicate vote, and reports errors", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
  );
  expect(await castVote("ABCD", "t1", "ola", "kari", dicts.nb)).toEqual({ ok: true, choice: "kari" });
  expect(storage.get("vote:t1")).toBe("kari");

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ error: "Du har allerede stemt." }), { status: 409 })),
  );
  expect(await castVote("ABCD", "t2", "ola", "per", dicts.nb)).toEqual({ ok: true, choice: undefined });
  expect(storage.get("vote:t2")).toBeUndefined();

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ error: "Avstemningen er stengt." }), { status: 400 })),
  );
  expect(await castVote("ABCD", "t3", "ola", "per", dicts.nb)).toEqual({ ok: false, error: "Avstemningen er stengt." });

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("offline");
    }),
  );
  expect(await castVote("ABCD", "t3", "ola", "per", dicts.nb)).toEqual({ ok: false, error: "Mistet forbindelsen. Prøv igjen." });
});

test.each([
  ["a join link", "https://venneguessr.example/play/abcd", "/play/ABCD"],
  ["a host link with its admin key", "http://192.168.1.5:3000/admin/WXYZ#key", "/admin/WXYZ#key"],
  ["a bare room code", " qrst ", "/play/QRST"],
  ["another website", "https://example.com/menu", undefined],
  ["plain text", "hello world", undefined],
])("roomTarget reads %s", (_, text, target) => {
  expect(roomTarget(text)).toBe(target);
});
