import { STATES, STATES_1756 } from '../game/data';
import type { RegionId, ScenarioId, States } from '../game/types';

/** Большой край: издалека у всех его армий одна общая метка. */
export interface Group {
  name: string;
  /** Где стоит метка. */
  at: [number, number];
  lands: RegionId[];
  /** Край из мелких государств: их собственные армии издалека не видны, только войска держав. */
  minor?: true;
}

type Area = Omit<Group, 'minor'>;
/** Земли государств эпохи и остаток державы: всё, что не вошло в её отдельные края. */
const pickers = (states: States) => ({
  of: (...names: string[]) => names.flatMap((state) => states[state].parts),
  rest: (state: string, ...apart: Pick<Group, 'lands'>[]) => states[state].parts.filter((id) => !apart.some(({ lands }) => lands.includes(id))),
});

const RUSSIA: Area[] = [
  { name: 'Прибалтика и Беларусь', at: [645, 385], lands: ['est', 'drp', 'ost', 'kur', 'lit', 'zmu', 'bel', 'grd', 'pol', 'vit', 'mog'] },
  { name: 'Украина', at: [745, 497], lands: ['ukr', 'prl', 'chk', 'eli', 'vln', 'zhi', 'pod', 'vin', 'lev', 'chg', 'sum', 'slo', 'stb', 'nov', 'nik', 'hrs', 'kry', 'ekt', 'zap'] },
  { name: 'Поволжье и Урал', at: [935, 300], lands: ['vol', 'vya', 'niz', 'srt', 'sim', 'ast', 'ura', 'orb', 'sib'] },
  { name: 'Дон и Кавказ', at: [925, 545], lands: ['don', 'azv', 'vgd', 'kub', 'stv', 'kab', 'dag', 'gru'] },
];
const OTTOMANS: Area[] = [
  { name: 'Балканы', at: [612, 668], lands: ['bul', 'sof', 'rum', 'thr', 'dob', 'gre', 'sal', 'att', 'pel', 'krt', 'ser', 'kos', 'mac', 'bos', 'hrz', 'alb', 'mng', 'wal', 'olt', 'mol', 'bes'] },
  { name: 'Турция', at: [835, 728], lands: ['ott', 'brs', 'izm', 'ana', 'krm', 'trb', 'arm', 'diy'] },
  { name: 'Ближний Восток', at: [925, 838], lands: ['syr', 'pal', 'mes', 'mos', 'bsr', 'has', 'hej'] },
  { name: 'Египет', at: [808, 975], lands: ['egy', 'meg', 'ueg', 'lib', 'sin'] },
];
const ISLES: Area[] = [
  { name: 'Ирландия', at: [185, 367], lands: ['irl', 'uls', 'mun'] },
  { name: 'Мальта', at: [469, 840], lands: ['mlt'] },
];
const DENMARK: RegionId[] = ['den', 'jut', 'sch', 'hol'];
const OLDENBURG: RegionId[] = ['old'];

const { of, rest } = pickers(STATES);
/** Германские владения Пруссии. */
const ENCLAVES: RegionId[] = ['enk', 'ans'];
const GROUPS_1803: Group[] = [
  { name: 'Франция', at: [287, 562], lands: of('FRA') },
  { name: 'Испания', at: [160, 690], lands: of('ESP') },
  { name: 'Португалия', at: [78, 680], lands: of('POR') },
  { name: 'Британия', at: [262, 405], lands: rest('GBR', ...ISLES) },
  ...ISLES,
  { name: 'Швейцария', at: [381, 577], lands: of('SWI'), minor: true },
  { name: 'Германия', at: [408, 490], lands: [...of('NED', 'HAN', 'MEC', 'WES', 'THU', 'SAX', 'BAV', 'BAD', 'WUR'), 'spo', ...ENCLAVES], minor: true },
  { name: 'Италия', at: [447, 680], lands: of('CIS', 'TUS', 'PAP', 'NAP', 'SAR'), minor: true },
  { name: 'Дания', at: [431, 376], lands: DENMARK },
  { name: 'Норвегия', at: [432, 258], lands: rest('DEN', { lands: DENMARK }) },
  { name: 'Швеция', at: [518, 268], lands: rest('SWE', { lands: ['spo'] }) },
  { name: 'Пруссия', at: [527, 443], lands: rest('PRU', { lands: ENCLAVES }) },
  { name: 'Австрия', at: [548, 562], lands: of('AUT') },
  { name: 'Россия', at: [785, 318], lands: rest('RUS', ...RUSSIA) },
  ...RUSSIA,
  ...OTTOMANS,
];

