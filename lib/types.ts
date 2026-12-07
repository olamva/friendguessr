export interface Friend {
  id: string;
  name: string;
  photoUrl?: string;
}

export interface FriendData {
  friends: Friend[];
  family: Friend[];
}

export type ImportStatus = "pending" | "importing" | "imported" | "hidden" | "failed";

export interface Player {
  id: string;
  name: string;
  profileUrl: string;
  photoUrl?: string;
}

export type TurnStatus = "intro" | "stage" | "voting" | "revealed";

export interface Turn {
  id: string;
  round: number;
  tiebreak: boolean;
  speakers: string[];
  ownerId: string;
  mystery: Friend;
  status: TurnStatus;
  manualVotes: Record<string, string>;
  votes: Record<string, string>;
}

export type Phase = "lobby" | "playing" | "leaderboard" | "finished";

export interface Room {
  code: string;
  adminKey: string;
  phase: Phase;
  round: number;
  players: Player[];
  turns: Turn[];
  current: number;
  tiebreakPoints: Record<string, number>;
  usedMysteries?: string[];
}

export type PublicTurn = Omit<Turn, "ownerId" | "manualVotes" | "mystery"> & { ownerId?: string; mystery: Partial<Friend> };

export interface RoomView {
  code: string;
  phase: Phase;
  round: number;
  players: (Player & { importStatus: ImportStatus })[];
  scraperRunning: boolean;
  friendsVersion: number;
  hostOnline: boolean;
  turn?: PublicTurn;
  turnNumber: number;
  turnsInRound: number;
  voted: string[];
  points: Record<string, number>;
  ranking: string[];
  places: Record<string, number>;
  tiedGroup?: string[];
}

export interface MasterGame {
  code: string;
  adminKey: string;
  phase: Phase;
  round: number;
  turnStatus?: TurnStatus;
  tiebreak?: boolean;
  turnNumber: number;
  turnsInRound: number;
  playerCount: number;
  importedCount: number;
  hostOnline: boolean;
  scraperRunning: boolean;
  updatedAt: number;
}

export interface MasterImportedPlayer {
  id: string;
  name: string;
  photoUrl?: string;
  friendCount: number;
  familyCount: number;
  rooms: string[];
  updatedAt: number;
}

export interface MasterOverview {
  authRequired: boolean;
  games: MasterGame[];
  importedPlayers: MasterImportedPlayer[];
  macScraper: { enabled: boolean; online: boolean };
}
