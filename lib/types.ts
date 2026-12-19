export interface Friend {
  id: string;
  name: string;
  photoUrl?: string;
}

export interface FriendData {
  friends: Friend[];
  family: Friend[];
  name?: string;
  photoUrl?: string;
}

export type ImportStatus = "pending" | "importing" | "imported" | "hidden" | "failed";

export interface Player {
  id: string;
  name: string;
  profileUrl: string;
  photoUrl?: string;
}

export type TurnStatus = "intro" | "voting" | "revealed";

export interface Turn {
  id: string;
  tiebreak: boolean;
  speakers: string[];
  extra?: string;
  ownerId: string;
  mystery: Friend;
  status: TurnStatus;
  votingAt?: number;
  manualVotes: Record<string, string>;
  votes: Record<string, string>;
}

export type Phase = "lobby" | "playing" | "leaderboard" | "finished";

export interface Room {
  code: string;
  adminKey: string;
  phase: Phase;
  players: Player[];
  turns: Turn[];
  current: number;
  tiebreakPoints: Record<string, number>;
  usedMysteries?: string[];
  rounds?: Record<string, number>[];
  nextCode?: string;
}

export type PublicTurn = Omit<Turn, "ownerId" | "manualVotes" | "mystery"> & { ownerId?: string; mystery: Partial<Friend> };

export interface Standing {
  points: Record<string, number>;
  ranking: string[];
  places: Record<string, number>;
}

export interface RoomView extends Standing {
  code: string;
  phase: Phase;
  players: (Player & { importStatus: ImportStatus })[];
  claimed: string[];
  online: string[];
  more: boolean;
  scraperRunning: boolean;
  friendsVersion: number;
  hostOnline: boolean;
  turn?: PublicTurn;
  voted: string[];
  rounds: Record<string, number>[];
  total?: Standing;
  tiedGroup?: string[];
  nextCode?: string;
}

export interface MasterGame {
  code: string;
  adminKey: string;
  phase: Phase;
  turnStatus?: TurnStatus;
  tiebreak?: boolean;
  turnNumber: number;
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
  updatedAt: number;
}

export interface MasterOverview {
  authRequired: boolean;
  games: MasterGame[];
  importedPlayers: MasterImportedPlayer[];
  friendships: [string, string, number][];
  mutuals: [string, string][];
  shared: [string, string, number, SharedFriend[]][];
}

export interface SharedFriend {
  name: string;
  photoUrl?: string;
  reach: number;
}
