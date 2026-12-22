import type { FactionId, RegionId, RegionInfo, RegionState, UnionId, UnionInfo } from './types';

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
  ['egy', 'Египет', 3, 'OTT', 7, [818, 962]],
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
  ['ott', 'egy'],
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
];

/** Союзы: возьми все их земли — и они провозглашаются сами. */
export const UNIONS: Record<UnionId, UnionInfo> = {
  warsaw: { name: 'Варшавское герцогство', parts: ['ppl', 'apo'], bonus: 3 },
  rhine: { name: 'Рейнский союз', parts: ['rhe', 'bav', 'sax', 'han'], bonus: 5 },
};
export const UNION_IDS = Object.keys(UNIONS) as UnionId[];

export const NEIGHBORS = Object.fromEntries(REGION_IDS.map((id) => [id, [] as RegionId[]])) as Record<RegionId, RegionId[]>;
for (const [a, b] of [...LAND_EDGES, ...SEA_EDGES]) {
  NEIGHBORS[a].push(b);
  NEIGHBORS[b].push(a);
}

export const CAPITAL: RegionId = 'fra';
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
};
