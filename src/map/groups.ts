import { STATES } from '../game/data';
import type { RegionId } from '../game/types';

/** Большой край: издалека у всех его армий одна общая метка. */
export interface Group {
  name: string;
  /** Где стоит метка. */
  at: [number, number];
  lands: RegionId[];
  /** Край из мелких государств: их собственные армии издалека не видны, только войска держав. */
  minor?: true;
}

const of = (...states: string[]) => states.flatMap((state) => STATES[state].parts);
const RUSSIA: Omit<Group, 'minor'>[] = [
  { name: 'Прибалтика и Беларусь', at: [645, 385], lands: ['est', 'ost', 'kur', 'lit', 'zmu', 'bel', 'grd', 'pol', 'vit', 'mog'] },
  { name: 'Украина', at: [745, 497], lands: ['ukr', 'chk', 'eli', 'vln', 'zhi', 'pod', 'vin', 'lev', 'chg', 'sum', 'slo', 'stb', 'nov', 'nik', 'hrs', 'kry', 'ekt', 'zap'] },
  { name: 'Поволжье и Урал', at: [935, 300], lands: ['vol', 'vya', 'niz', 'srt', 'sim', 'ast', 'ura', 'orb', 'sib'] },
  { name: 'Дон и Кавказ', at: [925, 545], lands: ['don', 'vgd', 'kub', 'stv', 'kab', 'dag', 'gru'] },
];
const OTTOMANS: Omit<Group, 'minor'>[] = [
  { name: 'Балканы', at: [612, 668], lands: ['bul', 'sof', 'rum', 'thr', 'dob', 'gre', 'ser', 'kos', 'mac', 'bos', 'hrz', 'alb', 'mng', 'wal', 'olt', 'mol', 'bes'] },
  { name: 'Турция', at: [835, 728], lands: ['ott', 'brs', 'izm', 'ana', 'krm', 'trb', 'arm', 'diy'] },
  { name: 'Ближний Восток', at: [925, 838], lands: ['syr', 'pal', 'mes', 'mos', 'bsr', 'has', 'hej'] },
  { name: 'Египет', at: [808, 975], lands: ['egy', 'meg', 'ueg', 'lib', 'sin'] },
];
const ISLES: Omit<Group, 'minor'>[] = [
  { name: 'Ирландия', at: [185, 367], lands: ['irl', 'uls', 'mun'] },
  { name: 'Мальта', at: [469, 840], lands: ['mlt'] },
];
/** Остальные земли державы: всё, что не вошло в её отдельные края. */
const rest = (state: string, apart: Pick<Group, 'lands'>[]) => STATES[state].parts.filter((id) => !apart.some(({ lands }) => lands.includes(id)));

export const GROUPS: Group[] = [
  { name: 'Франция', at: [287, 562], lands: of('FRA') },
  { name: 'Испания', at: [160, 690], lands: of('ESP') },
  { name: 'Португалия', at: [78, 680], lands: of('POR') },
  { name: 'Британия', at: [262, 405], lands: rest('GBR', ISLES) },
  ...ISLES,
  { name: 'Голландия', at: [356, 446], lands: of('NED') },
  { name: 'Швейцария', at: [381, 577], lands: of('SWI'), minor: true },
  { name: 'Германия', at: [420, 500], lands: [...of('HAN', 'MEC', 'WES', 'THU', 'SAX', 'BAV', 'BAD', 'WUR'), 'spo'], minor: true },
  { name: 'Италия', at: [447, 680], lands: of('CIS', 'TUS', 'PAP', 'NAP', 'SAR'), minor: true },
  { name: 'Дания', at: [431, 376], lands: ['den', 'jut', 'sch', 'hol'] },
  { name: 'Норвегия', at: [432, 258], lands: rest('DEN', [{ lands: ['den', 'jut', 'sch', 'hol'] }]) },
  { name: 'Швеция', at: [518, 268], lands: rest('SWE', [{ lands: ['spo'] }]) },
  { name: 'Пруссия', at: [527, 443], lands: of('PRU') },
  { name: 'Австрия', at: [548, 562], lands: of('AUT') },
  { name: 'Россия', at: [785, 318], lands: rest('RUS', RUSSIA) },
  ...RUSSIA,
  ...OTTOMANS,
];
