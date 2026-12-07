"use client";

import QRCode from "qrcode";
import { useEffect, useState, type ReactNode } from "react";
import { nameOf } from "@/lib/client";
import type { RoomView } from "@/lib/types";

interface AvatarProps {
  name: string;
  photoUrl?: string;
  size?: number;
}

export const Avatar = ({ name, photoUrl, size = 64 }: AvatarProps) => {
  const [broken, setBroken] = useState(false);
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("");
  return photoUrl && !broken ? (
    <img className="avatar" src={photoUrl} alt={name} width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  ) : (
    <div className="avatar initials" style={{ width: size, height: size, fontSize: size / 2.5 }}>{initials}</div>
  );
};

interface BoardRow {
  id: string;
  name: string;
  points: number;
  place: number;
}

interface LeaderboardProps {
  title: string;
  rows: BoardRow[];
  highlight?: string;
}

export const Leaderboard = ({ title, rows, highlight }: LeaderboardProps) => (
  <section className="card">
    <h2>{title}</h2>
    {rows.length === 0 ? (
      <p className="muted">Nobody yet.</p>
    ) : (
      <ol className="board">
        {rows.map((row) => (
          <li key={row.id} className={row.id === highlight ? "me" : undefined}>
            <span className="place">{row.place}</span>
            <span className="grow">{row.name}</span>
            <strong>{row.points}</strong>
          </li>
        ))}
      </ol>
    )}
  </section>
);

interface QrProps {
  url: string;
  size?: number;
}

export const Qr = ({ url, size = 200 }: QrProps) => {
  const [src, setSrc] = useState<string>();
  useEffect(() => void QRCode.toDataURL(url, { margin: 1, width: size }).then(setSrc), [url, size]);
  return src ? <img src={src} alt={`QR code for ${url}`} width={size} height={size} className="qr" /> : null;
};

interface StageProps {
  room: RoomView;
}

export const Stage = ({ room }: StageProps) => {
  const turn = room.turn!;
  const revealed = turn.status === "revealed";
  const counts = Object.values(turn.votes).reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {});
  return (
    <>
      <p className="muted center">
        {turn.tiebreak ? "Tiebreaker" : `Round ${turn.round} · Turn ${room.turnNumber} of ${room.turnsInRound}`}
      </p>
      <section className="mystery">
        <Avatar name={turn.mystery.name} photoUrl={turn.mystery.photoUrl} size={220} />
        <div className="name">{turn.mystery.name}</div>
      </section>
      <section className="speakers">
        {turn.speakers.map((id) => (
          <div key={id} className={`speaker ${revealed && id === turn.ownerId ? "owner" : ""}`}>
            <span>{nameOf(room, id)}</span>
            {revealed && <span className="votes">{counts[id] ?? 0}</span>}
            {revealed && <span>{id === turn.ownerId ? "Knows them ✓" : "Bluffing ✗"}</span>}
          </div>
        ))}
      </section>
    </>
  );
};

interface ButtonProps {
  onClick: () => Promise<unknown> | void;
  children: ReactNode;
  kind?: "primary" | "ghost";
  disabled?: boolean;
}

export const Button = ({ onClick, children, kind = "primary", disabled }: ButtonProps) => {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await onClick();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button className={kind} disabled={disabled || busy} onClick={run}>
      {children}
    </button>
  );
};