const old = pickers(STATES_1756);
const CRIMEA = old.of('KRI');
/** Края 1756 года: те же места, но у других хозяев. */
const RUSSIA_1756: Area[] = [
  { name: 'Прибалтика', at: [640, 345], lands: ['est', 'drp', 'ost'] },
  { name: 'Украина', at: [775, 480], lands: ['ukr', 'prl', 'eli', 'lev', 'chg', 'sum', 'slo', 'bgd', 'stb', 'nik', 'ekt'] },
  { name: 'Поволжье и Урал', at: [935, 300], lands: ['vol', 'vya', 'niz', 'srt', 'sim', 'ast', 'ura', 'orb', 'sib'] },
  { name: 'Дон', at: [900, 480], lands: ['don', 'azv', 'vgd'] },
];
const FAR: Area[] = [
  { name: 'Минорка', at: [262, 735], lands: ['mnr'] },
  { name: 'Нидерланды', at: [345, 463], lands: ['blg', 'lmb', 'lux'] },
  { name: 'Ломбардия', at: [400, 595], lands: ['ita', 'mtu'] },
];
const GROUPS_1756: Group[] = [
  { name: 'Франция', at: [287, 562], lands: old.of('BOU', 'LOR') },
  { name: 'Испания', at: [160, 690], lands: old.of('ESP') },
  { name: 'Португалия', at: [78, 680], lands: old.of('POR') },
  { name: 'Британия', at: [262, 405], lands: old.rest('GBR', ...ISLES, ...FAR) },
  ...ISLES,
  ...FAR,
  { name: 'Швейцария', at: [381, 577], lands: old.of('HEL'), minor: true },
  { name: 'Германия', at: [400, 500], lands: [...old.of('HNV', 'UPR', 'VOR', 'SAX', 'BAV', 'SLZ', 'FRK', 'ANS', 'SWA', 'WUR', 'BAD', 'PFA', 'COL', 'LIE', 'MUN', 'HKA', 'HDA', 'BRW', 'THU', 'MEC'), ...OLDENBURG, 'spo', 'enk', 'klv'], minor: true },
  { name: 'Италия', at: [447, 680], lands: old.of('SAR', 'VEN', 'GEN', 'PRM', 'GDT', 'PAP', 'NAP'), minor: true },
  { name: 'Дания', at: [431, 376], lands: DENMARK },
  { name: 'Норвегия', at: [432, 258], lands: old.rest('DEN', { lands: [...DENMARK, ...OLDENBURG] }) },
  { name: 'Швеция', at: [518, 268], lands: old.rest('SWE', { lands: ['spo'] }) },
  { name: 'Пруссия', at: [505, 443], lands: old.rest('PRU', { lands: ['enk', 'klv', 'epr', 'gum', 'obl'] }) },
  { name: 'Восточная Пруссия', at: [592, 402], lands: ['epr', 'gum', 'obl'] },
  { name: 'Австрия', at: [548, 562], lands: old.rest('AUT', ...FAR) },
  { name: 'Речь Посполитая', at: [640, 450], lands: old.of('POL', 'KUR') },
  { name: 'Россия', at: [785, 318], lands: old.rest('RUS', ...RUSSIA_1756) },
  ...RUSSIA_1756,
  { name: 'Крым и Кубань', at: [800, 560], lands: CRIMEA },
  { name: 'Кавказ', at: [945, 590], lands: old.of('KAB', 'DAG', 'GEO') },
  { name: 'Балканы', at: [612, 668], lands: old.rest('OTT', ...OTTOMANS.slice(1)) },
  ...OTTOMANS.slice(1),
];
export const GROUPS: Record<Exclude<ScenarioId, 'egypt'>, Group[]> = { europe: GROUPS_1803, seven: GROUPS_1756, north: GROUPS_1756, thirty: GROUPS_1756 };
