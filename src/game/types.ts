export type FactionId = 'R' | 'GBR' | 'AUT' | 'PRU' | 'RUS' | 'ESP' | 'OTT' | 'SWE' | 'POR' | 'BOU' | 'POL' | 'NEU' | 'MOS' | 'ENG' | 'BRA' | 'DNK' | 'NLD' | 'SXN';

export type RegionId =
  | 'ltg'
  | 'bct'
  | 'erm'
  | 'gum'
  | 'obl'
  | 'usl'
  | 'glz'
  | 'nmk'
  | 'klb'
  | 'klv'
  | 'ans'
  | 'lie'
  | 'lmb'
  | 'nan'
  | 'hdm'
  | 'old'
  | 'brw'
  | 'lpz'
  | 'inn'
  | 'fbg'
  | 'svy'
  | 'nic'
  | 'bgm'
  | 'prm'
  | 'dlm'
  | 'mnr'
  | 'chk'
  | 'eli'
  | 'lub'
  | 'sdl'
  | 'sof'
  | 'thr'
  | 'ing'
  | 'ldg'
  | 'vyb'
  | 'zhi'
  | 'vin'
  | 'ter'
  | 'sta'
  | 'suc'
  | 'uzh'
  | 'sum'
  | 'nik'
  | 'hrs'
  | 'zap'
  | 'bgd'
  | 'ryz'
  | 'tve'
  | 'vgd'
  | 'sma'
  | 'gtl'
  | 'skn'
  | 'spo'
  | 'jmt'
  | 'hls'
  | 'nbt'
  | 'tav'
  | 'vas'
  | 'lap'
  | 'fra'
  | 'orl'
  | 'lim'
  | 'nmd'
  | 'pic'
  | 'art'
  | 'loi'
  | 'poi'
  | 'lan'
  | 'tls'
  | 'rou'
  | 'rge'
  | 'prv'
  | 'cor'
  | 'lyo'
  | 'dau'
  | 'bre'
  | 'gui'
  | 'gsc'
  | 'blg'
  | 'lux'
  | 'rhl'
  | 'pfz'
  | 'als'
  | 'lor'
  | 'shm'
  | 'bur'
  | 'frc'
  | 'pie'
  | 'gen'
  | 'sar'
  | 'spa'
  | 'man'
  | 'ocs'
  | 'leo'
  | 'nav'
  | 'ext'
  | 'val'
  | 'and'
  | 'grn'
  | 'cat'
  | 'ara'
  | 'gal'
  | 'asu'
  | 'por'
  | 'opo'
  | 'ale'
  | 'gbr'
  | 'wsx'
  | 'mid'
  | 'ean'
  | 'nen'
  | 'yrk'
  | 'wls'
  | 'sco'
  | 'abe'
  | 'hig'
  | 'irl'
  | 'uls'
  | 'mlt'
  | 'mun'
  | 'ned'
  | 'nbr'
  | 'fri'
  | 'wes'
  | 'hes'
  | 'thu'
  | 'bad'
  | 'wur'
  | 'osw'
  | 'han'
  | 'brm'
  | 'lun'
  | 'mec'
  | 'bav'
  | 'aug'
  | 'obp'
  | 'frk'
  | 'sax'
  | 'luz'
  | 'swi'
  | 'grb'
  | 'gva'
  | 'bsl'
  | 'zur'
  | 'ita'
  | 'mtu'
  | 'bol'
  | 'ven'
  | 'flo'
  | 'pis'
  | 'sie'
  | 'rom'
  | 'anc'
  | 'nap'
  | 'apu'
  | 'cal'
  | 'sic'
  | 'den'
  | 'jut'
  | 'grl'
  | 'sch'
  | 'hol'
  | 'nor'
  | 'opl'
  | 'ber'
  | 'tro'
  | 'nno'
  | 'ice'
  | 'swe'
  | 'got'
  | 'sve'
  | 'nrl'
  | 'fin'
  | 'hel'
  | 'sav'
  | 'oul'
  | 'pru'
  | 'brb'
  | 'mgd'
  | 'enk'
  | 'pom'
  | 'sil'
  | 'wpr'
  | 'epr'
  | 'ppl'
  | 'plo'
  | 'kal'
  | 'poz'
  | 'bia'
  | 'aut'
  | 'oen'
  | 'sty'
  | 'tir'
  | 'slz'
  | 'boh'
  | 'prg'
  | 'mor'
  | 'hun'
  | 'zad'
  | 'gyr'
  | 'zat'
  | 'ban'
  | 'svk'
  | 'tra'
  | 'ill'
  | 'ist'
  | 'cro'
  | 'slv'
  | 'apo'
  | 'apl'
  | 'ega'
  | 'buk'
  | 'ost'
  | 'kur'
  | 'est'
  | 'drp'
  | 'lit'
  | 'zmu'
  | 'bel'
  | 'grd'
  | 'pol'
  | 'vit'
  | 'mog'
  | 'ukr'
  | 'prl'
  | 'vln'
  | 'pod'
  | 'lev'
  | 'chg'
  | 'slo'
  | 'stb'
  | 'nov'
  | 'kry'
  | 'ekt'
  | 'rus'
  | 'smo'
  | 'std'
  | 'yar'
  | 'vla'
  | 'krs'
  | 'tul'
  | 'tam'
  | 'vrn'
  | 'spb'
  | 'psk'
  | 'nvg'
  | 'olo'
  | 'arh'
  | 'kol'
  | 'vlg'
  | 'vol'
  | 'vya'
  | 'niz'
  | 'srt'
  | 'sim'
  | 'ast'
  | 'don'
  | 'azv'
  | 'kub'
  | 'stv'
  | 'kab'
  | 'dag'
  | 'gru'
  | 'ura'
  | 'orb'
  | 'sib'
  | 'gre'
  | 'sal'
  | 'att'
  | 'pel'
  | 'krt'
  | 'bul'
  | 'rum'
  | 'dob'
  | 'ser'
  | 'kos'
  | 'mac'
  | 'bos'
  | 'hrz'
  | 'alb'
  | 'mng'
  | 'wal'
  | 'olt'
  | 'mol'
  | 'bes'
  | 'ott'
  | 'brs'
  | 'izm'
  | 'ana'
  | 'krm'
  | 'trb'
  | 'arm'
  | 'diy'
  | 'mes'
  | 'mos'
  | 'bsr'
  | 'has'
  | 'egy'
  | 'meg'
  | 'ueg'
  | 'lib'
  | 'sin'
  | 'pal'
  | 'syr'
  | 'hej';

