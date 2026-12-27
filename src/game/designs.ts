import type { FactionId, RegionId, ScenarioId, Side } from './types';

/**
 * Чего державы хотят от соседей: за что они в самом деле воевали и что требовали на переговорах. Первым идёт самое желанное.
 * У кого земля сейчас, неважно: просят её у того, кто её держит.
 */
type Designs = Partial<Record<FactionId, RegionId[]>>;

/** Споры, которые тянулись из века в век. */
const ALWAYS: Designs = {
  // Силезия у Пруссии, Венгрия с Белградом у турок, Нидерланды и Ломбардия у Франции
  AUT: ['sil', 'usl', 'glz', 'blg', 'lux', 'lmb', 'ita', 'mtu', 'hun', 'ban', 'zad', 'tra', 'slv', 'ser', 'bos', 'olt', 'hrz', 'wal', 'fbg', 'als'],
  // Силезия и Богемия у Австрии, польское взморье, Померания у шведов, Клеве на Рейне
  PRU: ['sil', 'usl', 'glz', 'boh', 'prg', 'mor', 'wpr', 'erm', 'poz', 'spo', 'klv', 'kur', 'zmu', 'luz'],
  BRA: ['wpr', 'erm', 'spo', 'pom', 'klb', 'mgd', 'sil', 'usl', 'poz', 'klv'],
  // Черноморье и Дунай у турок, Финляндия у шведов, Галиция у Австрии
  RUS: ['mol', 'bes', 'nov', 'hrs', 'kry', 'azv', 'vyb', 'sav', 'fin', 'hel', 'tav', 'ter', 'ega', 'bia', 'epr', 'gum', 'lit', 'bel', 'wal', 'gru', 'arm'],
  MOS: ['ing', 'spb', 'vyb', 'ldg', 'drp', 'est', 'ost', 'smo', 'std', 'chg', 'ukr', 'prl', 'lev', 'azv', 'vit', 'mog', 'sav'],
  // Венгрия у Австрии, Крым и Азов у России, Подолье у Польши, Крит и Морея у Венеции
  OTT: ['hun', 'ban', 'zad', 'tra', 'slv', 'cro', 'buk', 'azv', 'kry', 'hrs', 'nov', 'nik', 'pod', 'vin', 'bes', 'pel', 'krt', 'dlm', 'gru', 'egy'],
  ESP: ['rou', 'opo', 'ale', 'mnr', 'sar', 'sic', 'nap', 'blg', 'frc'],
  POR: ['gal', 'ext'],
  // Франции мешают Рейн и Пиренеи
  BOU: ['als', 'lor', 'nan', 'art', 'blg', 'lux', 'rou', 'frc', 'klv', 'rhl', 'svy', 'nic', 'mnr', 'cat'],
  // Итальянские границы Кампо-Формио, Тильзит, Иллирийские провинции
  R: ['ven', 'ist', 'dlm', 'ill', 'tir', 'enk', 'mgd', 'ans', 'ppl', 'poz', 'kal', 'plo', 'mlt', 'apo', 'cat', 'nav', 'ara', 'opo', 'spo', 'egy', 'lit'],
  // Устье Шельды и морские ключи
  GBR: ['blg', 'lie', 'nbr', 'mnr', 'mlt', 'egy', 'han', 'cor'],
  ENG: ['mnr', 'art', 'blg', 'nmd', 'pic', 'gsc'],
  SWE: ['ing', 'spb', 'vyb', 'est', 'drp', 'ost', 'pom', 'klb', 'spo', 'brm', 'skn', 'jmt', 'gtl', 'nor', 'opl', 'tro', 'kur', 'wpr'],
  DNK: ['skn', 'gtl', 'jmt', 'got', 'brm', 'sch', 'spo'],
  POL: ['sil', 'usl', 'smo', 'std', 'chg', 'ukr', 'prl', 'lev', 'ost', 'drp', 'est', 'wpr', 'poz', 'epr', 'mol', 'spo'],
  NLD: ['nbr', 'blg', 'lmb', 'art', 'klv'],
  SXN: ['luz', 'ost', 'drp', 'mgd', 'sil', 'boh'],
};
/** Что было важнее именно тогда: идёт впереди вековых споров. */
const THEN: Partial<Record<ScenarioId, Designs>> = {
  seven: { RUS: ['epr', 'gum', 'obl'], SWE: ['pom', 'klb'], GBR: ['mnr', 'cor'], BOU: ['blg', 'klv', 'mnr'], POL: ['epr', 'sil'] },
  thirty: { AUT: ['boh', 'prg', 'mor', 'sil', 'usl', 'luz', 'hun', 'gyr'], SWE: ['pom', 'spo', 'ost', 'drp', 'brm', 'ltg'], OTT: ['gyr', 'svk', 'krt', 'pod'], ESP: ['nbr', 'ned', 'fri', 'pic', 'bur'], BOU: ['als', 'art', 'rou', 'lor'] },
  north: { AUT: ['ita', 'nap', 'apu', 'cal', 'blg', 'lux', 'als', 'ban', 'ser'], ESP: ['cat', 'ara', 'val', 'sic', 'sar', 'ita', 'nap'], ENG: ['mnr'], SXN: ['ost', 'drp'], NLD: ['blg', 'lmb', 'art'], POL: ['ost', 'drp'] },
};

/** Завоевания Франции после 1789 года и кто получит их, если вернуть прежнюю границу. Бельгия и Рейн достаются тому, кто их просит, а нет — соседу. */
export const SINCE_1789: Partial<Record<RegionId, Side>> = {
  blg: 'NED', lie: 'NED', lmb: 'NED', lux: 'NED', rhl: 'BAV', pfz: 'BAV', klv: 'PRU', svy: 'SAR', nic: 'SAR', pie: 'SAR', gen: 'SAR',
};
/** Кому из них земля отошла бы раньше других: прежний хозяин или тот, кто её получил на Венском конгрессе. */
const HEIRS_1789: Partial<Record<RegionId, FactionId[]>> = { blg: ['AUT'], lmb: ['AUT'], lux: ['AUT'], klv: ['PRU'], rhl: ['PRU'] };

/** Земли, на которые метит держава, по порядку. */
export const designsOf = (era: ScenarioId, f: Side): RegionId[] => [...new Set([...(THEN[era]?.[f as FactionId] ?? []), ...(ALWAYS[f as FactionId] ?? [])])];
/** Чего лагерь хочет от стороны from сверх занятого ею в этой войне. От Франции времён Романа все хотят границ 1789 года. */
export function wishes(era: ScenarioId, camp: Side[], from: Side): RegionId[] {
  const old = era === 'europe' && from === 'R' ? (Object.keys(SINCE_1789) as RegionId[]) : [];
  // каждый сначала называет главное: списки союзников идут вперемежку
  const lists = camp.map((x) => designsOf(era, x));
  const mixed = Array.from({ length: Math.max(0, ...lists.map((x) => x.length)) }, (_, i) => lists.flatMap((x) => x.slice(i, i + 1))).flat();
  return [...new Set([...old, ...mixed])];
}
/** Кто в лагере первый на эту землю; нет таких — undefined. */
export function claimant(era: ScenarioId, camp: Side[], from: Side, id: RegionId): Side | undefined {
  if (era === 'europe' && from === 'R' && id in SINCE_1789) return HEIRS_1789[id]?.find((x) => camp.includes(x));
  const rank = (x: Side) => designsOf(era, x).indexOf(id);
  return camp.filter((x) => rank(x) >= 0).sort((a, b) => rank(a) - rank(b))[0];
}
