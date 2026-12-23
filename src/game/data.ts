import statesJson from './states.json';
import type { FactionId, RegionId, RegionInfo, RegionState, ScenarioId, ScenarioInfo, UnionId, UnionInfo } from './types';

export const FACTIONS: Record<FactionId, { name: string; color: string; dark: string }> = {
  R: { name: 'Империя Романа', color: '#3d68d8', dark: '#1d3f9e' },
  GBR: { name: 'Британия', color: '#d0464d', dark: '#8e1f25' },
  AUT: { name: 'Австрия', color: '#e9c64f', dark: '#9c7c12' },
  PRU: { name: 'Пруссия', color: '#6a6a6a', dark: '#2e2e2e' },
  RUS: { name: 'Россия', color: '#43a06a', dark: '#1e6038' },
  ESP: { name: 'Испания', color: '#e88b3c', dark: '#9c4f10' },
  OTT: { name: 'Османы', color: '#8f58b5', dark: '#55276f' },
  NEU: { name: 'Нейтралы', color: '#cdbf99', dark: '#7d6e48' },
};

/** Фракции, которые ходят сами. */
export const AI_FACTIONS: FactionId[] = ['GBR', 'AUT', 'PRU', 'RUS', 'ESP', 'OTT'];

type Row = [RegionId, string, number, FactionId, number, [number, number]];