export type UnionId = 'warsaw' | 'rhine' | 'italy';

/** europe — вся Европа 1803 года; seven — Семилетняя война, 1756–1763; north — Северная война и война за испанское наследство, 1700–1721; thirty — Тридцатилетняя война и Потоп, 1618–1660; egypt — Египетский поход 1798 года. */
export type ScenarioId = 'europe' | 'seven' | 'north' | 'thirty' | 'egypt';

/** Государства эпохи: провинции, хозяин по праву (home) и название. */
export type States = Record<string, { name: string; home: FactionId; parts: RegionId[] }>;

export interface ScenarioInfo {
  name: string;
  /** Год и месяц первого хода. */
  year: number;
  month: number;
  /** Сколько месяцев в ходу, обычно один. */
  months?: number;
  /** Какая часть рекрутов из таблицы земель приходит за ход. */
  pace: number;
  states: States;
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
  /** Земли не обязательные: союз провозглашается и без них, а занятые Романом входят в него. */
  extra?: RegionId[];
  /** Земли союзников Романа тоже в счёт. */
  withAllies?: boolean;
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
/** Сколько рекрутов ставит одно нажатие. */
export type DeployStep = number | 'all';
export type MarchShare = 'all' | 'half' | 'third';
export type LogKind = 'turn' | 'good' | 'bad' | 'event' | 'plain';
export type Dialog = 'intro' | 'elba' | 'defeat' | 'victory' | 'story' | 'treaty';

export interface LogEntry {
  id: number;
  text: string;
  kind: LogKind;
}

/** Сторона в дипломатии: держава или малое государство (ключ из states.json). */
export type Side = string;
export type Relation = 'war' | 'peace' | 'ally';
export type OfferKind = 'peace' | 'ally' | 'passage';

/** Предложение живому игроку: ждёт ответа до следующего хода того, кто предложил. */
export interface Offer {
  id: number;
  kind: OfferKind;
  from: FactionId;
  to: FactionId;
  /** Мир с условием: какие земли адресат отдаёт. */
  demand?: RegionId[];
  /** Какие земли отправитель отдаёт: занятые возвращает, свои уступает. */
  give?: RegionId[];
  /** Мир сразу со всем альянсом адресата: вступит в силу, когда согласятся все живые игроки в нём. */
  all?: boolean;
  /** Общий номер у предложений одного такого мира. */
  pact?: number;
  /** Адресат уже согласился, ждут остальных. */
  agreed?: boolean;
  /** Ответ на чужое предложение своими условиями. */
  counter?: boolean;
  /** Мир на условиях истории: землю отдают тому, кому она досталась, даже если раньше была не его. */
  course?: true;
}

/** Линия снабжения армии: земли от склада до неё. Готовы первые `head` и все с `tail`; сошлись — дорога работает. */
export interface SupplyLine {
  path: RegionId[];
  head: number;
  tail: number;
  /** Дорога, по которой возят, пока строится новая. */
  old?: RegionId[];
  /** Линию перерезали: 1 — чинить ещё не начали, 2 — чинят со следующего хода. */
  cut?: 1 | 2;
  /** Проложена игроком: сама игра её не меняет, только чинит. */
  manual?: true;
}

/** Десант в море: вышел в один ход, высаживается в следующий. */
export interface Landing {
  id: number;
  owner: FactionId;
  from: RegionId;
  to: RegionId;
  troops: number;
  /** На каком ходу вышел в море. */
  turn: number;
  /** Морской путь, на котором он сейчас стоит. */
  sea: [RegionId, RegionId];
}

/** Условия мира: какие земли отдаёт другая сторона и какие — та, что предлагает. */
export interface Terms {
  demand: RegionId[];
  give: RegionId[];
}

export interface News {
  to: Side[];
  text: string;
  /** Началась война: кто её объявил (у коалиции — никто один) и какие стороны теперь воюют, нападающий первым. */
  war?: { by?: Side; pairs: [Side, Side][] };
}

export interface Notice {
  id: number;
  text: string;
  vibrate?: number[];
  /** Дипломатические новости: каждую видят только те, кого она касается. */
  news?: News[];
  /** Показано в прошлом действии: новые новости сюда не дописываем. */
  old?: boolean;
}

export interface GameState {
  /** Отношения пар сторон, ключ — `pair(a, b)`. Чего нет — мир. */
  relations: Record<string, 'war' | 'ally'>;
  /** Земли нейтральных стран, отбитые у захватчика, и кто их отбил: наберётся половина страны — она восстановится. */
  freed?: Partial<Record<RegionId, FactionId>>;
  /** Войны игроков: на каком ходу началась у пары сторон и какие земли были тогда у каждой. Нет записи — воюют с начала партии. */
  since?: Record<string, { turn: number; held?: Record<Side, RegionId[]> }>;
  /** Перемирия: на каком ходу снова можно объявить войну. */
  truces: Record<string, number>;
  /** Партия начата до дипломатии: все против людей, и силы компьютера прежние. */
  classic?: boolean;
  /** Армии союзников, которые стоят в чужих землях и обороняют их вместе с хозяином. */
  guests: Partial<Record<RegionId, Partial<Record<FactionId, number>>>>;
  /** Кому разрешён проход: «гость>хозяин». Союзники ходят друг через друга и так. */
  passages: string[];
  /** Общая атака на просматриваемую землю: какие свои земли в ней не участвуют. */
  aside: RegionId[];
  /** Поход из нескольких провинций: какие земли уже отмечены. Нет — переключатель выключен. */
  party?: RegionId[];
  /** Приказ атаке на этот ход: биться до конца. Нет — отойти, если землю не взять. */
  press?: boolean;
  /** Земли, отданные союзнику на время: кто отдал и кому. Рекруты идут новому хозяину, отдавший может вернуть их. */
  lent?: Partial<Record<RegionId, { from: FactionId; to: FactionId }>>;
  /** Земли с приказом стоять насмерть и кто его отдал. Без приказа разбитая армия отступает. */
  stand?: Partial<Record<RegionId, FactionId>>;
  /** Неполный отряд рекрутов, который копится до следующего хода: доли от земель с малым набором. */
  carry?: Partial<Record<FactionId, number>>;
  /** Линии снабжения, ключ — «держава>земля». Чего нет — самая короткая дорога, уже готовая. */
  supply?: Record<string, SupplyLine>;
  /** Десанты в море: их видят все. */
  landings?: Landing[];
  offers: Offer[];
  nextOfferId: number;
  /** Отказы: на каком ходу и почему. */
  refusals: Record<string, { turn: number; why: string }>;
  scenario: ScenarioId;
  /** Земли, которые по договору получило малое государство, хотя раньше они были не его: Тироль у Баварии, Бельгия у Голландии. */
  granted?: Partial<Record<RegionId, Side>>;
  /** Почему история пошла другим путём. Нет — идёт как в учебнике, и боты её придерживаются. */
  astray?: string;
  /** Державы, за которые играют люди, по порядку ходов. Без Романа среди них им правит компьютер. */
  players: FactionId[];
  /** Чей сейчас ход: номер в players. */
  current: number;
  /** Игроки, потерявшие все земли. */
  out: FactionId[];
  /** Кто победил в игре на нескольких. */
  winner: FactionId | null;
  /** Все победители, если победил союз. */
  winners?: FactionId[];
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
  /** Сколько войск отправить из выбранных земель всего; нет — по `share`. Выбор сменился — забывается. */
  send?: number;
  /** Сколько рекрутов каждая земля уже дала в этом ходу: предел зависит от населения. */
  drafted?: Partial<Record<RegionId, number>>;
  selected: RegionId | null;
  viewed: RegionId | null;
  /** Версия расклада держав: по ней `migrate` понимает, что переносить. */
  rev?: number;
  /** Земли, взятые в этом ходу: до следующего хода отсюда никто не выходит. */
  arrived: RegionId[];
  /** Сколько войск вернулось в землю после отбитой атаки или пришло из другой земли: они отдыхают, остальные ходить могут. */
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
  notice: Notice | null;
}

export type Action =
  | { type: 'new'; seed: number; scenario?: ScenarioId; players?: FactionId[] }
  | { type: 'tap'; region: RegionId }
  /** Поставить рекрутов в свою землю: сколько — на ползунке. */
  | { type: 'recruit'; region: RegionId }
  /** Нажатие на пустое место: снять выбор армии и просмотр земли. */
  | { type: 'deselect' }
  | { type: 'mode'; mode: Mode }
  | { type: 'cycleAmount' }
  /** Какая часть армии идёт в поход. */
  | { type: 'share'; share: MarchShare }
  /** Ползунок: сколько рекрутов поставить или сколько войск отправить. */
  | { type: 'amount'; amount: DeployStep }
  | { type: 'endTurn' }
  | { type: 'declare' | 'ally' | 'break' | 'passage' | 'close'; side: Side }
  /** Мир; demand — какие ещё земли должна отдать та сторона, give — какие отдашь ей ты, all — сразу со всем её альянсом. */
  | { type: 'peace'; side: Side; demand?: RegionId[]; give?: RegionId[]; all?: boolean }
  /** Отдать свою землю союзнику на время и вернуть её. */
  | { type: 'lend'; region: RegionId; to: FactionId }
  | { type: 'reclaim'; region: RegionId }
  /** Приказ своей земле: стоять насмерть или отступить; повтор переключает обратно. */
  | { type: 'stand'; region: RegionId }
  /** Проложить линию снабжения к своей армии по этим землям; path: null — снова доверить её игре. */
  | { type: 'supply'; region: RegionId; path: RegionId[] | null }
  /** Общая атака: взять землю в удар или оставить в стороне; ударить по просматриваемой земле. */
  | { type: 'aside'; region: RegionId }
  | { type: 'assault' }
  /** Включить или выключить поход из нескольких провинций. */
  | { type: 'party' }
  /** Переключить приказ атаке: отойти или биться до конца. */
  | { type: 'press' }
  /** Десант: высадить сейчас или вернуть домой. */
  | { type: 'land' | 'recall'; landing: number }
  /** Ответ на предложение. Кто отвечает, проверяет сервер. */
  /** counter — отказ со своими условиями: что должен отдать тот, кто предлагал, и что получит он. */
  | { type: 'answer'; offer: number; accept: boolean; counter?: Terms }
  | { type: 'closeDialog' };
