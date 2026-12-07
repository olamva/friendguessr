"use client";

import { useEffect, useState } from "react";
import type { Friend, MasterOverview, RoomView } from "./types";

export const useRoom = (code: string, adminKey?: string | null) => {
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let ws: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/rooms/${code}/ws`);
      ws.onopen = () => adminKey && ws.send(adminKey);
      ws.onmessage = (event) => {
        const body = JSON.parse(event.data);
        if (body.error) setError(body.error);
        else [setRoom(body), setError(undefined)];
      };
      ws.onclose = () => [setError("Mistet forbindelsen. Prøver igjen."), (timer = setTimeout(connect, 1000))];
    };
    const reconnect = () => {
      if (document.visibilityState !== "visible") return;
      ws.onclose = null;
      ws.close();
      connect();
    };
    connect();
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      document.removeEventListener("visibilitychange", reconnect);
      clearTimeout(timer);
      ws.onclose = null;
      ws.close();
    };
  }, [code, adminKey]);
  return { room, setRoom, error };
};

export const useMasterAdmin = (adminKey?: string | null, attempt = 0) => {
  const [overview, setOverview] = useState<MasterOverview>();
  const [error, setError] = useState<{ status?: number; message: string }>();
  useEffect(() => {
    if (adminKey === undefined) return;
    let ws: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/admin/ws`);
      ws.onopen = () => ws.send(adminKey ?? "");
      ws.onmessage = (event) => {
        const body = JSON.parse(event.data);
        if (body.error) [setOverview(undefined), setError({ status: body.status, message: body.error })];
        else [setOverview(body as MasterOverview), setError(undefined)];
      };
      ws.onclose = () => [setError({ message: "Mistet forbindelsen. Prøver igjen." }), (timer = setTimeout(connect, 1000))];
    };
    const reconnect = () => {
      if (document.visibilityState !== "visible") return;
      ws.onclose = null;
      ws.close();
      connect();
    };
    connect();
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      document.removeEventListener("visibilitychange", reconnect);
      clearTimeout(timer);
      ws.onclose = null;
      ws.close();
    };
  }, [adminKey, attempt]);
  return { overview, error };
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

export const useFriends = (room: RoomView, adminKey?: string | null) => {
  const [friends, setFriends] = useState<Friend[]>();
  useEffect(() => {
    if (!adminKey) return;
    fetch(`/api/rooms/${room.code}/import`, { headers: { "x-admin-key": adminKey } })
      .then((r) => (r.ok ? r.json() : undefined))
      .then(setFriends, () => {});
  }, [room.code, room.friendsVersion, adminKey]);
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
