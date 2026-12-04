/** Multiplier: 0 is a miss, 1 single, 2 double, 3 triple. */
export type Mult = 0 | 1 | 2 | 3;

/** One thrown dart. `n` is 1–20, 25 for the bull ring, or 0 for a miss. */
export interface Dart {
  n: number;
  m: Mult;
}

export type Mode = 'x01' | 'cricket' | 'clock';

export interface Player {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface MatchConfig {
  mode: Mode;
  /** Starting score for x01 games. */
  startScore: number;
  /** x01 only: the last dart must be a double (or the bull). */
  doubleOut: boolean;
  legsToWin: number;
  /** Darts each player throws per turn. Defaults to 3. */
  dartsPerTurn?: number;
  /** Throw order for the first leg. The starter rotates each leg. */
  playerIds: string[];
  /** Optional: what the loser owes. */
  stake: string;
}

export interface Match {
  id: string;
  config: MatchConfig;
  startedAt: number;
  finishedAt?: number;
  /** Every dart in order. The whole match is replayed from this list. */
  darts: Dart[];
  winnerId?: string;
  /** Ended early at the end of a round. The leader at that point won. */
  stopped?: boolean;
  /** Player names at the time of the match, so history survives deletions. */
  names: Record<string, string>;
}

export interface Settings {
  caller: boolean;
  sound: boolean;
  input: 'board' | 'pad';
  last?: MatchConfig;
}

export interface Data {
  version: 1;
  players: Player[];
  matches: Match[];
  live: Match | null;
  settings: Settings;
}
