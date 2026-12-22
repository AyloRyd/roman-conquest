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
  ['fra', 'Франция', 6, 'R', 14, [272, 572]],
  ['spa', 'Испания', 3, 'ESP', 8, [160, 690]],
  ['por', 'Португалия', 2, 'GBR', 4, [66, 676]],
  ['gbr', 'Британия', 5, 'GBR', 13, [250, 402]],
  ['ned', 'Голландия', 2, 'NEU', 5, [346, 444]],
  ['rhe', 'Германия', 2, 'NEU', 5, [392, 498]],
  ['han', 'Ганновер', 2, 'NEU', 4, [418, 440]],
  ['bav', 'Бавария', 2, 'NEU', 5, [440, 548]],
  ['sax', 'Саксония', 2, 'NEU', 4, [468, 488]],
  ['swi', 'Швейцария', 1, 'NEU', 4, [376, 582]],
  ['ita', 'Италия', 3, 'AUT', 7, [420, 640]],
  ['nap', 'Неаполь', 2, 'NEU', 5, [492, 738]],
  ['den', 'Дания-Норвегия', 2, 'NEU', 5, [398, 250]],
  ['swe', 'Швеция', 2, 'NEU', 7, [530, 215]],
  ['pru', 'Пруссия', 3, 'PRU', 11, [492, 420]],
  ['ppl', 'Прусская Польша', 2, 'PRU', 5, [535, 448]],
  ['aut', 'Австрия', 3, 'AUT', 12, [548, 572]],
  ['apo', 'Австрийская Польша', 2, 'AUT', 5, [588, 480]],
  ['apl', 'Галиция', 2, 'AUT', 5, [636, 526]],
  ['ost', 'Остзейский край', 2, 'RUS', 5, [628, 322]],
  ['lit', 'Литва', 2, 'RUS', 5, [606, 390]],
  ['bel', 'Белоруссия', 2, 'RUS', 6, [672, 428]],
  ['ukr', 'Малороссия', 3, 'RUS', 7, [745, 512]],
  ['rus', 'Россия', 4, 'RUS', 16, [845, 300]],
  ['bal', 'Балканы', 3, 'OTT', 7, [628, 665]],
  ['ott', 'Османы', 3, 'OTT', 10, [845, 725]],
  ['egy', 'Египет', 3, 'OTT', 7, [810, 962]],
  ['pal', 'Палестина', 2, 'OTT', 6, [888, 895]],
  ['syr', 'Сирия', 3, 'OTT', 8, [898, 800]],
  ['hej', 'Мекка и Медина', 2, 'OTT', 6, [1012, 1030]],
];

export const REGION_IDS: RegionId[] = ROWS.map((r) => r[0]);

export const REGIONS = Object.fromEntries(
  ROWS.map(([id, name, income, , , pos]) => [id, { name, income, pos }]),
) as unknown as Record<RegionId, RegionInfo>;

export const startingRegions = () =>
  Object.fromEntries(ROWS.map(([id, , , owner, troops]) => [id, { owner, troops }])) as Record<RegionId, RegionState>;

// сверено с выводом TOUCH из tools/map/build_regions.py
export const LAND_EDGES: [RegionId, RegionId][] = [
  ['fra', 'spa'],
  ['fra', 'ned'],
  ['fra', 'rhe'],
  ['fra', 'pru'],
  ['fra', 'swi'],
  ['fra', 'ita'],
  ['spa', 'por'],
  ['ned', 'rhe'],
  ['ned', 'pru'],
  ['ned', 'han'],
  ['rhe', 'swi'],
  ['rhe', 'pru'],
  ['rhe', 'aut'],
  ['rhe', 'bav'],
  ['rhe', 'sax'],
  ['rhe', 'han'],
  ['swi', 'ita'],
  ['swi', 'aut'],
  ['ita', 'aut'],
  ['ita', 'nap'],
  ['aut', 'pru'],
  ['aut', 'bav'],
  ['aut', 'sax'],
  ['aut', 'apl'],
  ['aut', 'bal'],
  ['den', 'swe'],
  ['den', 'han'],
  ['den', 'rhe'],
  ['swe', 'rus'],
  ['swe', 'rhe'],
  ['pru', 'lit'],
  ['pru', 'ppl'],
  ['pru', 'apl'],
  ['pru', 'bav'],
  ['pru', 'sax'],
  ['pru', 'han'],
  ['bav', 'sax'],
  ['ppl', 'apl'],
  ['ppl', 'apo'],
  ['ppl', 'lit'],
  ['ppl', 'bel'],
  ['pru', 'apo'],
  ['apo', 'apl'],
  ['apo', 'bel'],
  ['apo', 'ukr'],
  ['apl', 'ukr'],
  ['apl', 'bal'],
  ['lit', 'ost'],
  ['lit', 'bel'],
  ['ost', 'bel'],
  ['ost', 'rus'],
  ['bel', 'rus'],
  ['bel', 'ukr'],
  ['ukr', 'rus'],
  ['ukr', 'bal'],
  ['bal', 'ott'],
  ['ott', 'rus'],
  ['egy', 'pal'],
  ['pal', 'syr'],
  ['pal', 'ott'],
  ['syr', 'ott'],
  ['pal', 'hej'],
];

export const SEA_EDGES: [RegionId, RegionId][] = [
  ['fra', 'gbr'],
  ['por', 'gbr'],
  ['gbr', 'ned'],
  ['gbr', 'den'],
  ['nap', 'bal'],
  ['swe', 'ost'],
  ['swe', 'pru'],
  ['ott', 'ukr'],
  ['spa', 'ita'],
  ['gbr', 'han'],
  ['nap', 'egy'],
  ['bal', 'egy'],
  ['egy', 'hej'],
];

/** Союзы: возьми все их земли — и они провозглашаются сами. */
export const UNIONS: Record<UnionId, UnionInfo> = {
  warsaw: { name: 'Варшавское герцогство', parts: ['ppl', 'apo'], bonus: 3 },
  rhine: { name: 'Рейнский союз', parts: ['rhe', 'bav', 'sax', 'han'], bonus: 5 },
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
  coalitionTroops: 3,
  aiIncome: 0.5,
  aiAttackChance: 0.5,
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