// земля, название, доход, владелец, войска, позиция кружка
const ROWS: Row[] = [
  ['fra', 'Франция', 2, 'R', 6, [288, 581]],
  ['nmd', 'Нормандия', 1, 'R', 1, [266, 502]],
  ['bre', 'Бретань', 1, 'R', 1, [217, 512]],
  ['gui', 'Гиень', 1, 'R', 1, [235, 608]],
  ['blg', 'Бельгия', 1, 'R', 2, [341, 482]],
  ['rhl', 'Рейнская область', 1, 'R', 2, [372, 499]],
  ['als', 'Эльзас-Лотарингия', 1, 'R', 2, [345, 528]],
  ['bur', 'Бургундия', 1, 'R', 1, [328, 559]],
  ['pie', 'Пьемонт', 1, 'R', 2, [371, 618]],
  ['spa', 'Кастилия', 1, 'ESP', 3, [148, 672]],
  ['and', 'Андалусия', 1, 'ESP', 2, [126, 743]],
  ['cat', 'Каталония', 1, 'ESP', 1, [251, 672]],
  ['ara', 'Арагон', 1, 'ESP', 1, [208, 687]],
  ['gal', 'Галисия', 1, 'ESP', 1, [111, 607]],
  ['por', 'Португалия', 2, 'GBR', 4, [66, 676]],
  ['gbr', 'Англия', 2, 'GBR', 7, [263, 420]],
  ['wls', 'Уэльс', 1, 'GBR', 2, [230, 417]],
  ['sco', 'Шотландия', 1, 'GBR', 2, [255, 320]],
  ['irl', 'Ирландия', 1, 'GBR', 2, [183, 375]],
  ['ned', 'Голландия', 2, 'NEU', 5, [346, 444]],
  ['wes', 'Вестфалия', 1, 'NEU', 2, [394, 480]],
  ['thu', 'Тюрингия', 1, 'NEU', 1, [428, 487]],
  ['bad', 'Баден', 1, 'NEU', 1, [387, 536]],
  ['wur', 'Вюртемберг', 1, 'NEU', 2, [402, 539]],
  ['han', 'Ганновер', 1, 'NEU', 3, [415, 443]],
  ['mec', 'Мекленбург', 1, 'NEU', 1, [451, 426]],
  ['bav', 'Бавария', 1, 'NEU', 3, [438, 542]],
  ['frk', 'Франкония', 1, 'NEU', 2, [420, 508]],
  ['sax', 'Саксония', 2, 'NEU', 4, [463, 479]],
  ['swi', 'Швейцария', 1, 'NEU', 4, [376, 582]],
  ['ita', 'Милан', 1, 'AUT', 2, [411, 619]],
  ['ven', 'Венеция', 1, 'AUT', 2, [440, 605]],
  ['flo', 'Флоренция', 1, 'AUT', 1, [420, 658]],
  ['rom', 'Рим', 1, 'NEU', 2, [448, 681]],
  ['nap', 'Неаполь', 2, 'NEU', 5, [496, 728]],
  ['den', 'Дания', 1, 'NEU', 3, [146, -213]],
  ['nor', 'Норвегия', 1, 'NEU', 2, [472, 185]],
  ['ice', 'Исландия', 0, 'NEU', 1, [176, 80]],
  ['swe', 'Швеция', 1, 'NEU', 4, [511, 222]],
  ['fin', 'Финляндия', 1, 'NEU', 3, [609, 169]],
  ['pru', 'Пруссия', 3, 'PRU', 11, [492, 420]],
  ['ppl', 'Прусская Польша', 2, 'PRU', 5, [557, 450]],
  ['aut', 'Австрия', 1, 'AUT', 4, [466, 569]],
  ['boh', 'Чехия', 1, 'AUT', 3, [494, 517]],
  ['hun', 'Венгрия', 1, 'AUT', 3, [583, 576]],
  ['ill', 'Иллирия', 1, 'AUT', 2, [502, 616]],
  ['apo', 'Австрийская Польша', 2, 'AUT', 5, [588, 480]],
  ['apl', 'Галиция', 2, 'AUT', 4, [611, 518]],
  ['buk', 'Буковина', 1, 'AUT', 1, [651, 553]],
  ['ost', 'Остзейский край', 2, 'RUS', 5, [628, 322]],
  ['lit', 'Литва', 2, 'RUS', 5, [606, 390]],
  ['bel', 'Белоруссия', 2, 'RUS', 6, [672, 428]],
  ['ukr', 'Малороссия', 3, 'RUS', 7, [745, 512]],
  ['rus', 'Россия', 4, 'RUS', 16, [845, 300]],
  ['gre', 'Греция', 1, 'OTT', 1, [612, 759]],
  ['bul', 'Болгария', 1, 'OTT', 1, [663, 669]],
  ['ser', 'Сербия', 1, 'OTT', 1, [589, 668]],
  ['bos', 'Босния', 1, 'OTT', 1, [531, 646]],
  ['alb', 'Албания', 1, 'OTT', 1, [567, 703]],
  ['wal', 'Валахия', 0, 'OTT', 1, [654, 626]],
  ['mol', 'Молдавия', 0, 'OTT', 1, [689, 574]],
  ['ott', 'Анатолия', 2, 'OTT', 7, [850, 722]],
  ['mes', 'Месопотамия', 1, 'OTT', 3, [1067, 814]],
  ['egy', 'Египет', 3, 'OTT', 7, [810, 962]],
  ['pal', 'Палестина', 2, 'OTT', 6, [888, 895]],
  ['syr', 'Сирия', 3, 'OTT', 8, [907, 813]],
  ['hej', 'Мекка и Медина', 2, 'OTT', 6, [1012, 1030]],
];

/**
 * Население провинций около 1800 года, в тысячах человек (оценки историков, округлённо).
 * Показывается игроку, чтобы было видно, откуда берутся рекруты.
 */
export const POPULATION: Record<RegionId, number> = {
  fra: 18_600, nmd: 2_200, bre: 2_200, gui: 2_000, blg: 3_000, rhl: 1_600, als: 1_600, bur: 1_900, pie: 3_000,
  spa: 4_100, and: 2_100, cat: 900, ara: 1_900, gal: 1_700, por: 3_000, gbr: 8_700, wls: 600, sco: 1_600, irl: 5_000, ned: 2_000,
  wes: 1_500, thu: 1_000, bad: 1_000, wur: 1_200, han: 900, mec: 400, bav: 2_200, frk: 1_100, sax: 2_000, swi: 1_700,
  ita: 3_600, ven: 2_000, flo: 1_100, rom: 2_000, nap: 6_500,
  den: 1_000, nor: 900, ice: 50, swe: 2_300, fin: 830,
  pru: 6_200, ppl: 2_500, aut: 4_500, boh: 4_600, hun: 8_500, ill: 1_500, apo: 1_500, apl: 3_000, buk: 200,
  ost: 1_200, lit: 1_800, bel: 2_500, ukr: 6_000, rus: 25_000,
  gre: 1_000, bul: 1_900, ser: 900, bos: 800, alb: 500, wal: 1_000, mol: 800, ott: 6_500, mes: 1_300,
  egy: 3_500, pal: 300, syr: 1_200, hej: 800,
};

