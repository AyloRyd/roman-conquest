export type FactionId = 'R' | 'GBR' | 'AUT' | 'PRU' | 'RUS' | 'ESP' | 'OTT' | 'SWE' | 'POR' | 'NEU';

export type RegionId =
  | 'fra'
  | 'orl'
  | 'nmd'
  | 'pic'
  | 'loi'
  | 'lan'
  | 'prv'
  | 'lyo'
  | 'bre'
  | 'gui'
  | 'blg'
  | 'rhl'
  | 'als'
  | 'bur'
  | 'pie'
  | 'sar'
  | 'spa'
  | 'ocs'
  | 'ext'
  | 'val'
  | 'and'
  | 'cat'
  | 'ara'
  | 'gal'
  | 'por'
  | 'opo'
  | 'ale'
  | 'gbr'
  | 'wsx'
  | 'mid'
  | 'nen'
  | 'wls'
  | 'sco'
  | 'irl'
  | 'uls'
  | 'mun'
  | 'ned'
  | 'wes'
  | 'thu'
  | 'bad'
  | 'wur'
  | 'han'
  | 'mec'
  | 'bav'
  | 'frk'
  | 'sax'
  | 'swi'
  | 'ita'
  | 'ven'
  | 'flo'
  | 'rom'
  | 'nap'
  | 'apu'
  | 'cal'
  | 'sic'
  | 'den'
  | 'nor'
  | 'ber'
  | 'tro'
  | 'ice'
  | 'swe'
  | 'got'
  | 'sve'
  | 'nrl'
  | 'fin'
  | 'sav'
  | 'oul'
  | 'pru'
  | 'pom'
  | 'sil'
  | 'wpr'
  | 'epr'
  | 'ppl'
  | 'aut'
  | 'boh'
  | 'mor'
  | 'hun'
  | 'svk'
  | 'tra'
  | 'ill'
  | 'apo'
  | 'apl'
  | 'ega'
  | 'buk'
  | 'ost'
  | 'lit'
  | 'bel'
  | 'vit'
  | 'ukr'
  | 'lev'
  | 'slo'
  | 'nov'
  | 'rus'
  | 'spb'
  | 'arh'
  | 'vol'
  | 'don'
  | 'ura'
  | 'gre'
  | 'bul'
  | 'ser'
  | 'bos'
  | 'alb'
  | 'wal'
  | 'mol'
  | 'ott'
  | 'ana'
  | 'arm'
  | 'mes'
  | 'egy'
  | 'pal'
  | 'syr'
  | 'hej';

export type UnionId = 'warsaw' | 'rhine';

/** europe — вся Европа; egypt — Египетский поход 1798 года. */
export type ScenarioId = 'europe' | 'egypt';

export interface ScenarioInfo {
  name: string;
  /** Земли, в которых идёт игра; остальные — фон. */
  lands: RegionId[];
  /** Что надо взять для победы. */
  goals: RegionId[];
  ai: FactionId[];
  land: [RegionId, RegionId][];
  sea: [RegionId, RegionId][];
  /** Начальные армии, если отличаются от обычных. */
  start?: Partial<Record<RegionId, RegionState>>;
  /** Сколько ходов есть на победу. */
  turns?: number;
  /** Область карты, которую показываем в начале. */
  view: { x: number; y: number; w: number; h: number };
}

/** Сюжетная сцена: окно с текстом. */
export interface Story {
  title: string;
  text: string;
  button: string;
}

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
export type Dialog = 'intro' | 'elba' | 'defeat' | 'victory' | 'story';

export interface LogEntry {
  id: number;
  text: string;
  kind: LogKind;
}

export interface GameState {
  scenario: ScenarioId;
  /** Державы, за которые играют люди, по порядку ходов; первая всегда Роман. */
  players: FactionId[];
  /** Чей сейчас ход: номер в players. */
  current: number;
  /** Игроки, потерявшие все земли. */
  out: FactionId[];
  /** Кто победил в игре на нескольких. */
  winner: FactionId | null;
  /** Сюжетные сцены, которые уже случились. */
  flags: string[];
  /** Сюжетные окна в очереди: первое показано. */
  stories: Story[];
  /** Чем кончилась партия, для текста финала. */
  ending: string | null;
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
  /** Версия расклада держав: по ней `migrate` понимает, что переносить. */
  rev?: number;
  /** Земли, куда в этом ходу пришли войска: до следующего хода отсюда никто не выходит. */
  arrived: RegionId[];
  /** Сколько войск вернулось в землю после отбитой атаки: они отдыхают, остальные ходить могут. */
  tired: Partial<Record<RegionId, number>>;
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
  | { type: 'new'; seed: number; scenario?: ScenarioId; players?: FactionId[] }
  | { type: 'tap'; region: RegionId }
  /** Нажатие на пустое место: снять выбор армии и просмотр земли. */
  | { type: 'deselect' }
  | { type: 'mode'; mode: Mode }
  | { type: 'cycleAmount' }
  | { type: 'endTurn' }
  | { type: 'closeDialog' };
