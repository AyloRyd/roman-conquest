import { STATES, STATES_1756 } from '../game/data';
import { CHAPTERS } from '../game/chapters';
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
const early = pickers(CHAPTERS.thirty.states);
const DENMARK_1618: RegionId[] = [...DENMARK, 'skn', 'gtl'];
/** Края 1618 года: Чехия, Нидерланды и земли Речи Посполитой отдельно, потому что войны шли именно за них. */
const BALTIC_1618: Area = { name: 'Прибалтика', at: [640, 345], lands: ['est', 'ing', 'spb', 'drp', 'ost', 'ltg', 'kur'] };
const POLAND_1618: Area[] = [
  BALTIC_1618,
  { name: 'Литва и Беларусь', at: [660, 410], lands: ['lit', 'zmu', 'bia', 'grd', 'bel', 'vit', 'mog', 'pol', 'smo'] },
  { name: 'Украина', at: [735, 497], lands: ['ukr', 'prl', 'chk', 'eli', 'lev', 'bct', 'vln', 'zhi', 'pod', 'vin', 'ter', 'ekt', 'chg'] },
];
const RUSSIA_1618: Area[] = [
  { name: 'Поволжье и Урал', at: [935, 300], lands: ['vol', 'vya', 'niz', 'srt', 'sim', 'ast', 'ura', 'orb', 'sib'] },
  { name: 'Дон', at: [900, 480], lands: ['don', 'azv', 'vgd'] },
];
const FAR_1618: Area[] = [
  { name: 'Нидерланды', at: [345, 463], lands: early.of('NLD', 'SPN') },
  { name: 'Ломбардия', at: [400, 595], lands: early.of('LOM', 'MAN') },
  { name: 'Верхний Рейн', at: [366, 545], lands: early.of('VOR', 'CMT', 'LOR') },
];
const GROUPS_1618: Group[] = [
  { name: 'Франция', at: [287, 562], lands: early.of('BOU') },
  { name: 'Испания', at: [160, 690], lands: early.rest('ESP', { lands: ['sar'] }) },
  { name: 'Португалия', at: [78, 680], lands: early.of('PRT') },
  { name: 'Британия', at: [262, 405], lands: early.rest('ENG', ...ISLES) },
  ...ISLES,
  ...FAR_1618,
  { name: 'Швейцария', at: [381, 577], lands: early.of('HEL'), minor: true },
  { name: 'Германия', at: [420, 490], lands: [...early.of('PLZ', 'SXN', 'POM', 'BAV', 'SLZ', 'FRK', 'ANS', 'SWA', 'WUR', 'BAD', 'COL', 'LIE', 'MUN', 'HKA', 'HDA', 'BRW', 'VER', 'MGD', 'OLD', 'THU', 'MEC'), 'enk', 'klv'], minor: true },
  { name: 'Чехия', at: [500, 510], lands: early.of('CZE') },
  { name: 'Италия', at: [447, 680], lands: [...early.rest('VEN', { lands: ['krt'] }), ...early.of('SVY', 'GEN', 'PRM', 'GDT', 'PAP', 'NAP'), 'sar'], minor: true },
  { name: 'Дания', at: [431, 376], lands: DENMARK_1618 },
  { name: 'Норвегия', at: [432, 258], lands: early.rest('DNK', { lands: DENMARK_1618 }) },
  { name: 'Швеция', at: [518, 268], lands: early.rest('SWE', BALTIC_1618) },
  { name: 'Бранденбург', at: [482, 440], lands: early.rest('BRA', { lands: ['enk', 'klv'] }) },
  { name: 'Восточная Пруссия', at: [592, 402], lands: early.of('DPR') },
  { name: 'Австрия', at: [525, 565], lands: early.of('AUT') },
  { name: 'Трансильвания', at: [628, 585], lands: early.of('ERD') },
  { name: 'Польша', at: [585, 465], lands: early.rest('POL', ...POLAND_1618) },
  ...POLAND_1618,
  { name: 'Россия', at: [785, 318], lands: early.rest('MOS', ...POLAND_1618, ...RUSSIA_1618) },
  ...RUSSIA_1618,
  { name: 'Крым и Кубань', at: [800, 560], lands: early.of('KRI') },
  { name: 'Кавказ', at: [945, 590], lands: early.of('KAB', 'DAG', 'GEO') },
  { name: 'Балканы', at: [612, 668], lands: [...early.rest('OTT', ...RUSSIA_1618, ...OTTOMANS.slice(1)), 'krt'] },
  ...OTTOMANS.slice(1),
];
const late = pickers(CHAPTERS.north.states);
const RUSSIA_1700: Area[] = [
  { name: 'Украина', at: [775, 480], lands: [...late.of('COS', 'ZPR'), 'ukr', 'slo'] },
  { name: 'Поволжье и Урал', at: [935, 300], lands: ['vol', 'vya', 'niz', 'srt', 'sim', 'ast', 'ura', 'orb', 'sib'] },
  { name: 'Дон', at: [900, 480], lands: ['don', 'azv', 'vgd'] },
];
const SWEDEN_1700: Area[] = [
  { name: 'Шведская Прибалтика', at: [640, 345], lands: ['est', 'drp', 'ost', 'ing', 'spb'] },
  { name: 'Финляндия', at: [625, 235], lands: ['hel', 'fin', 'tav', 'vas', 'sav', 'oul', 'vyb'] },
];
const SPAIN_1700: Area[] = [
  { name: 'Минорка', at: [262, 735], lands: ['mnr'] },
  { name: 'Испанские Нидерланды', at: [345, 463], lands: late.of('SNL') },
  { name: 'Милан', at: [400, 595], lands: [...late.of('MIL'), 'mtu'] },
  { name: 'Неаполь и Сицилия', at: [500, 745], lands: late.of('NSS') },
];
const PRUSSIA_1700: Area = { name: 'Восточная Пруссия', at: [592, 402], lands: ['epr', 'gum', 'obl'] };
/** Края 1700 года: у Швеции полморя, у Испании — земли по всей Европе. */
const GROUPS_1700: Group[] = [
  { name: 'Франция', at: [287, 562], lands: late.of('BOU', 'LOR') },
  { name: 'Испания', at: [160, 690], lands: late.rest('ESP', ...SPAIN_1700) },
  ...SPAIN_1700,
  { name: 'Португалия', at: [78, 680], lands: late.of('POR') },
  { name: 'Британия', at: [262, 405], lands: [...late.rest('ENG', ...ISLES), ...late.of('SCT')] },
  ...ISLES,
  { name: 'Нидерланды', at: [362, 432], lands: late.of('NLD') },
  { name: 'Швейцария', at: [381, 577], lands: late.of('HEL'), minor: true },
  { name: 'Германия', at: [400, 500], lands: [...late.of('HAN', 'VOR', 'BRV', 'SXN', 'BAV', 'SLZ', 'FRK', 'ANS', 'SWA', 'WUR', 'BAD', 'PFA', 'COL', 'LIE', 'MUN', 'HKA', 'HDA', 'BRW', 'THU', 'MEC'), ...OLDENBURG, 'spo', 'enk', 'klv', 'klb'], minor: true },
  { name: 'Италия', at: [447, 680], lands: late.of('SVY', 'VEN', 'GEN', 'PRM', 'GDT', 'PAP').filter((id) => id !== 'pel'), minor: true },
  { name: 'Дания', at: [431, 376], lands: DENMARK },
  { name: 'Норвегия', at: [432, 258], lands: late.rest('DNK', { lands: [...DENMARK, ...OLDENBURG] }) },
  { name: 'Швеция', at: [518, 268], lands: late.rest('SWE', { lands: ['spo', 'pom'] }, ...SWEDEN_1700) },
  ...SWEDEN_1700,
  { name: 'Бранденбург', at: [505, 443], lands: [...late.rest('BRA', { lands: ['enk', 'klv', 'klb'] }, PRUSSIA_1700), 'pom'] },
  PRUSSIA_1700,
  { name: 'Австрия', at: [548, 562], lands: late.of('AUT') },
  { name: 'Речь Посполитая', at: [640, 450], lands: late.of('POL', 'KUR') },
  { name: 'Россия', at: [785, 318], lands: late.rest('MOS', ...RUSSIA_1700) },
  ...RUSSIA_1700,
  { name: 'Крым и Кубань', at: [800, 560], lands: late.of('KRI') },
  { name: 'Кавказ', at: [945, 590], lands: late.of('KAB', 'DAG', 'GEO') },
  { name: 'Балканы', at: [612, 668], lands: [...late.rest('OTT', ...OTTOMANS.slice(1)), 'pel'] },
  ...OTTOMANS.slice(1),
];
export const GROUPS: Record<Exclude<ScenarioId, 'egypt'>, Group[]> = { europe: GROUPS_1803, seven: GROUPS_1756, north: GROUPS_1700, thirty: GROUPS_1618 };