export const REGION_IDS: RegionId[] = ROWS.map((r) => r[0]);

/** Государства 1800 года: провинции, хозяин по праву (home) и название. Хозяин на карте может быть другим — это оккупация. */
export const STATES = statesJson as Record<string, { name: string; home: FactionId; parts: RegionId[] }>;
export const STATE_OF = Object.fromEntries(
  Object.entries(STATES).flatMap(([state, info]) => info.parts.map((id) => [id, state])),
) as Record<RegionId, string>;
/** Земля занята чужими войсками: у неё есть законный хозяин, и это не тот, кто в ней стоит. */
export const occupied = (id: RegionId, owner: FactionId) => STATES[STATE_OF[id]].home !== owner;

export const REGIONS = Object.fromEntries(
  ROWS.map(([id, name, income, , , pos]) => [id, { name, income, pos }]),
) as unknown as Record<RegionId, RegionInfo>;

export const startingRegions = () =>
  Object.fromEntries(ROWS.map(([id, , , owner, troops]) => [id, { owner, troops }])) as Record<RegionId, RegionState>;

// сверено с выводом TOUCH из tools/map/build_regions.py
export const LAND_EDGES: [RegionId, RegionId][] = [
  ['fra', 'swi'],
  ['fra', 'blg'],
  ['fra', 'als'],
  ['fra', 'bur'],
  ['fra', 'pie'],
  ['fra', 'nmd'],
  ['fra', 'bre'],
  ['fra', 'gui'],
  ['fra', 'cat'],
  ['fra', 'ara'],
  ['ned', 'pru'],
  ['ned', 'han'],
  ['ned', 'blg'],
  ['ned', 'rhl'],
  ['ned', 'wes'],
  ['swi', 'ita'],
  ['swi', 'aut'],
  ['swi', 'als'],
  ['swi', 'bur'],
  ['swi', 'pie'],
  ['swi', 'bad'],
  ['spa', 'por'],
  ['spa', 'gui'],
  ['spa', 'ara'],
  ['spa', 'gal'],
  ['spa', 'and'],
  ['por', 'gal'],
  ['por', 'and'],
  ['gbr', 'sco'],
  ['gbr', 'wls'],
  ['ita', 'aut'],
  ['ita', 'pie'],
  ['ita', 'ven'],
  ['ita', 'flo'],
  ['ita', 'rom'],
  ['nap', 'rom'],
  ['den', 'swe'],
  ['den', 'han'],
  ['den', 'nor'],
  ['den', 'mec'],
  ['den', 'wes'],
  ['swe', 'pru'],
  ['swe', 'rus'],
  ['swe', 'nor'],
  ['swe', 'fin'],
  ['swe', 'mec'],
  ['pru', 'lit'],
  ['pru', 'ppl'],
  ['pru', 'apl'],
  ['pru', 'bav'],
  ['pru', 'sax'],
  ['pru', 'han'],
  ['pru', 'rhl'],
  ['pru', 'boh'],
  ['pru', 'mec'],
  ['pru', 'thu'],
  ['pru', 'wur'],
  ['pru', 'frk'],
  ['pru', 'wes'],
  ['aut', 'bav'],
  ['aut', 'ven'],
  ['aut', 'boh'],
  ['aut', 'ill'],
  ['aut', 'hun'],
  ['aut', 'wur'],
  ['aut', 'bad'],
  ['ukr', 'bel'],
  ['ukr', 'rus'],
  ['ukr', 'apl'],
  ['ukr', 'apo'],
  ['ukr', 'mol'],
  ['ost', 'lit'],
  ['ost', 'bel'],
  ['ost', 'rus'],
  ['lit', 'bel'],
  ['lit', 'ppl'],
  ['bel', 'rus'],
  ['bel', 'ppl'],
  ['bel', 'apo'],
  ['rus', 'ott'],
  ['rus', 'nor'],
  ['rus', 'fin'],
  ['egy', 'pal'],
  ['ott', 'syr'],
  ['ott', 'bul'],
  ['ott', 'mes'],
  ['ppl', 'apl'],
  ['ppl', 'apo'],
  ['apl', 'apo'],
  ['apl', 'boh'],
  ['apl', 'hun'],
  ['apl', 'buk'],
  ['apl', 'mol'],
  ['bav', 'boh'],
  ['bav', 'wur'],
  ['bav', 'frk'],
  ['sax', 'boh'],
  ['sax', 'thu'],
  ['sax', 'frk'],
  ['sax', 'wes'],
  ['han', 'mec'],
  ['han', 'thu'],
  ['han', 'wes'],
  ['pal', 'syr'],
  ['pal', 'hej'],
  ['syr', 'mes'],
  ['blg', 'rhl'],
  ['blg', 'als'],
  ['rhl', 'als'],
  ['rhl', 'bad'],
  ['rhl', 'wes'],
  ['als', 'bur'],
  ['als', 'bad'],
  ['pie', 'flo'],
  ['nmd', 'bre'],
  ['gui', 'ara'],
  ['ven', 'ill'],
  ['flo', 'rom'],
  ['boh', 'hun'],
  ['ill', 'hun'],
  ['ill', 'bos'],
  ['ill', 'ser'],
  ['hun', 'buk'],
  ['hun', 'ser'],
  ['hun', 'wal'],
  ['hun', 'mol'],
  ['buk', 'mol'],
  ['gre', 'alb'],
  ['gre', 'ser'],
  ['gre', 'bul'],
  ['bos', 'alb'],
  ['bos', 'ser'],
  ['alb', 'ser'],
  ['ser', 'wal'],
  ['ser', 'bul'],
  ['wal', 'mol'],
  ['wal', 'bul'],
  ['mol', 'bul'],
  ['cat', 'ara'],
  ['ara', 'and'],
  ['nor', 'fin'],
  ['mec', 'wes'],
  ['thu', 'frk'],
  ['thu', 'wes'],
  ['wur', 'bad'],
  ['wur', 'frk'],
  ['bad', 'frk'],
  ['bad', 'wes'],
  ['frk', 'wes'],
];

