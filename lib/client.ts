"use client";

import { useEffect, useState } from "react";
import type { Friend, RoomView } from "./types";

export const useRoom = (code: string) => {
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
        const body = await res.json();
        if (!alive) return;
        if (res.ok) [setRoom(body), setError(undefined)];
        else setError(body.error);
      } catch {
        if (alive) setError("Connection lost. Trying again.");
      }
    };
    load();
    const timer = setInterval(load, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [code]);
  return { room, setRoom, error };
};

export const post = async <T = RoomView>(url: string, body: unknown, adminKey?: string): Promise<T> => {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(adminKey && { "x-admin-key": adminKey }) },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
};

export const saved = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {}
  },
};

export const useAdminKey = (code: string) => {
  const [adminKey, setAdminKey] = useState<string | null>();
  useEffect(() => {
    const fromLink = location.hash.slice(1);
    if (fromLink) [saved.set(`admin:${code}`, fromLink), history.replaceState(null, "", location.pathname)];
    setAdminKey(saved.get(`admin:${code}`));
  }, [code]);
  const save = (key: string) => [saved.set(`admin:${code}`, key), setAdminKey(key)];
  return [adminKey, save] as const;
};

export const useFriends = (code: string, adminKey?: string | null) => {
  const [friends, setFriends] = useState<Friend[]>();
  useEffect(() => {
    if (!adminKey) return;
    const load = () =>
      fetch(`/api/rooms/${code}/import`, { headers: { "x-admin-key": adminKey } })
        .then((r) => (r.ok ? r.json() : undefined))
        .then(setFriends, () => {});
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [code, adminKey]);
  return friends;
};

export const isImporting = (room: RoomView) => room.players.some((p) => p.importStatus === "pending" || p.importStatus === "importing");

export const scraperStopped = (room: RoomView, friends?: Friend[]) =>
  !room.scraperRunning && !!friends && (!friends.length || isImporting(room));

const firstName = (name: string) => name.split(/\s+/)[0];

export const nameOf = (room: Pick<RoomView, "players">, id: string) => {
  const name = room.players.find((p) => p.id === id)?.name;
  if (!name) return id;
  const shared = room.players.some((p) => p.id !== id && firstName(p.name) === firstName(name));
  return shared ? `${firstName(name)} ${name.split(/\s+/).at(-1)![0]}.` : firstName(name);
};

export const voterIds = (room: RoomView) => room.players.map((p) => p.id).filter((id) => !room.turn?.speakers.includes(id));

export const playerRows = (room: RoomView) =>
  room.ranking.map((id) => ({ id, name: nameOf(room, id), points: room.points[id] ?? 0, place: room.places[id] }));
