export type FactionId = 'R' | 'GBR' | 'AUT' | 'PRU' | 'RUS' | 'ESP' | 'OTT' | 'NEU';

export type RegionId =
  | 'fra'
  | 'spa'
  | 'por'
  | 'gbr'
  | 'ned'
  | 'rhe'
  | 'swi'
  | 'ita'
  | 'nap'
  | 'den'
  | 'swe'
  | 'pru'
  | 'aut'
  | 'ost'
  | 'lit'
  | 'bel'
  | 'ukr'
  | 'rus'
  | 'bal'
  | 'ott'
  | 'egy'
  | 'ppl'
  | 'apl'
  | 'apo'
  | 'bav'
  | 'sax'
  | 'han';

export type UnionId = 'warsaw' | 'rhine';

export interface UnionInfo {
  name: string;
  /** Земли, которые надо держать все вместе. */
  parts: RegionId[];
  /** Прибавка к рекрутам каждый ход, пока союз цел. */
  bonus: number;
}

export interface RegionInfo {
  name: string;
  income: number;
  /** Где стоит кружок с войсками, в координатах карты. */
  pos: readonly [number, number];
}

export interface RegionState {
  owner: FactionId;
  troops: number;
}

export type Mode = 'deploy' | 'march';
export type DeployStep = 1 | 5 | 'all';
export type MarchShare = 'all' | 'half';
export type LogKind = 'turn' | 'good' | 'bad' | 'event' | 'plain';
export type Dialog = 'intro' | 'elba' | 'defeat' | 'victory';

export interface LogEntry {
  id: number;
  text: string;
  kind: LogKind;
}

export interface GameState {
  /** Зерно генератора случайных чисел: движок остаётся чистой функцией. */
  seed: number;
  regions: Record<RegionId, RegionState>;
  turn: number;
  reserve: number;
  mode: Mode;
  step: DeployStep;
  share: MarchShare;
  selected: RegionId | null;
  viewed: RegionId | null;
  /** Земли, чьи армии уже ходили в этом ходу. */
  acted: RegionId[];
  elbaUsed: boolean;
  /** Провозглашённые союзы: все их земли у Романа. */
  unions: UnionId[];
  coalitions: number;
  wins: number;
  over: boolean;
  log: LogEntry[];
  nextLogId: number;
  dialog: Dialog | null;
  notice: { id: number; text: string; vibrate?: number[] } | null;
}

export type Action =
  | { type: 'new'; seed: number }
  | { type: 'tap'; region: RegionId }
  | { type: 'mode'; mode: Mode }
  | { type: 'cycleAmount' }
  | { type: 'endTurn' }
  | { type: 'closeDialog' };