export const SEA_EDGES: [RegionId, RegionId][] = [
  ['fra', 'gbr'],
  ['por', 'gbr'],
  ['gbr', 'ned'],
  ['gbr', 'den'],
  ['gbr', 'han'],
  ['ice', 'sco'],
  ['irl', 'wls'],
  ['irl', 'sco'],
  ['ice', 'nor'],
  ['swe', 'ost'],
  ['swe', 'pru'],
  ['ott', 'ukr'],
  ['ott', 'gre'],
  ['cat', 'pie'],
  ['nap', 'alb'],
  ['nap', 'egy'],
  ['gre', 'egy'],
  ['egy', 'hej'],
];

/** Союзы: возьми все их земли — и они провозглашаются сами. */
export const UNIONS: Record<UnionId, UnionInfo> = {
  warsaw: { name: 'Варшавское герцогство', parts: ['ppl', 'apo'], bonus: 3 },
  rhine: { name: 'Рейнский союз', parts: ['wes', 'thu', 'bad', 'wur', 'han', 'mec', 'bav', 'frk', 'sax'], bonus: 7 },
};
export const UNION_IDS = Object.keys(UNIONS) as UnionId[];

export const neighborMap = (edges: [RegionId, RegionId][]) => {
  const map = Object.fromEntries(REGION_IDS.map((id) => [id, [] as RegionId[]])) as Record<RegionId, RegionId[]>;
  for (const [a, b] of edges) {
    map[a].push(b);
    map[b].push(a);
  }
  return map;
};
export const NEIGHBORS = neighborMap([...LAND_EDGES, ...SEA_EDGES]);

