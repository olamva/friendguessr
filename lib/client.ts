"use client";

import { useEffect, useState } from "react";
import type { Dict } from "./i18n";
import { useT } from "./lang";
import type { Friend, MasterOverview, RoomView } from "./types";

const socket = (path: string, send: string | undefined, onMessage: (body: Record<string, unknown>) => void, onLost: () => void) => {
  let ws: WebSocket;
  let timer: ReturnType<typeof setTimeout>;
  let lost: ReturnType<typeof setTimeout> | undefined;
  const connect = () => {
    ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`);
    ws.onopen = () => send !== undefined && ws.send(send);
    ws.onmessage = (event) => [clearTimeout(lost), (lost = undefined), onMessage(JSON.parse(event.data))];
    ws.onclose = () => [(lost ??= setTimeout(onLost, 3000)), (timer = setTimeout(connect, 1000))];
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
    clearTimeout(lost);
    ws.onclose = null;
    ws.close();
  };
};

export const useRoom = (code: string, adminKey?: string | null) => {
  const t = useT();
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState<string>();
  const [missing, setMissing] = useState(false);
  useEffect(
    () =>
      socket(
        `/api/rooms/${code}/ws?device=${deviceId()}`,
        adminKey ?? undefined,
        (body) => (body.error ? setMissing(true) : [setMissing(false), setRoom(body as unknown as RoomView), setError(undefined)]),
        () => setError(t.lost),
      ),
    [code, adminKey, t],
  );
  return { room, setRoom, error, missing };
};

export const useWakeLock = () =>
  useEffect(() => {
    let lock: Promise<WakeLockSentinel | void> | undefined;
    const request = () => {
      if (document.visibilityState === "visible") lock = navigator.wakeLock?.request("screen").catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      lock?.then((sentinel) => sentinel?.release());
    };
  }, []);

export const useMasterAdmin = (adminKey?: string | null, attempt = 0) => {
  const t = useT();
  const [overview, setOverview] = useState<MasterOverview>();
  const [error, setError] = useState<{ status?: number; message: string }>();
  useEffect(() => {
    if (adminKey === undefined) return;
    setError(undefined);
    return socket(
      "/api/admin/ws",
      adminKey ?? "",
      (body) =>
        body.error
          ? [setOverview(undefined), setError({ status: body.status as number, message: body.error as string })]
          : [setOverview(body as unknown as MasterOverview), setError(undefined)],
      () => setError({ message: t.lost }),
    );
  }, [adminKey, attempt, t]);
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

export const deviceId = () => {
  const id = saved.get("device") ?? Math.random().toString(36).slice(2);
  saved.set("device", id);
  return id;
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

export const useLater = (flag: boolean, ms: number) => {
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(flag), flag ? ms : 0);
    return () => clearTimeout(timer);
  }, [flag, ms]);
  return flag && waited;
};

export const useScraperStopped = (room: RoomView, friends?: Friend[]) =>
  useLater(!room.scraperRunning && !!friends && (!friends.length || isImporting(room)), 20_000);

const firstName = (name: string) => name.split(/\s+/)[0];

export const nameOf = (room: Pick<RoomView, "players">, id: string) => {
  const name = room.players.find((p) => p.id === id)?.name;
  if (!name) return id;
  const shared = room.players.some((p) => p.id !== id && firstName(p.name) === firstName(name));
  return shared ? `${firstName(name)} ${name.split(/\s+/).at(-1)![0]}.` : firstName(name);
};

export const scrapeCommand = (code: string, adminKey: string) => {
  const url = ["localhost", "127.0.0.1"].includes(location.hostname) ? "" : ` --url ${location.origin}`;
  return `pnpm scrape --room ${code} --key ${adminKey}${url}`;
};

export const usePlayer = (code: string, room?: RoomView) => {
  const [voterId, setVoterId] = useState<string | null>();
  useEffect(() => setVoterId(saved.get(`voter:${code}`)), [code]);
  const join = (id: string | null) => [saved.set(`voter:${code}`, id), setVoterId(id)];
  const playerId = voterId && room?.players.some((p) => p.id === voterId) ? voterId : null;
  return { ready: voterId !== undefined, playerId, join };
};

export const castVote = async (code: string, turnId: string, voterId: string, choice: string, t: Dict) => {
  try {
    const res = await fetch(`/api/rooms/${code}/vote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ voterId, choice, device: deviceId() }),
    });
    if (res.ok) saved.set(`vote:${turnId}`, choice);
    if (res.ok || res.status === 409) return { ok: true as const, choice: res.ok ? choice : undefined };
    return { ok: false as const, error: ((await res.json()) as { error?: string }).error ?? t.voteFailed };
  } catch {
    return { ok: false as const, error: t.lostTryAgain };
  }
};

export const voterIds = (room: RoomView) => room.players.map((p) => p.id).filter((id) => !room.turn?.speakers.includes(id));

export const roomTarget = (text: string) => {
  const trimmed = text.trim();
  if (/^[a-z]{4}$/i.test(trimmed)) return `/play/${trimmed.toUpperCase()}`;
  try {
    const url = new URL(trimmed);
    const [, page, code] = url.pathname.match(/^\/(play|present|admin)\/([a-z]{4})$/i) ?? [];
    return page && `/${page}/${code.toUpperCase()}${url.hash}`;
  } catch {
    return undefined;
  }
};