export const CAPITAL: RegionId = 'fra';
/** Столицы держав: туда уходят нераспределённые рекруты. */
export const CAPITALS: Partial<Record<FactionId, RegionId>> = {
  R: 'fra',
  GBR: 'gbr',
  AUT: 'aut',
  PRU: 'pru',
  RUS: 'rus',
  ESP: 'spa',
  OTT: 'ott',
};
/** За кого можно играть в каждом сценарии. */
export const PLAYABLE: Record<ScenarioId, FactionId[]> = {
  europe: ['R', 'GBR', 'AUT', 'PRU', 'RUS', 'ESP', 'OTT'],
  egypt: ['R', 'OTT'],
};

/** Земли Египетского похода: Тулон (Франция), Египет, Палестина, Сирия, Мекка с Мединой и остальная Османская империя. */
const EAST: RegionId[] = ['fra', 'egy', 'pal', 'syr', 'hej', 'ott'];

export const SCENARIOS: Record<ScenarioId, ScenarioInfo> = {
  europe: {
    name: 'Завоевание Европы',
    lands: REGION_IDS,
    goals: REGION_IDS,
    ai: AI_FACTIONS,
    land: LAND_EDGES,
    sea: SEA_EDGES,
    view: { x: 20, y: 80, w: 960, h: 960 },
  },
  egypt: {
    name: 'Египетский поход',
    lands: EAST,
    goals: ['egy', 'pal', 'syr'],
    ai: ['OTT'],
    land: LAND_EDGES.filter(([a, b]) => EAST.includes(a) && EAST.includes(b)),
    // из Тулона в Египет — пока у Романа есть флот; из Египта по Красному морю — в Хиджаз
    sea: [['fra', 'egy'], ['egy', 'hej']],
    start: {
      fra: { owner: 'R', troops: 22 },
      egy: { owner: 'OTT', troops: 15 },
      pal: { owner: 'OTT', troops: 12 },
      syr: { owner: 'OTT', troops: 22 },
      ott: { owner: 'OTT', troops: 20 },
    },
    turns: 14,
    view: { x: 250, y: 500, w: 850, h: 600 },
  },
};
export const SCENARIO_NEIGHBORS = Object.fromEntries(
  Object.entries(SCENARIOS).map(([id, info]) => [id, neighborMap([...info.land, ...info.sea])]),
) as Record<ScenarioId, Record<RegionId, RegionId[]>>;
export const SEASONS = ['🌸 Весна', '☀️ Лето', '🍂 Осень', '❄️ Зима'];

/** Все числа баланса в одном месте. */
export const BALANCE = {
  baseIncome: 4,
  attackBonus: 1.3,
  defenseBonus: 1.15,
  capitalBonus: 1.35,
  defenderEdge: 1.15,
  casualties: 0.6,
  retreatShare: 0.2,
  winterLoss: 0.35,
  eventChance: 0.35,
  coalitionEvery: 6,
  /** За чужое государство, взятое целиком: столько рекрутов за каждую его провинцию. */
  stateBonus: 3,
  /** Нейтральная земля получает +1 войско раз в столько ходов (земель много — растут медленно). */
  neutralEvery: 4,
  coalitionTroops: 2,
  aiIncome: 0.5,
  aiAttackChance: 0.35,
  aiAttackRatio: 1.5,
  aiCapitalRatio: 1.8,
  supplyLimit: 22,
  starvation: 0.25,
  elbaTroops: 15,
  /** Египетский поход */
  egyptBase: 2,
  /** Подкрепления из Франции, пока флот цел. */
  egyptConvoy: 4,
  /** Переход через Синай: часть армии гибнет в пустыне. */
  sinaiLoss: 0.2,
  pyramidsTroops: 5,
  jaffaPlague: 0.3,
  /** Акра — крепость: как Париж. */
  acreBonus: 1.8,
  /** Османы в Египте осторожнее европейских армий. */
  egyptAiAttackChance: 0.3,
  landingTurn: 7,
  landingTroops: 12,
};
