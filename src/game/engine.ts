import { men, people } from './men';
import { BALANCE as B, POPULATION, CAPITAL, CAPITAL_CITY, CAPITALS, FACTIONS, PLAYABLE, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, START_COALITION, START_FRIENDS, OPEN_GERMANY, OPEN_TO, STATES, SCENARIOS, SEASONS, startingRegions, UNION_IDS, UNIONS, WINTER_LANDS, occupied, MONTHS } from './data';
import { EGYPT_EVENTS, EVENTS, FOREIGN_EVENTS, STORY, VICTORY_QUOTES } from './texts';
import { allied, allyAnswer, atWar, bloc, canPass, heir, defence, guestsIn, KIND, passageAnswer, passageKey, clash, europeWon, forbidden, landsOf, lendBar, termsAnswer, validDemand, validGive, lawful, livingSides, ownerOf, troopsOf, pair, refusalKey, relation, setRelation, sideName, sideOf, truceLeft, warCamps, welcome, claims, peaceAnswer, taker } from './diplomacy';
import type { Deed } from './diplomacy';
import { chapterOf } from './chapters';
import { EARLY, GRACE, LEAD, type History } from './course';
import { deviation, historyOf, holder, inForce, lawfulOwner, aimMet, onCourse, scheduled, stepOf, strengthOf, tasksOf, titled } from './history';
import { NAPOLEON, THIRD } from './napoleon';
import { at as turnAt, SEVEN_ALLIES, SEVEN_EVENTS, SEVEN_PASSAGES, SEVEN_WARS } from './seven';
import { breakLines, carryLine, cutOff, orderLine, type Pockets, pockets, refuge, resistance, tendLines, vigour } from './supply';
import type { Action, FactionId, GameState, Landing, LogKind, News, Notice, Offer, OfferKind, RegionId, RegionState, ScenarioId, Side, Terms, UnionId } from './types';

/** Копия простых данных. В партии только они: числа, строки, списки и таблицы, а structuredClone на них в разы медленнее. */
function clone<T>(x: T): T {
  if (typeof x !== 'object' || x === null) return x;
  if (Array.isArray(x)) return x.map(clone) as T;
  const out = {} as Record<string, unknown>;
  for (const key in x) out[key] = clone(x[key]);
  return out as T;
}
/** Копия партии, которую можно менять. */
function copy({ regions, ...rest }: GameState): GameState {
  const lands = {} as GameState['regions'];
  for (const id of REGION_IDS) {
    const { owner, troops } = regions[id];
    lands[id] = { owner, troops };
  }
  return { ...clone(rest), regions: lands };
}

/* ---------- чтение состояния ---------- */

export const scenario = (s: GameState) => SCENARIOS[s.scenario];
export const lands = (s: GameState) => scenario(s).lands;
/** Сколько месяцев прошло с января того года, когда начался сценарий. */
const calendar = (s: GameState) => scenario(s).month - 1 + (s.turn - 1) * (scenario(s).months ?? 1);
/** Какой сейчас сезон: 0 — весна, 3 — зима. */
export const seasonIndex = (s: GameState) => {
  return Math.floor(((calendar(s) + 10) % 12) / 3);
};
/** Месяц и год хода словами. */
export const monthAt = (s: GameState, turn: number) => {
  const at = { ...s, turn };
  return `${month(at).split(' ')[1].toLowerCase()} ${year(at)}`;
};
/** Какой сейчас месяц, со значком времени года. */
export const month = (s: GameState) => `${SEASONS[seasonIndex(s)].split(' ')[0]} ${MONTHS[calendar(s) % 12]}`;
/** Год на календаре: каждый сценарий начинается в своём году. */
export const year = (s: GameState) => {
  return scenario(s).year + Math.floor(calendar(s) / 12);
};
export const isWinter = (s: GameState) => seasonIndex(s) === 3;
/** Сколько рекрутов земля даёт за ход. */
export const yieldOf = (s: GameState, id: RegionId) => REGIONS[id].income * scenario(s).pace;
/** Земля, где сейчас русская зима. */
export const frozen = (s: GameState, id: RegionId) => isWinter(s) && WINTER_LANDS.includes(id);
export const ownedBy = (s: GameState, owner: string) => lands(s).filter((id) => s.regions[id].owner === owner);
/** Держава, которая сейчас ходит. */
export const me = (s: GameState): FactionId => s.players[s.current];
/** Столица Романа в этом сценарии. */
export const home = (s: GameState) => CAPITAL[s.scenario];
/** Столица державы в чужих руках. В Египте и в старых партиях последствий нет. */
export const capitalLost = (s: GameState, f: FactionId) => {
  const capital = CAPITALS[f];
  return s.scenario !== 'egypt' && !s.classic && !!capital && s.regions[capital].owner !== f && ownedBy(s, f).length > 0;
};
/** Державы, которыми правит компьютер. Романом — тоже, если за него никто не играет. */
const bots = (s: GameState): FactionId[] =>
  [...(s.scenario === 'europe' ? (['R'] as const) : []), ...scenario(s).ai].filter((f) => !s.players.includes(f));
/** Играет ли за державу человек, который ещё в игре. */
export const isHuman = (s: GameState, f: FactionId) => s.players.includes(f) && !s.out.includes(f);
export const multiplayer = (s: GameState) => s.players.length > 1;
/** В Египетском походе флот сожжён у Абукира — дороги домой нет. */
export const fleetLost = (s: GameState) => s.flags.includes('aboukir');

/** Соседи земли в текущем сценарии. */
export function neighbors(s: GameState, id: RegionId): RegionId[] {
  const all = SCENARIO_NEIGHBORS[s.scenario][id];
  // флот сожжён: из Тулона в Египет больше не доплыть (Красное море тут ни при чём)
  if (fleetLost(s) && id === home(s)) return all.filter((n) => n !== 'egy');
  if (fleetLost(s) && id === 'egy') return all.filter((n) => n !== home(s));
  return all;
}
/**
 * Куда армия державы f дойдёт из земли за один поход: соседи и земли через одну свою провинцию, а занятую в войне — если она граничит со своей незанятой.
 * Через свою землю только переходят к себе, к союзнику и к тому, кто пропускает: нападать нужно с самой границы. Для каждой цели — путь до неё.
 */
export function routes(s: GameState, from: RegionId, f: FactionId = s.regions[from].owner): Map<RegionId, RegionId[]> {
  const found = new Map<RegionId, RegionId[]>(neighbors(s, from).map((id) => [id, []]));
  if (s.scenario === 'egypt') return found;
  // земель много, а сторон мало: отношения с каждой смотрим один раз
  const known = new Map<Side, { own: boolean; open: boolean }>();
  const look = (id: RegionId) => {
    const side = sideOf(s, id);
    let host = known.get(side);
    if (!host) known.set(side, (host = { own: side === f, open: side === f || allied(s, f, side) || canPass(s, f, side) }));
    return host;
  };
  // занятую землю проскочить можно, только если она сама граничит со своей, незанятой: глубже в чужой стране идут по одной
  const quick = (id: RegionId) => !occupied(id, f, s.scenario) || neighbors(s, id).some((n) => s.regions[n].owner === f && !occupied(n, f, s.scenario));
  let wave = [...found.keys()].filter((id) => look(id).own && quick(id)).map((id) => [id]);
  const crossed = new Set<RegionId>([from, ...wave.flat()]);
  for (let step = 0; step < B.passageSteps && wave.length; step++) {
    const next: RegionId[][] = [];
    for (const path of wave)
      for (const id of neighbors(s, path[path.length - 1])) {
        if (crossed.has(id) || !look(id).open) continue;
        crossed.add(id);
        if (!found.has(id)) found.set(id, path);
        if (look(id).own) next.push([...path, id]);
      }
    wave = next;
  }
  return found;
}
/** Общая атака на просматриваемую вражескую землю: кто до неё достаёт и кто из них идёт. */
export function assault(s: GameState) {
  const to = s.viewed;
  if (s.mode !== 'march' || s.party || s.over || !to || !atWar(s, me(s), sideOf(s, to))) return null;
  // дальше двух шагов армии не ходят: остальные земли можно не проверять
  const close = new Set(neighbors(s, to).flatMap((id) => [id, ...neighbors(s, id)]));
  const near = lands(s).filter((id) => close.has(id) && canMarch(s, id) && routes(s, id, me(s)).has(to));
  // десанты, которые уже дошли до этого берега, бьют вместе с остальными
  const fleet = (s.landings ?? []).filter((l) => l.to === to && landingReady(s, l));
  return near.length || fleet.length ? { to, near, from: near.filter((id) => !s.aside.includes(id)), fleet } : null;
}
/** Поход из нескольких провинций: чьи армии отмечены и до каких земель достают все вместе. */
export function party(s: GameState) {
  const from = (s.party ?? []).filter((id) => canMarch(s, id));
  const [first, ...others] = from.map((id) => routes(s, id, me(s)));
  const goals = first ? [...first.keys()].filter((id) => atWar(s, me(s), sideOf(s, id)) && others.every((reach) => reach.has(id))) : [];
  return { from, goals };
}
/** Все морские пути туда и обратно. */
const SEA_WAYS = Object.fromEntries(Object.entries(SCENARIOS).map(([id, { sea }]) => [id, new Set(sea.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]))])) as Record<ScenarioId, Set<string>>;
/** Морской отрезок на пути армии: через него напасть можно только десантом. */
export function crossing(s: GameState, from: RegionId, to: RegionId, f: FactionId = me(s), way?: RegionId[]): [RegionId, RegionId] | null {
  // к соседу идут напрямую, путь искать не нужно
  const path = [from, ...(way ?? (neighbors(s, from).includes(to) ? [] : (routes(s, from, f).get(to) ?? []))), to];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    if (SEA_WAYS[s.scenario].has(`${a}>${b}`)) return [a, b];
  }
  return null;
}
/** Десант ходящего игрока вышел в прошлый ход и может высаживаться. */
export const landingReady = (s: GameState, l: Landing) => l.owner === me(s) && l.turn < s.turn;
/** Морские пути, которые сейчас открыты. */
export const seaRoutes = (s: GameState) => scenario(s).sea.filter(([a, b]) => neighbors(s, a).includes(b));

/** Земли малых союзников внутри провозглашённого союза, например Бавария в Рейнском: Роман набирает там войска и получает с них рекрутов. */
export const levies = (s: GameState, f: FactionId): RegionId[] =>
  f !== 'R' ? [] : s.unions.flatMap((u) => (UNIONS[u].withAllies ? UNIONS[u].parts.filter((id) => s.regions[id].owner === 'NEU' && allied(s, f, sideOf(s, id))) : []));
/** Можно ли сейчас ставить сюда рекрутов: в свою землю или в землю союзника по Рейнскому союзу. */
export const canDraft = (s: GameState, id: RegionId) => s.regions[id].owner === me(s) || levies(s, me(s)).includes(id);

/** Рекруты в ход: пока столица потеряна — только часть. Малые земли дают доли отряда, поэтому считаем четвертями. */
export const income = (s: GameState, f: FactionId = me(s)) => Math.ceil(fullIncome(s, f) * scenario(s).pace * (capitalLost(s, f) ? B.capitalIncome : 1) * 4) / 4;
function fullIncome(s: GameState, f: FactionId) {
  const mine = ownedBy(s, f);
  // другие державы людей: обычный набор с земель, без союзов Романа
  if (f !== 'R') return mine.reduce((sum, id) => sum + REGIONS[id].income, s.scenario === 'egypt' ? B.egyptBase : B.baseIncome);
  if (s.scenario === 'egypt') {
    // рекруты — с захваченных земель Востока и, пока цел флот, из Франции
    const east = mine.filter((id) => id !== home(s)).reduce((sum, id) => sum + REGIONS[id].income, 0);
    return B.egyptBase + east + (fleetLost(s) ? 0 : B.egyptConvoy);
  }
  return (
    [...mine, ...levies(s, f)].reduce((sum, id) => sum + REGIONS[id].income, B.baseIncome) +
    s.unions.reduce((sum, id) => sum + UNIONS[id].bonus, 0) +
    conquered(s, f).reduce((sum, state) => sum + STATES[state].parts.length * B.stateBonus, 0)
  );
}
/** Рекруты в ход у державы компьютера. */
function botIncome(s: GameState, f: FactionId) {
  const share = (s.scenario === 'seven' && f === 'PRU' ? B.frederick : 1) * (f === 'R' ? B.romanAiIncome : s.scenario === 'egypt' || (s.classic && s.players.includes('R')) ? 1 : B.foreignAiIncome) * (capitalLost(s, f) ? B.capitalIncome : 1);
  const n = (ownedBy(s, f).reduce((sum, id) => sum + REGIONS[id].income, 0) * scenario(s).pace * share * (s.scenario === 'egypt' ? B.egyptAiIncome : s.classic ? B.classicAiIncome : B.aiIncome)) + (f === 'GBR' || f === 'ENG' ? scenario(s).pace : 0);
  return Math.ceil(n * 4) / 4;
}
/** Рекруты в ход у любой державы: и человека, и компьютера. */
export const recruitsOf = (s: GameState, f: FactionId) => (s.players.includes(f) ? income(s, f) : botIncome(s, f));
/** Чужие государства, которые держава взяла целиком: за каждое — бонус к рекрутам. */
export const conquered = (s: GameState, f: FactionId) =>
  Object.entries(scenario(s).states).filter(([, { home, parts }]) => home !== f && parts.every((id) => s.regions[id].owner === f)).map(([state]) => state);
/** Союз, в который входит земля. */
export const unionOf = (id: RegionId): UnionId | undefined => UNION_IDS.find((u) => UNIONS[u].parts.includes(id) || UNIONS[u].extra?.includes(id));
/** Входит ли земля в провозглашённый союз: обязательная — всегда, необязательная — пока она у Романа. */
export const united = (s: GameState, id: RegionId) => {
  const union = unionOf(id);
  return union !== undefined && s.unions.includes(union) && (UNIONS[union].parts.includes(id) || s.regions[id].owner === 'R');
};
/** Сколько войск земли ещё может пойти в этом ходу: из только что взятой — никто, а пришедшие и отступившие отдыхают. Увести можно всех: земля остаётся своей и пустой. */
export const ready = (s: GameState, id: RegionId) => {
  if ((s.regions[id].owner !== me(s) && !s.guests[id]) || s.arrived.includes(id)) return 0;
  const rested = force(s, me(s), id) - (s.tired[id] ?? 0);
  return Math.max(0, rested);
};
/** Войска державы в земле: своей или союзной. */
export const force = (s: GameState, f: FactionId, id: RegionId) => (s.regions[id].owner === f ? s.regions[id].troops : (s.guests[id]?.[f] ?? 0));
export const canMarch = (s: GameState, id: RegionId) => ready(s, id) > 0;
/** Смена режима не закрывает землю: в походе готовая армия сразу выбрана, в наборе открыта карточка. */
function keepOpen(s: GameState) {
  const open = s.selected ?? s.viewed;
  const army = !!open && s.mode === 'march' && canMarch(s, open);
  Object.assign(s, { selected: army ? open : null, viewed: army ? null : open });
}
/** Земли, откуда сейчас собираются выступить: выбранная, отмеченные вместе или общая атака. */
export const marching = (s: GameState): RegionId[] => (s.mode !== 'march' ? [] : s.selected ? [s.selected] : s.party ? party(s).from : (assault(s)?.from ?? []));
/** Делит выбранное ползунком число между землями — каждой по доле её армии. */
function portion(s: GameState, ids: RegionId[], id: RegionId) {
  let [men, all] = [s.send!, ids.reduce((sum, x) => sum + ready(s, x), 0)];
  for (const x of ids) {
    const n = all ? Math.min(ready(s, x), Math.round((men * ready(s, x)) / all)) : 0;
    if (x === id) return n;
    men -= n;
    all -= ready(s, x);
  }
  return 0;
}
/** Сколько рекрутов земля даёт за ход и сколько ещё может дать в этом. В пустыне набирать некого, а в окружение людей не привезти: там встанут только свои рекруты земли. */
export const draftCap = (id: RegionId, cut = false) => (!REGIONS[id].income ? 0 : cut ? Math.ceil(REGIONS[id].income) : Math.max(B.draftLeast, Math.ceil(POPULATION[id] / B.draftPeople)));
/** Окружена ли армия хозяина земли: пути к его столице нет. В землю малого союзника рекрутов везут из столицы того, кто ходит, даже если его армии там ещё нет. */
export const besieged = (s: GameState, id: RegionId) => {
  const { owner } = s.regions[id];
  return pockets(s)(owner === 'NEU' ? me(s) : owner).has(id);
};
export const draftRoom = (s: GameState, id: RegionId) => Math.max(0, draftCap(id, besieged(s, id)) - (s.drafted?.[id] ?? 0));

export const marchSize = (s: GameState, id: RegionId) => {
  const free = ready(s, id);
  const group = s.send ? marching(s) : [];
  if (group.includes(id)) return portion(s, group, id);
  // половина и треть — от всех, кто ещё не ходил
  const parts = { all: 1, half: 2, third: 3 }[s.share];
  return parts > 1 ? Math.min(free, Math.max(1, Math.floor((force(s, me(s), id) - (s.tired[id] ?? 0)) / parts))) : free;
};
/** Сколько ходов осталось в кампании с пределом. */
export const turnsLeft = (s: GameState) => {
  // Наполеоновские войны кончаются в срок, только если всё идёт как в учебнике; иначе воюют до победы
  const limit = s.scenario === 'europe' && onCourse(s) ? historyOf(s).last : scenario(s).turns;
  return limit === undefined ? null : limit - s.turn + 1;
};
export const goalsTaken = (s: GameState) => scenario(s).goals.filter((id) => s.regions[id].owner === 'R').length;

/* ---------- помощники: меняют черновик, который создаёт reduce ---------- */

/** mulberry32: случайность с зерном внутри состояния. */
function random(s: GameState) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const luck = (s: GameState) => 0.75 + random(s) * 0.5;
const pick = <T>(s: GameState, items: T[]) => items[Math.floor(random(s) * items.length)];

/** Число в конце фразы само кончается точкой: «20 тыс.». */
const tidy = (text: string) => text.replaceAll('тыс..', 'тыс.');

function log(s: GameState, text: string, kind: LogKind = 'plain') {
  s.log.unshift({ id: s.nextLogId++, text: tidy(text), kind });
  s.log.length = Math.min(s.log.length, 200);
}
function notify(s: GameState, text: string, vibrate?: number[]) {
  s.notice = { ...freshNotice(s), text, vibrate };
}
/** Уведомление этого действия: одно на все новости. */
const freshNotice = (s: GameState): Notice => (s.notice && !s.notice.old ? s.notice : { id: (s.notice?.id ?? 0) + 1, text: '' });
/** Дипломатическая новость: летопись видят все, уведомление — только те, кого она касается. */
function proclaim(s: GameState, text: string, to: Side[], kind: LogKind = 'event', war?: News['war']) {
  log(s, text, kind);
  const notice = freshNotice(s);
  s.notice = { ...notice, news: [...(notice.news ?? []), { to, text: tidy(text), ...(war?.pairs.length && { war }) }] };
}
/** Названия земель через запятую; длинный хвост — числом. */
const someLands = (ids: RegionId[]) => ids.slice(0, 3).map((id) => `«${REGIONS[id].name}»`).join(', ') + (ids.length > 3 ? ` и ещё ${ids.length - 3}` : '');
/** Конец хода державы: окружённые армии теряют людей. Кто успел пробиться, не теряет. */
function starve(s: GameState, f: FactionId) {
  let lost = 0;
  const where: RegionId[] = [];
  for (const id of cutOff(s, f)) {
    const n = Math.ceil(force(s, f, id) * B.cutOffLoss);
    if (!n) continue;
    reinforce(s, f, id, -n);
    lost += n;
    where.push(id);
  }
  if (lost) log(s, `💀 ${FACTIONS[f].name}: в окружении без снабжения погибло ${men(lost)}, ${someLands(where)}.`, isHuman(s, f) ? 'bad' : 'plain');
}
/** Сюжетная сцена: один раз за партию, с окном и записью в летописи. */
function scene(s: GameState, flag: string, extra = '') {
  if (s.flags.includes(flag)) return false;
  s.flags.push(flag);
  const { title, text, button } = chapterOf(s.scenario)?.stories[flag] ?? STORY[flag as keyof typeof STORY];
  s.stories.push({ title, text: text + extra, button });
  if (!s.dialog) s.dialog = 'story';
  log(s, `📖 ${title}${extra ? `. ${extra.trim()}` : ''}`, 'event');
  return true;
}

/** Войны, союзы и договоры сценария идут по датам, как в Наполеоновских войнах. */
const dated = (s: GameState) => s.scenario === 'europe' || !!chapterOf(s.scenario);
/** Идёт ли война с этим врагом через сухопутную границу. Воевать через море можно годами, армий это не требует. */
const atBorder = (s: GameState, f: FactionId, foe: (x: Side) => boolean) =>
  ownedBy(s, f).some((id) => neighbors(s, id).some((n) => sideOf(s, n) !== f && foe(sideOf(s, n)) && atWar(s, f, sideOf(s, n)) && !crossing(s, id, n, f, [])));
/** Сколько отрядов человек содержит в Наполеоновских войнах, пока история идёт своим чередом и враг не у границы: иначе за два мирных года он набрал бы армию больше всей Европы. */
const peaceArmy = (s: GameState, f: FactionId) => Math.round(Math.max(strengthOf(s, f), historyOf(s).strength[f]?.[0][1] ?? 0) * B.peaceArmy);
function peaceRoom(s: GameState, f: FactionId) {
  if (!dated(s) || !onCourse(s) || !(f in historyOf(s).strength) || atBorder(s, f, () => true)) return Infinity;
  return Math.max(0, peaceArmy(s, f) - troopsOf(s, f) - s.reserve);
}

function startTurn(s: GameState, first = false) {
  // в поход идут целые отряды, а неполный ждёт следующего хода
  const recruits = income(s);
  const ready = recruits + (s.carry?.[me(s)] ?? 0);
  s.carry = { ...s.carry, [me(s)]: ready % 1 };
  const fresh = Math.min(Math.floor(ready), peaceRoom(s, me(s)));
  // сюжет и события — раз за ход, у первого оставшегося игрока
  const round = s.current === s.players.findIndex((p) => !s.out.includes(p));
  // круг прошёл: без ответа предложения сгорают
  s.offers = s.offers.filter((o) => o.from !== me(s));
  Object.assign(s, { reserve: s.reserve + fresh, arrived: [], tired: {}, selected: null, viewed: null, mode: 'deploy', party: undefined, press: undefined, send: undefined, drafted: {} });
  const whose = multiplayer(s) ? ` · ${FACTIONS[me(s)].name}` : '';
  log(s, `Ход ${s.turn} · ${month(s)}${whose} · рекруты +${men(fresh < Math.floor(ready) ? fresh : recruits)}`, 'turn');
  if (fresh < Math.floor(ready) && !s.log.some((l) => l.text.startsWith('🪖 Армия мирного'))) log(s, `🪖 Армия мирного времени полна, больше ${men(peaceArmy(s, me(s)))} казна не содержит. Набор пойдёт, когда война подойдёт к границе или история свернёт.`);
  tendLines(s, me(s));
  const trapped = [...cutOff(s, me(s))].filter((id) => force(s, me(s), id));
  if (trapped.length) proclaim(s, `⚠️ В окружении: ${someLands(trapped)}. Пока линию снабжения не проложат заново, армии там тают.`, [me(s)], 'bad');
  if (!round) return;
  if (!first && me(s) === 'R' && random(s) < B.eventChance) {
    const event = pick(s, s.scenario === 'egypt' ? EGYPT_EVENTS : EVENTS);
    s.reserve = Math.max(0, s.reserve + (event.reserve ?? 0));
    s.regions[home(s)].troops += event.capital ?? 0;
    log(s, event.text, 'event');
  }
  if (!first && !s.players.includes('R') && random(s) < B.eventChance) {
    const event = pick(s, s.scenario === 'seven' ? SEVEN_EVENTS : (chapterOf(s.scenario)?.events ?? FOREIGN_EVENTS));
    s.reserve = Math.max(0, s.reserve + event.reserve);
    log(s, event.text, 'event');
  }
  if (s.scenario === 'egypt') egyptTurnStory(s);
  else if (s.scenario === 'seven') sevenNews(s);
  if (dated(s)) napoleonNews(s);
  peaceFeelers(s);
  if (s.scenario === 'europe' && month(s).endsWith('Декабрь')) log(s, 'Зима! Поход в Россию сейчас — плохая идея…', 'bad');
  const left = turnsLeft(s);
  if (left !== null && left <= 3 && left > 0) log(s, s.scenario !== 'egypt' ? `⏳ До мирного конгресса ходов: ${left}.` : `⏳ До отплытия во Францию ходов: ${left}.`, 'bad');
}

/* ---------- бой ---------- */

/** byHuman: атакует человек. genius: человек обороняется от компьютера. Когда бьются два компьютера, надбавок нет. */
/** stand: оборона стоит насмерть, и победа обходится дороже. press: атака идёт до конца. power и guard: сила солдата в атаке и в обороне, у окружённых меньше. */
function battle(s: GameState, attackers: number, defenders: number, byHuman: boolean, fortress = 1, genius = !byHuman, stand = false, press = false, power = 1, guard = 1) {
  const attack = attackers * power * luck(s) * (byHuman ? B.attackBonus : 1);
  const defense = defenders * guard * luck(s) * B.defenderEdge * (genius ? B.defenseBonus : 1) * fortress;
  // кому приказано отступать, тот не выдержит натиска тех, кто отступать не собирается
  if (attack > defense * (press && !stand ? B.pressEdge : 1)) {
    return { won: true as const, left: Math.max(1, attackers - Math.round(attackers * (defense / attack) * (stand ? B.standCasualties : B.casualties))) };
  }
  return {
    won: false as const,
    left: Math.max(1, defenders - Math.round(defenders * (attack / defense) * (s.classic ? B.casualties : press ? B.pressCasualties : B.lightCasualties))),
    retreat: press ? 0 : Math.floor(attackers * (s.classic ? B.retreatShare : B.attackSaved)),
  };
}
/** Во сколько раз окружение ослабило оборону земли. */
const guardPower = (s: GameState, id: RegionId, attacker: FactionId, cut?: Pockets) => {
  const all = defence(s, id, attacker);
  return all ? resistance(s, id, attacker, cut) / all : 1;
};
/** Столица, которую держит человек (или Париж): крепость, и компьютер идёт на неё осторожнее. */
const stronghold = (s: GameState, id: RegionId) => id === home(s) || (s.scenario !== 'egypt' && !s.classic && isHuman(s, s.regions[id].owner) && CAPITALS[s.regions[id].owner] === id);
/** Крепости: Париж у Романа, столицы людей, Акра в Египетском походе. */
function fortress(s: GameState, id: RegionId, attacker: FactionId) {
  if (attacker !== 'R' ? stronghold(s, id) : id !== home(s) && stronghold(s, id)) return B.capitalBonus;
  if (attacker === 'R' && s.scenario === 'egypt' && id === 'syr') return B.acreBonus;
  return 1;
}

/** Куда по суше отойдёт разбитая оборона: в соседнюю свою землю, а если их нет — к союзнику. Туда, где рядом меньше врагов и больше своих. */
export function fallback(s: GameState, id: RegionId): RegionId | null {
  if (s.classic) return null;
  const side = sideOf(s, id);
  const near = neighbors(s, id).filter((n) => !scenario(s).sea.some(([a, b]) => (a === id && b === n) || (a === n && b === id)));
  const own = near.filter((n) => sideOf(s, n) === side && s.regions[n].owner === s.regions[id].owner);
  const open = own.length || s.scenario === 'egypt' || s.regions[id].owner === 'NEU' ? own : near.filter((n) => allied(s, side, sideOf(s, n)));
  const danger = new Map(open.map((n) => [n, neighbors(s, n).filter((x) => atWar(s, side, sideOf(s, x))).length]));
  return open.sort((a, b) => danger.get(a)! - danger.get(b)! || s.regions[b].troops - s.regions[a].troops)[0] ?? null;
}
/** Приказ стоять насмерть. Компьютер отдаёт его только столице. */
export const standOrder = (s: GameState, id: RegionId) => {
  const { owner } = s.regions[id];
  return isHuman(s, owner) ? s.stand?.[id] === owner : CAPITALS[owner] === id;
};
/** Будет ли земля обороняться до последнего: по приказу или потому, что уходить некуда. */
export const stands = (s: GameState, id: RegionId) => !s.classic && (standOrder(s, id) || !fallback(s, id));
/** Земля пала: разбитая армия уходит к соседям или гибнет целиком. Союзные гости, что бились рядом, отступают домой. */
function withdraw(s: GameState, id: RegionId, by: FactionId) {
  const { owner, troops } = s.regions[id];
  const to = standOrder(s, id) ? null : fallback(s, id);
  const saved = (n: number) => (to ? Math.floor(n * B.withdrawShare) : 0);
  for (const [g, n] of guestsIn(s, id)) if (atWar(s, g, by)) reinforce(s, g, id, saved(n) - n);
  delete s.stand?.[id];
  const left = saved(troops);
  if (!to || !left) return;
  reinforce(s, owner, to, left);
  carryLine(s, owner, id, to);
  if (isHuman(s, owner)) proclaim(s, `🏃 Армия отступила из «${REGIONS[id].name}» в «${REGIONS[to].name}», уцелело ${men(left)}.`, [owner], 'plain');
}
/** Переключатель приказа: сколько угодно раз, но в свой ход и пока есть куда отступать. */
function toggleStand(s: GameState, id: RegionId) {
  const f = me(s);
  if (s.classic || s.regions[id].owner !== f) return;
  if (!fallback(s, id)) return notify(s, 'Отступать некуда: здесь стоят насмерть');
  s.stand ??= {};
  if (s.stand[id] === f) delete s.stand[id];
  else s.stand[id] = f;
}

/** Идёт ли атака ходящего игрока до конца. */
export const pressing = (s: GameState) => !!s.press && !s.classic;

/** Прибавляет войска державе в земле: хозяину — в гарнизон, союзнику — в гости. */
function reinforce(s: GameState, f: FactionId, id: RegionId, n: number) {
  if (s.regions[id].owner === f) return void (s.regions[id].troops += n);
  const here = (s.guests[id] ??= {});
  here[f] = (here[f] ?? 0) + n;
  if (here[f]! <= 0) delete here[f];
  if (!Object.keys(here).length) delete s.guests[id];
}

/** Гости уходят домой, если хозяин земли их больше не пускает. */
function sendHome(s: GameState) {
  for (const id of Object.keys(s.guests) as RegionId[])
    for (const [f, n] of guestsIn(s, id)) {
      const { owner } = s.regions[id];
      if (owner !== f && welcome(s, f, sideOf(s, id))) continue;
      delete s.guests[id]![f];
      if (!Object.keys(s.guests[id]!).length) delete s.guests[id];
      if (owner === f) {
        s.regions[id].troops += n;
        continue;
      }
      const where = billet(s, f, id);
      if (!where) continue; // дома больше нет — армия расходится
      s.regions[where].troops += n;
      proclaim(s, `🏠 ${FACTIONS[f].name}: армия (${men(n)}) ушла из «${REGIONS[id].name}» домой, в «${REGIONS[where].name}».`, [f], 'plain');
    }
}

/** Атака отбита: потери хозяина и союзных гостей — поровну по доле войск, у хозяина, если его войска тут были, остаётся хотя бы один отряд. */
function holdOut(s: GameState, id: RegionId, attacker: FactionId, left: number) {
  const allies = guestsIn(s, id).filter(([f]) => atWar(s, f, attacker));
  let total = defence(s, id, attacker);
  let rest = left;
  const part = (n: number) => {
    const alive = total ? Math.round((rest * n) / total) : rest;
    total -= n;
    rest -= alive;
    return alive;
  };
  const own = s.regions[id].troops;
  const stay = own ? Math.max(1, part(own)) : 0;
  if (!allies.length) return void (s.regions[id].troops = left);
  rest = left - stay;
  s.regions[id].troops = stay;
  for (const [f, n] of allies) reinforce(s, f, id, part(n) - n);
}

interface Army {
  from: RegionId;
  size: number;
}
/** Уцелевшие расходятся по своим землям, каждой — доля по числу ушедших, и отдыхают. */
function comeBack(s: GameState, f: FactionId, armies: Army[], left: number) {
  let rest = left;
  let sent = armies.reduce((sum, a) => sum + a.size, 0);
  for (const { from, size } of armies) {
    const back = sent ? Math.round((rest * size) / sent) : 0;
    rest -= back;
    sent -= size;
    reinforce(s, f, from, back);
    s.tired[from] = (s.tired[from] ?? 0) + back;
  }
}

/**
 * Земля взята. Если её законный хозяин — союзник победителя, она возвращается ему,
 * а уцелевшая армия вся остаётся там в гостях и обороняет её вместе с ним. Возвращает освобождённую сторону.
 */
function take(s: GameState, f: FactionId, to: RegionId, left: number): Side | null {
  const { owner } = s.regions[to];
  const freed = seize(s, f, to, left);
  const hungry = breakLines(s, to);
  for (const x of s.players) {
    const mine = hungry.filter(([side, id]) => side === x && id !== to).map(([, id]) => id);
    if (mine.length) proclaim(s, `✂️ Линия снабжения перерезана в «${REGIONS[to].name}». Без снабжения: ${someLands(mine)}.`, [x], 'bad');
  }
  if (onCourse(s)) remember(s, to);
  if (s.scenario !== 'egypt' && !s.classic) {
    if (CAPITALS[owner] === to) panic(s, owner, f);
    const back = s.regions[to].owner;
    if (CAPITALS[back] === to) proclaim(s, `🏛 ${sideName(back)}: столица возвращена! Рекруты снова приходят полностью.`, [back], 'good');
  }
  return freed;
}
/** Столица пала: часть армии державы разбегается. Набор урезает `income`. */
function panic(s: GameState, f: FactionId, by: FactionId) {
  let lost = 0;
  for (const id of ownedBy(s, f)) {
    const n = Math.floor(s.regions[id].troops * B.capitalPanic);
    s.regions[id].troops -= n;
    lost += n;
  }
  if (!ownedBy(s, f).length) return;
  proclaim(
    s,
    `🏛 Столица пала: ${sideName(f)} теряет город ${CAPITAL_CITY[f]}, его взяли: ${sideName(by)}.${lost ? ` Разбежалось солдат: ${men(lost)}.` : ''} Рекрутов вдвое меньше, пока столицу не вернут.`,
    [f, by],
    isHuman(s, f) ? 'bad' : 'event',
  );
}
function seize(s: GameState, f: FactionId, to: RegionId, left: number): Side | null {
  const heir = onCourse(s) ? titled(s, to) : lawful(s, to);
  const loser = sideOf(s, to);
  withdraw(s, to, f);
  delete s.freed?.[to];
  delete s.granted?.[to];
  if (!allied(s, f, heir) || heir === sideOf(s, to) || s.scenario === 'egypt') {
    s.regions[to] = { owner: f, troops: left };
    sendHome(s);
    return heir !== f && atWar(s, loser, heir) && restore(s, f, to, heir) ? heir : null;
  }
  s.regions[to] = { owner: ownerOf(heir), troops: 0 };
  sendHome(s);
  reinforce(s, f, to, left);
  proclaim(s, `🔔 «${REGIONS[to].name}» освобождена (${sideName(f)}) и возвращается законному хозяину: ${sideName(heir)}.`, [f, heir], 'good');
  comeAlive(s, heir);
  return heir;
}
/** Игрок, у которого не оставалось земель, снова в партии. */
function comeAlive(s: GameState, side: Side) {
  if (!s.out.includes(side as FactionId)) return;
  s.out = s.out.filter((x) => x !== side);
  proclaim(s, `🎺 ${sideName(side)} снова в игре!`, [...s.players], 'good');
}
/**
 * Земля нейтральной страны отбита у захватчика, с которым она воюет: кто в мире с державой, занявшей его с начала партии, тот не захвачен. Когда у одного освободителя таких не меньше половины страны,
 * все они возвращаются ей, она даёт ему право прохода, а его армии остаются там в гостях.
 */
function restore(s: GameState, f: FactionId, to: RegionId, heir: Side) {
  if (s.scenario === 'egypt' || s.classic || relation(s, f, heir) !== 'peace') return false;
  (s.freed ??= {})[to] = f;
  const country = lands(s).filter((id) => lawful(s, id) === heir);
  const back = country.filter((id) => s.freed![id] === f && s.regions[id].owner === f);
  if (back.length < country.length * B.restoreShare) return false;
  const dead = !landsOf(s, heir).length;
  if (!canPass(s, f, heir)) s.passages.push(passageKey(f, heir));
  for (const id of back) {
    const { troops } = s.regions[id];
    s.regions[id] = { owner: ownerOf(heir), troops: 0 };
    if (troops) reinforce(s, f, id, troops);
    delete s.freed![id];
    delete s.stand?.[id];
  }
  sendHome(s);
  const names = back.map((id) => `«${REGIONS[id].name}»`).join(', ');
  proclaim(s, `🔔 ${sideName(heir)}: ${dead ? 'страна снова на карте' : 'земли возвращены'} (${names}). Освободитель — ${sideName(f)}, его войскам открыт проход.`, [f, heir, ...s.players.filter((x) => atWar(s, x, heir))], 'good');
  comeAlive(s, heir);
  return true;
}

/** Армии из одной или нескольких земель бьют вместе, как одна. */
/** fleet — десанты с моря: их войска уже в пути, `from` — куда отступать. */
function attack(s: GameState, sources: Army[], to: RegionId, fleet: Army[] = []) {
  const f = me(s);
  const roman = f === 'R';
  const { name } = REGIONS[to];
  const armies = [...sources];
  // окружённые бьются слабее; считаем, пока армии ещё на местах, а десант снабжают корабли
  const cut = pockets(s);
  const total = [...sources, ...fleet].reduce((sum, a) => sum + a.size, 0);
  const power = (sources.reduce((sum, a) => sum + a.size * vigour(cut, f, a.from), 0) + fleet.reduce((sum, a) => sum + a.size, 0)) / total;
  for (const { from, size } of armies) reinforce(s, f, from, -size);
  armies.push(...fleet);
  let army = armies.reduce((sum, a) => sum + a.size, 0);
  if (armies.length > 1) log(s, `🎯 Общая атака на «${name}» (${men(army)}): ${[...sources.map(({ from }) => REGIONS[from].name), ...(fleet.length ? ['десант с моря'] : [])].join(', ')}.`);
  else if (fleet.length) log(s, `⛵ Десант (${men(army)}) высаживается: «${name}».`);

  const desert = armies.find((a) => a.from === 'egy');
  if (s.scenario === 'egypt' && desert && to === 'pal') {
    const lost = Math.ceil(desert.size * B.sinaiLoss);
    army -= lost;
    log(s, `🏜️ Синайская пустыня: жара и жажда. Потери по дороге: ${men(lost)}.`, 'bad');
  }
  if (frozen(s, to)) {
    const lost = Math.ceil(army * B.winterLoss);
    army -= lost;
    log(s, `❄️ Русская зима! Потери ${roman ? 'армии Романа' : `армии: ${FACTIONS[f].name}`} по дороге: ${men(lost)}.`, 'bad');
    if (army < 1) return log(s, 'До Москвы никто не дошёл…', 'bad');
  }

  const result = battle(s, army, defence(s, to, f), true, fortress(s, to, f), false, stands(s, to), pressing(s), power, guardPower(s, to, f, cut));
  if (!result.won) {
    holdOut(s, to, f, result.left);
    comeBack(s, f, armies, result.retreat);
    log(s, `💥 Поражение у «${name}». ${pressing(s) ? 'Наступавшие бились до конца и погибли все.' : `Вернулось солдат: ${men(result.retreat)}.`} ${roman ? 'Роман хмурится.' : FACTIONS[f].name + ' отступает.'}`, 'bad');
    if (roman && s.scenario === 'egypt' && to === 'syr') scene(s, 'acre');
    return notify(s, pressing(s) ? `💥 «${name}»: наши полегли все` : `💥 Отступаем от «${name}»`);
  }
  const victim = sideOf(s, to);
  const freed = take(s, f, to, result.left);
  for (const { from } of armies) carryLine(s, f, from, to);
  s.arrived.push(to);
  if (roman) s.wins++;
  if (freed) {
    // об освобождении уже объявлено
  } else if (roman) {
    log(s, `⚔️ Победа! «${name}» под властью Романа (осталось ${men(result.left)}). ${pick(s, VICTORY_QUOTES)}`, 'good');
    notify(s, `⚔️ «${name}» под властью Романа!`, [20, 40, 20]);
  } else {
    log(s, `⚔️ ${FACTIONS[f].name} берёт «${name}» (осталось ${men(result.left)}).`, 'good');
    notify(s, `⚔️ ${FACTIONS[f].name} берёт «${name}»!`, [20, 40, 20]);
  }
  if (!landsOf(s, victim).length)
    log(s, `🏳️ ${sideName(victim)}: капитуляция перед ${roman ? 'Романом' : `державой «${FACTIONS[f].name}»`}!`, 'good');
  if (roman && s.scenario === 'egypt') egyptConquest(s, to);
}

/* ---------- Египетский поход: сюжет ---------- */

function egyptConquest(s: GameState, id: RegionId) {
  if (id === 'egy' && scene(s, 'pyramids')) s.regions.egy.troops += B.pyramidsTroops;
  if (id === 'pal' && !s.flags.includes('jaffa')) {
    const lost = Math.min(Math.max(0, s.regions.pal.troops - 1), Math.ceil(s.regions.pal.troops * B.jaffaPlague));
    s.regions.pal.troops -= lost;
    scene(s, 'jaffa', `\n\nЧума унесла солдат: ${men(lost)}.`);
  }
}

function egyptTurnStory(s: GameState) {
  // Абукир: на следующий ход после Пирамид британцы сжигают флот
  if (s.flags.includes('pyramids')) scene(s, 'aboukir');
  if (s.turn >= 4 && s.regions.egy.owner === 'R' && scene(s, 'rosetta')) s.reserve += 2;
  // турецкий десант у Абукира
  if (s.turn === B.landingTurn && !s.flags.includes('landing')) {
    const egy = s.regions.egy;
    if (egy.owner !== 'R') return;
    const result = battle(s, B.landingTroops, egy.troops, false, 1, true, stands(s, 'egy'));
    if (result.won) {
      withdraw(s, 'egy', 'OTT');
      s.regions.egy = { owner: 'OTT', troops: result.left };
      scene(s, 'landing', '\n\nДесант взял Каир. Отбей его!');
    } else {
      egy.troops = result.left;
      scene(s, 'landing', `\n\nДесант сброшен в море. В Каире осталось солдат: ${men(egy.troops)}.`);
    }
  }
}

/* ---------- десант ---------- */

/** Куда вернуться с моря: в свой порт, а если он потерян — туда, где собираются рекруты. */
const berth = (s: GameState, l: Landing): RegionId | undefined => (s.regions[l.from].owner === l.owner || allied(s, l.owner, sideOf(s, l.from)) ? l.from : camp(s, l.owner));
const leaveSea = (s: GameState, gone: Landing[]) => void (s.landings = (s.landings ?? []).filter((l) => !gone.includes(l)));

/** Армия грузится на корабли: до следующего хода она в море, и её видят все. */
function embark(s: GameState, f: FactionId, from: RegionId, to: RegionId, troops: number, sea: [RegionId, RegionId]) {
  reinforce(s, f, from, -troops);
  const list = (s.landings ??= []);
  const same = list.find((l) => l.owner === f && l.from === from && l.to === to && l.turn === s.turn);
  if (same) same.troops += troops;
  else list.push({ id: Math.max(0, ...list.map((l) => l.id)) + 1, owner: f, from, to, troops, turn: s.turn, sea });
  const victim = sideOf(s, to);
  proclaim(s, `⛵ Десант в море, ${sideName(f)}: ${REGIONS[from].name} → ${REGIONS[to].name}, ${men(troops)}. Высадка на следующем ходу.`, [f, victim], isHuman(s, victim as FactionId) ? 'bad' : 'event');
}
/** Десант возвращается; в этом ходу ему нужен отдых, если он успел выйти в море раньше. */
function sailHome(s: GameState, l: Landing, why = '') {
  leaveSea(s, [l]);
  const where = berth(s, l);
  if (!where) return;
  reinforce(s, l.owner, where, l.troops);
  if (l.owner === me(s) && l.turn < s.turn) s.tired[where] = (s.tired[where] ?? 0) + l.troops;
  proclaim(s, `⛵ Десант вернулся${why && `: ${why}`}. ${sideName(l.owner)}, «${REGIONS[where].name}», ${men(l.troops)}.`, [l.owner, sideOf(s, l.to)], 'plain');
}
/** Берег успел стать своим или союзным: десант просто сходит на него. */
function stepAshore(s: GameState, l: Landing) {
  if (s.regions[l.to].owner !== l.owner && !allied(s, l.owner, sideOf(s, l.to))) return false;
  leaveSea(s, [l]);
  carryLine(s, l.owner, berth(s, l) ?? l.from, l.to);
  reinforce(s, l.owner, l.to, l.troops);
  if (l.owner === me(s)) rest(s, l.to, l.troops);
  log(s, `⛵ ${FACTIONS[l.owner].name}: десант (${men(l.troops)}) сошёл на берег, «${REGIONS[l.to].name}».`);
  return true;
}
/** Высадка игрока: все эти десанты идут на один берег. */
function disembark(s: GameState, fleet: Landing[], sources: Army[] = []) {
  const { to } = fleet[0];
  leaveSea(s, fleet);
  strike(s, sources, to, fleet.map((l) => ({ from: berth(s, l) ?? to, size: l.troops })));
}
/** Без державы и без войны десанта нет: первые расходятся, вторые плывут домой. */
function settleLandings(s: GameState) {
  for (const l of s.landings ?? []) {
    if (!ownedBy(s, l.owner).length) leaveSea(s, [l]);
    else if (s.regions[l.to].owner !== l.owner && relation(s, l.owner, sideOf(s, l.to)) === 'peace') sailHome(s, l, 'войны больше нет');
  }
}

/* ---------- ход игрока ---------- */

/** Войска пришли в землю и до следующего хода отдыхают. Те, кто там уже стоял, идти могут. */
function rest(s: GameState, id: RegionId, n: number) {
  s.tired[id] = (s.tired[id] ?? 0) + n;
}

/** Почему армия этой земли сейчас никуда не пойдёт. */
export const idle = (s: GameState, id: RegionId) =>
  force(s, me(s), id) < 1 ? 'Здесь нет войск: их можно поставить в «Наборе» или привести из соседней земли' : s.arrived.includes(id) ? 'Эту землю только что взяли, дальше — на следующем ходу' : 'Эти войска уже ходили в этом ходу, дальше — на следующем';

/** Поход из нескольких провинций: свои земли отмечают, а нажатие на вражескую бьёт по ней всеми сразу. */
function gather(s: GameState, id: RegionId) {
  const { from } = party(s);
  if (canMarch(s, id)) return void Object.assign(s, { party: from.includes(id) ? from.filter((x) => x !== id) : [...from, id], viewed: null });
  s.viewed = id;
  if (s.regions[id].owner === me(s)) return notify(s, idle(s, id));
  if (!from.length || !atWar(s, me(s), sideOf(s, id))) return;
  const short = from.filter((x) => !routes(s, x, me(s)).has(id));
  if (short.length) return notify(s, `Не достают: ${short.map((x) => `«${REGIONS[x].name}»`).join(', ')}. Сними с них отметку или выбери другую цель`);
  storm(s, id, from, (s.landings ?? []).filter((l) => l.to === id && landingReady(s, l)));
  s.party = [];
}
/** Несколько армий бьют по одной земле вместе; кто идёт морем, сегодня только выходит в море. */
function storm(s: GameState, to: RegionId, from: RegionId[], fleet: Landing[]) {
  // сначала считаем всех: с уходом первых доли остальных изменились бы
  const armies = from.map((id): Army => ({ from: id, size: marchSize(s, id) })).filter(({ size }) => size > 0);
  const bySea = armies.filter((army) => crossing(s, army.from, to));
  const byLand = armies.filter((army) => !bySea.includes(army));
  for (const army of bySea) embark(s, me(s), army.from, to, army.size, crossing(s, army.from, to)!);
  if (fleet.length) disembark(s, fleet, byLand);
  else if (byLand.length) strike(s, byLand, to);
  else Object.assign(s, { selected: null, viewed: null });
}

/** Сколько рекрутов встанет в эту землю по кнопке: столько, сколько на ползунке, но не больше, чем она даст. */
export const recruits = (s: GameState, id: RegionId) => Math.min(s.step === 'all' ? s.reserve : s.step, s.reserve, draftRoom(s, id));

function recruit(s: GameState, id: RegionId) {
  if (s.mode !== 'deploy' || !lands(s).includes(id) || !canDraft(s, id)) return;
  s.viewed = id;
  if (s.reserve <= 0) return notify(s, 'Резерв пуст — переходи в «Поход»');
  const n = recruits(s, id);
  if (!n) {
    if (!draftCap(id)) return notify(s, `«${REGIONS[id].name}»: в пустыне набирать некого`);
    if (besieged(s, id)) return notify(s, `«${REGIONS[id].name}» в окружении: больше ${men(draftCap(id, true))} за ход тут не набрать, подкрепления не дойдут`);
    return notify(s, `«${REGIONS[id].name}»: больше ${men(draftCap(id))} за ход тут не набрать, население ${people(POPULATION[id])}`);
  }
  reinforce(s, me(s), id, n);
  (s.drafted ??= {})[id] = (s.drafted[id] ?? 0) + n;
  s.reserve -= n;
  if (s.reserve === 0) {
    s.mode = 'march';
    s.viewed = null;
    notify(s, '⚔️ Рекруты на местах — в поход!', [10]);
  }
}

function tap(s: GameState, id: RegionId) {
  if (!lands(s).includes(id)) return;
  const own = s.regions[id].owner === me(s);
  s.aside = [];

  // в наборе нажатие только выбирает землю, ещё одно снимает выбор: рекрутов ставит кнопка
  if (s.mode === 'deploy') return void (s.viewed = s.viewed === id ? null : id);

  if (s.party) return gather(s, id);
  if (!s.selected) {
    if (canMarch(s, id)) return void Object.assign(s, { selected: id, viewed: null });
    if (own || force(s, me(s), id)) notify(s, idle(s, id));
    return void (s.viewed = id);
  }
  // второе нажатие снимает выбор; у союзника — открывает карточку его земли
  if (id === s.selected) return void Object.assign(s, { selected: null, viewed: own ? null : id });
  if (!routes(s, s.selected, me(s)).has(id)) {
    if (canMarch(s, id)) s.selected = id;
    else notify(s, 'Отсюда туда не дойти');
    s.viewed = null;
    return;
  }
  const side = sideOf(s, id);
  const friendly = own || welcome(s, me(s), side);
  if (!friendly && !atWar(s, me(s), side)) {
    // армия стоит на месте, а карточка земли показывает, что можно сделать
    s.viewed = id;
    return notify(s, `${sideName(side)}: у вас мир. Чтобы напасть, объяви войну`);
  }

  const from = s.selected;
  const n = marchSize(s, from);
  s.selected = s.viewed = null;
  if (friendly) {
    const way = routes(s, from, me(s)).get(id);
    reinforce(s, me(s), from, -n);
    carryLine(s, me(s), from, id, way);
    reinforce(s, me(s), id, n);
    rest(s, id, n);
    if (!own) return proclaim(s, `🛡️ ${sideName(me(s))}: армия (${men(n)}) встала ${allied(s, me(s), side) ? 'у союзника, ' : ''}в «${REGIONS[id].name}».`, [me(s), side], 'plain');
    return log(s, `Переброска войск (${men(n)}): ${REGIONS[from].name} → ${REGIONS[id].name}.`);
  }
  const sea = crossing(s, from, id);
  if (sea) return embark(s, me(s), from, id, n, sea);
  strike(s, [{ from, size: n }], id);
}

/** Атака и всё, что она меняет: объединения земель и победа. */
function strike(s: GameState, from: Army[], to: RegionId, fleet: Army[] = []) {
  s.selected = s.viewed = null;
  attack(s, from, to, fleet);
  updateUnions(s);
  checkVictory(s);
}

/* ---------- дипломатия ---------- */

const names = (sides: Side[]) => sides.map(sideName).join(', ');

/** Начинает войну и втягивает союзников с обеих сторон. Возвращает, кто с кем теперь воюет. */
function startWar(s: GameState, a: Side, v: Side, quiet = false) {
  // пока история идёт своим чередом, союзники вступают в войну в свой срок, а не следом
  const planned = onCourse(s) && scheduled(s, a, v, EARLY);
  if (onCourse(s) && !planned && [a, v].some((x) => historyOf(s).belligerents.includes(x))) goAstray(s, `${sideName(a)} объявляет войну, которой не было: ${sideName(v)}`);
  const { attackers, defenders } = planned ? { attackers: [a], defenders: [v] } : warCamps(s, a, v);
  const drawn = new Set<Side>();
  const pairs: [Side, Side][] = [];
  for (const x of attackers)
    for (const y of defenders) {
      if (relation(s, x, y) !== 'peace' || truceLeft(s, x, y)) continue;
      setRelation(s, x, y, 'war');
      pairs.push([x, y]);
      drawn.add(x).add(y);
    }
  const joined = (camp: Side[], leader: Side) => camp.filter((x) => x !== leader && drawn.has(x));
  const [forA, forV] = [joined(attackers, a), joined(defenders, v)];
  const text =
    `⚔️ Объявлена война: ${sideName(a)} → ${sideName(v)}.` +
    (forV.length ? ` На стороне жертвы вступают: ${names(forV)}.` : '') +
    (forA.length ? ` Вместе с нападающим: ${names(forA)}.` : '');
  const kind = drawn.has('R') && a !== 'R' ? 'bad' : 'event';
  // о коалиции игрокам расскажет одно общее уведомление
  if (quiet) log(s, text, kind);
  else proclaim(s, text, [...drawn], kind, { by: a, pairs });
  return pairs;
}

/** Ближайшая своя земля. skip — земли, которые по тому же договору вот-вот отойдут другим. */
function nearest(s: GameState, f: FactionId, from: RegionId, skip: RegionId[] = []): RegionId | undefined {
  const seen = new Set<RegionId>([from]);
  for (const id of seen) {
    if (id !== from && s.regions[id].owner === f && !skip.includes(id)) return id;
    for (const n of neighbors(s, id)) seen.add(n);
  }
  // по земле и по морю не дойти: сразу домой
  const own = ownedBy(s, f).filter((id) => id !== from && !skip.includes(id));
  return own.find((x) => x === CAPITALS[f]) ?? own[0];
}
/** Куда гости уходят от бывшего союзника: в столицу, а пока история идёт своим чередом, армии компьютера — в ближайшую свою. */
function billet(s: GameState, f: FactionId, from: RegionId) {
  if (onCourse(s) && !isHuman(s, f)) return nearest(s, f, from);
  const own = ownedBy(s, f);
  return own.find((x) => x === CAPITALS[f]) ?? own[0];
}
/** Земля меняет хозяина по договору: гарнизон уходит в ближайшую свою землю, эта остаётся пустой. Сообщает, кто, куда и сколько ушло. */
function handOver(s: GameState, id: RegionId, to: FactionId, skip: RegionId[] = []) {
  const { owner, troops } = s.regions[id];
  if (owner === to && to !== 'NEU') return;
  delete s.granted?.[id];
  s.regions[id] = { owner: to, troops: 0 };
  const where = owner === 'NEU' || !troops ? undefined : nearest(s, owner, id, skip);
  if (!where) return;
  s.regions[where].troops += troops;
  return { owner, id, where, troops };
}

/** Временные передачи: земля взята другим — забываем; союз кончился — возвращается тому, кто отдал. */
function settleLoans(s: GameState) {
  for (const [id, { from, to }] of Object.entries(s.lent ?? {}) as [RegionId, { from: FactionId; to: FactionId }][]) {
    const held = s.regions[id].owner === to;
    if (held && allied(s, from, to)) continue;
    delete s.lent![id];
    if (!held || !ownedBy(s, from).length) continue;
    handOver(s, id, from);
    proclaim(s, `🔁 Союза больше нет: «${REGIONS[id].name}» возвращается, хозяин — ${sideName(from)}.`, [from, to]);
  }
}
function lend(s: GameState, id: RegionId, to: FactionId) {
  const f = me(s);
  const no = lendBar(s, f, id, to);
  if (no) return notify(s, no);
  const { troops } = s.regions[id];
  // мои войска остаются в гостях
  s.regions[id] = { owner: to, troops: 0 };
  if (troops) reinforce(s, f, id, troops);
  (s.lent ??= {})[id] = { from: f, to };
  Object.assign(s, { selected: null, viewed: id });
  proclaim(s, `🤝 ${sideName(f)}: «${REGIONS[id].name}» передана союзнику на время (${sideName(to)}). Рекруты с неё идут ему.`, [f, to], 'event');
}
function reclaim(s: GameState, id: RegionId) {
  const loan = s.lent?.[id];
  if (!loan || loan.from !== me(s) || s.regions[id].owner !== loan.to) return notify(s, 'Эту землю ты не отдавал');
  delete s.lent![id];
  handOver(s, id, loan.from);
  s.viewed = id;
  proclaim(s, `🔁 ${sideName(loan.from)}: «${REGIONS[id].name}» возвращена от союзника (${sideName(loan.to)}).`, [loan.from, loan.to], 'event');
}

const landNames = (ids: RegionId[]) => ids.map((id) => REGIONS[id].name).join(', ');

/** a просит мира, foes его дают — одна сторона или весь альянс; demand — земли, которые они при этом уступают, give — которые отдаёт a. */
function makePeace(s: GameState, a: Side, foes: Side[], why = '', demand: RegionId[] = [], give: RegionId[] = []) {
  const moves = [
    ...foes.map((x) => ({ who: x, verb: 'отдаёт', lands: demand.filter((id) => sideOf(s, id) === x) })),
    { who: a, verb: 'возвращает', lands: give.filter((id) => lawful(s, id) !== a) },
    { who: a, verb: 'отдаёт', lands: give.filter((id) => lawful(s, id) === a) },
  ].filter(({ lands }) => lands.length);
  // кому что достанется, решаем до передачи: она меняет границы
  const gone = [...demand.map((id) => ({ id, to: taker(s, a, id), with: demand })), ...give.map((id) => ({ id, to: heir(s, foes, id), with: give }))];
  const third = [...new Set(gone.map(({ to }) => to))].filter((x) => x !== a && !foes.includes(x));
  const dead = [...new Set(gone.map(({ to }) => to))].filter((x) => !landsOf(s, x).length);
  const left = gone.map(({ id, to, with: skip }) => {
    const moved = handOver(s, id, ownerOf(to), skip);
    if (sideOf(s, id) !== to) (s.granted ??= {})[id] = to;
    return moved;
  }).filter((x) => !!x);
  const settle = (x: Side, y: Side) => {
    setRelation(s, x, y, 'peace');
    // если по расписанию впереди новая война, перемирие кончится к ней
    const next = onCourse(s) ? historyOf(s).wars.filter(([p, q, from]) => pair(p, q) === pair(x, y) && from > s.turn).map(([, , from]) => from - EARLY) : [];
    s.truces[pair(x, y)] = Math.min(s.turn + B.truceTurns, ...next);
  };
  for (const b of foes) settle(a, b);
  // страна, которую вернули на карту, не воюет с теми, кто её отпустил
  for (const x of dead) {
    comeAlive(s, x);
    for (const y of [a, ...foes]) if (x !== y && atWar(s, x, y)) settle(x, y);
  }
  // малые союзники сами не ходят и договориться не могут: мирятся вместе с покровителем, если их не держит в войне другая держава
  const followed: Side[] = [];
  const powers = livingSides(s).filter((x) => x in FACTIONS);
  // в Наполеоновских войнах у каждого свой срок мира
  if (!dated(s) || !onCourse(s)) for (const [lord, foe] of foes.flatMap((b) => [[a, b], [b, a]]))
    for (const x of livingSides(s))
      if (!(x in FACTIONS) && allied(s, x, lord) && atWar(s, x, foe) && !powers.some((p) => allied(s, x, p) && atWar(s, p, foe))) {
        settle(x, foe);
        if (!followed.includes(x)) followed.push(x);
      }
  proclaim(
    s,
    `🕊️ Мир: ${sideName(a)} и ${names(foes)}${why && ` (${why})`}. ${give.length ? 'Перемирие' : 'Каждый оставляет себе занятое, перемирие'} ходов: ${B.truceTurns}.` +
      moves.map(({ who, verb, lands }) => ` ${sideName(who)} ${verb}: ${landNames(lands)}.`).join('') +
      third.map((x) => ` ${sideName(x)} получает: ${landNames(gone.filter(({ to }) => to === x).map(({ id }) => id))}.`).join('') +
      (followed.length ? ` Мирятся и малые союзники: ${names(followed)}.` : ''),
    [a, ...foes],
  );
  for (const f of new Set(left.map((x) => x.owner)))
    if (isHuman(s, f))
      proclaim(s, `🏠 ${sideName(f)}: войска ушли из отданных земель. ${left.filter((x) => x.owner === f).map((x) => `«${REGIONS[x.id].name}» → «${REGIONS[x.where].name}»: ${men(x.troops)}`).join('; ')}.`, [f], 'plain');
}

function makeAlliance(s: GameState, a: Side, b: Side, why = '') {
  setRelation(s, a, b, 'ally');
  // компьютер вступает в войны нового союзника; человек решает сам
  const entered: Side[] = [];
  const pairs: [Side, Side][] = [];
  for (const [x, friend] of [[a, b], [b, a]]) {
    // по расписанию каждый вступает в войны в свой срок
    if (s.players.includes(x as FactionId) || onCourse(s)) continue;
    for (const foe of livingSides(s))
      if (foe !== x && atWar(s, friend, foe) && relation(s, x, foe) === 'peace' && !truceLeft(s, x, foe)) {
        setRelation(s, x, foe, 'war');
        entered.push(foe);
        pairs.push([x, foe]);
      }
  }
  proclaim(
    s,
    `🤝 Союз: ${sideName(a)} и ${sideName(b)}${why && ` (${why})`}.` + (entered.length ? ` Новый союзник вступает в войну: ${names(entered)}.` : ''),
    [a, b, ...entered],
    'good',
    { pairs },
  );
  checkVictory(s);
}

/** host пускает войска guest через свои земли. */
function grantPassage(s: GameState, guest: Side, host: Side, why = '') {
  s.passages.push(passageKey(guest, host));
  s.offers = s.offers.filter((o) => !(o.kind === 'passage' && o.from === guest && o.to === host));
  proclaim(s, `🚪 Право прохода: ${sideName(guest)}, через земли: ${sideName(host)}${why && ` (${why})`}.`, [guest, host], 'good');
}

const agree = (s: GameState, kind: OfferKind, a: Side, b: Side, why?: string, demand?: RegionId[], give?: RegionId[]) =>
  kind === 'peace' ? makePeace(s, a, [b], why, demand, give) : kind === 'ally' ? makeAlliance(s, a, b, why) : grantPassage(s, a, b, why);

function refuse(s: GameState, kind: OfferKind, from: Side, to: Side, why: string) {
  s.refusals[refusalKey(kind, from, to)] = { turn: s.turn, why };
  proclaim(s, `✋ Отказ (${KIND[kind]}), ${sideName(to)}: ${why}.`, [from, to], 'plain');
}

/**
 * Послы компьютера: каждая воюющая держава время от времени сама предлагает человеку мир. Кто не проигрывает, просит то, за что воюет;
 * кто проигрывает — готов вернуть занятое. Пока идёт история, о мире договариваются по её датам.
 */
function peaceFeelers(s: GameState) {
  if (s.scenario === 'egypt' || s.classic || onCourse(s)) return;
  for (const man of s.players) {
    if (!ownedBy(s, man).length) continue;
    const foes = bots(s).filter((x) => atWar(s, x, man) && ownedBy(s, x).length && s.turn - (s.since?.[pair(x, man)]?.turn ?? -B.envoyEvery) >= B.envoyEvery);
    // послы приезжают по очереди, не больше одного за ход
    const from = foes.find((x) => (s.turn + bots(s).indexOf(x)) % B.envoyEvery === 0);
    if (!from || forbidden(s, 'peace', from, man)) continue;
    const { lands: ask } = claims(s, from, man);
    const losing = peaceAnswer(s, from, man).yes;
    if (!losing && !ask.length) continue;
    const give = losing ? landsOf(s, from).filter((id) => lawful(s, id) === man) : [];
    if (!validDemand(s, man, ask) || !validGive(s, from, man, give)) continue;
    sendOffer(s, { kind: 'peace', from, to: man, demand: ask, give });
    proclaim(s, `📨 Предложение (мир): ${sideName(from)} → ${sideName(man)}${inWords(ask, give)}.`, [from, man], 'plain');
  }
}

/** Условия словами: что требуют и что отдают. */
const inWords = (demand: RegionId[], give: RegionId[]) => (demand.length ? `, с требованием отдать: ${landNames(demand)}` : '') + (give.length ? `, отдаст: ${landNames(give)}` : '');

function sendOffer(s: GameState, offer: Omit<Offer, 'id'>) {
  const { demand, give, ...rest } = offer;
  s.offers.push({ id: s.nextOfferId++, ...rest, ...(demand?.length ? { demand } : {}), ...(give?.length ? { give } : {}) });
}

/** Мир со всем альянсом стороны side: компьютер отвечает сразу за всех своих, каждый живой игрок — сам. agreed — кто уже согласен. */
function proposeToAll(s: GameState, f: FactionId, side: Side, demand: RegionId[], give: RegionId[], agreed: Side[] = []) {
  const foes = bloc(s, f, side);
  if (!validDemand(s, foes, demand)) return notify(s, 'Такие земли потребовать нельзя');
  if (!validGive(s, f, foes, give)) return notify(s, 'Эти земли отдать нельзя');
  const players = foes.filter((x) => isHuman(s, x as FactionId) && landsOf(s, x).length) as FactionId[];
  let why = '';
  if (players.length < foes.length) {
    const reply = termsAnswer(s, foes, f, demand, give);
    if (!reply.yes) return proclaim(s, `✋ Отказ (мир), ${names(foes)}: ${reply.why}.`, [f, ...foes], 'plain');
    why = reply.why;
  }
  const wait = players.filter((x) => !agreed.includes(x));
  if (!wait.length) return makePeace(s, f, foes, why, demand, give);
  s.offers = s.offers.filter((o) => !(o.kind === 'peace' && o.from === f && players.includes(o.to)));
  const pact = s.nextOfferId;
  for (const to of wait) sendOffer(s, { kind: 'peace', from: f, to, demand, give, all: true, pact });
  proclaim(s, `📨 Предложение (мир) всему альянсу: ${sideName(f)} → ${names(foes)}${inWords(demand, give)}.`, [f, ...foes], 'plain');
}

function diplomacy(s: GameState, deed: Deed, side: Side, demand: RegionId[] = [], give: RegionId[] = []) {
  const f = me(s);
  const no = forbidden(s, deed, f, side);
  if (no) return notify(s, no);
  if (!validDemand(s, side, demand)) return notify(s, 'Такие земли потребовать нельзя');
  if (!validGive(s, f, side, give)) return notify(s, 'Эти земли отдать нельзя');
  if (deed === 'declare') return void startWar(s, f, side);
  if (deed === 'break') {
    setRelation(s, f, side, 'peace');
    return proclaim(s, `💔 Союз разорван: ${sideName(f)} и ${sideName(side)}. Теперь между ними мир.`, [f, side]);
  }
  if (deed === 'close') {
    s.passages = s.passages.filter((p) => p !== passageKey(side, f));
    return proclaim(s, `🚪 Проход закрыт: ${sideName(side)}, через земли: ${sideName(f)}.`, [f, side]);
  }
  // выбывший игрок ответить не может: за него, как и за компьютер, решает положение на карте
  if (isHuman(s, side as FactionId) && landsOf(s, side).length) {
    // встречное предложение о том же — значит, оба согласны
    if (deed !== 'passage' && !demand.length && !give.length && s.offers.some((o) => o.kind === deed && !o.demand?.length && !o.give?.length && o.from === side && o.to === f)) return agree(s, deed, f, side);
    sendOffer(s, { kind: deed, from: f, to: side as FactionId, demand, give });
    return proclaim(s, `📨 ${deed === 'passage' ? 'Просьба о проходе' : `Предложение (${KIND[deed]})`}: ${sideName(f)} → ${sideName(side)}${inWords(demand, give)}.`, [f, side], 'plain');
  }
  const { yes, why } = deed === 'peace' ? termsAnswer(s, side, f, demand, give) : (deed === 'ally' ? allyAnswer : passageAnswer)(s, side, f);
  if (yes) agree(s, deed, f, side, why, demand, give);
  else refuse(s, deed, f, side, why);
}

function answer(s: GameState, id: number, accept: boolean, counter?: Terms) {
  const offer = s.offers.find((o) => o.id === id);
  if (!offer || offer.agreed) return;
  const { kind, from, to, demand = [], give = [], all, pact } = offer;
  // кто с кем мирится: отвечают на предложение или на чужие встречные условия
  const [asker, side] = offer.counter ? [to, from] : [from, to];
  if (accept && all && !offer.counter && s.offers.some((o) => o !== offer && o.pact === pact && !o.agreed)) {
    offer.agreed = true;
    return proclaim(s, `📨 ${sideName(to)}: согласие на мир, ждут ответа остальных.`, [from, ...bloc(s, from, to)], 'plain');
  }
  s.offers = s.offers.filter((o) => o !== offer && !(pact && o.pact === pact));
  if (accept && offer.counter && atWar(s, asker, side)) {
    if (all) proposeToAll(s, asker, side, give, demand, [side]);
    else if (validDemand(s, side, give) && validGive(s, asker, side, demand)) makePeace(s, asker, [side], '', give, demand);
    else refuse(s, kind, from, to, 'условия изменились');
    return checkVictory(s);
  }
  const foes = all ? bloc(s, from, to) : [to];
  // пока предложение ждало, мир вокруг мог измениться
  if (accept && !forbidden(s, kind, from, to) && validDemand(s, foes, demand) && (offer.course ? give.every((x) => sideOf(s, x) === from) : validGive(s, from, foes, give))) {
    if (kind === 'peace') makePeace(s, from, foes, '', demand, give);
    else agree(s, kind, from, to);
    return checkVictory(s);
  }
  if (!accept && counter && kind === 'peace' && atWar(s, asker, side) && !isHuman(s, from)) {
    // компьютер отвечает на встречные условия сразу
    if (!validDemand(s, from, counter.demand) || !validGive(s, to, from, counter.give)) return refuse(s, kind, to, from, 'такие условия невозможны');
    const reply = termsAnswer(s, from, to, counter.demand, counter.give);
    if (!reply.yes) return refuse(s, kind, to, from, reply.why);
    makePeace(s, to, [from], reply.why, counter.demand, counter.give);
    return checkVictory(s);
  }
  if (!accept && counter && kind === 'peace' && atWar(s, asker, side)) {
    // свои условия — всегда от лица того, кто отвечает; альянс считаем вокруг того, с кем он воюет
    const camp = all ? bloc(s, asker, side) : [side];
    const [ask, get] = offer.counter ? [counter.demand, counter.give] : [counter.give, counter.demand];
    if (!validDemand(s, camp, ask) || !validGive(s, asker, camp, get)) return refuse(s, kind, from, to, 'предложение отклонено');
    s.offers = s.offers.filter((o) => !(o.kind === 'peace' && o.from === to && o.to === from));
    if (offer.counter) {
      if (all) return proposeToAll(s, asker, side, ask, get);
      sendOffer(s, { kind, from: asker, to: side, demand: ask, give: get });
    } else sendOffer(s, { kind, from: to, to: from, demand: counter.demand, give: counter.give, counter: true, ...(all ? { all } : {}) });
    return proclaim(s, `📨 Встречные условия мира: ${sideName(to)} → ${sideName(from)}${inWords(counter.demand, counter.give)}.`, [from, to], 'plain');
  }
  refuse(s, kind, from, to, accept ? 'условия изменились' : 'предложение отклонено');
}

/** Против кого собирается коалиция: против Романа, а если за него никто не играет — против игрока, когда у него больше всех земель. */
export function coalitionTarget(s: GameState): FactionId | null {
  if (s.players.includes('R')) return isHuman(s, 'R') && ownedBy(s, 'R').length ? 'R' : null;
  const f = me(s);
  const own = ownedBy(s, f).length;
  return bots(s).every((x) => ownedBy(s, x).length < own) ? f : null;
}
/** Раз в несколько ходов державы, которые с сильнейшим игроком в мире, могут вступить в коалицию. Возвращает её участников. */
function gatherCoalition(s: GameState): FactionId[] {
  const target = coalitionTarget(s);
  if (!target) return [];
  const against = target === 'R' ? 'против Романа' : `против державы «${FACTIONS[target].name}»`;
  const powers = bots(s).filter((f) => ownedBy(s, f).length);
  const joined: FactionId[] = [];
  const pairs: [Side, Side][] = [];
  for (const f of powers) {
    // союзники цели и союзники её союзников в коалицию не идут
    if (relation(s, f, target) !== 'peace' || truceLeft(s, f, target) || livingSides(s).some((x) => allied(s, x, target) && allied(s, x, f))) continue;
    if (random(s) >= B.coalitionJoin) continue;
    pairs.push(...startWar(s, f, target, true));
    joined.push(f);
  }
  const members = powers.filter((f) => atWar(s, f, target));
  for (const a of members) for (const b of members) if (a < b && !allied(s, a, b) && !clash(s, a, b)) setRelation(s, a, b, 'ally');
  if (joined.length) {
    s.coalitions++;
    proclaim(s, `📜 Собрана ${s.coalitions}-я коалиция ${against}! Вступили: ${names(joined)}. Все участники: ${names(members)}.`, [...s.players], 'bad', { pairs });
  } else if (members.length) log(s, `📜 Коалиция ${against} держится (${names(members)}) и получает подкрепления.`, 'bad');
  return members;
}

function win(s: GameState, f: FactionId, winners: FactionId[] = [f]) {
  Object.assign(s, { over: true, winner: f, winners, dialog: 'victory', stories: [], offers: [], selected: null, viewed: null });
  if (multiplayer(s)) log(s, `🏆 Победа: ${names(winners)}!`, 'good');
}

function checkVictory(s: GameState) {
  if (s.over) return;
  const f = me(s);
  if (s.scenario === 'egypt') {
    if (f === 'R' && scenario(s).goals.every((id) => s.regions[id].owner === f)) return win(s, f);
  } else if (europeWon(s)) {
    // вся Европа у игрока и его союзников; если союз из нескольких людей — победили все они
    const winners = s.players.filter((p) => !s.out.includes(p) && ownedBy(s, p).length);
    return win(s, winners.includes(f) ? f : winners[0], winners);
  }
  checkOut(s);
}

/** Португальский двор уплыл в Бразилию, но через полгода союзники вернут ему Лиссабон: земель нет, а партия не кончена. */
export const comingBack = (s: GameState, f: FactionId) => onCourse(s) && Object.values(historyOf(s).course).some((steps) => steps.some((x) => x.who === f && x.turn > s.turn && x.turn <= s.turn + 2 * GRACE));

/** Игра на нескольких: державы без земель выбывают, последняя оставшаяся побеждает. */
function checkOut(s: GameState) {
  if (!multiplayer(s) || s.over) return;
  for (const f of s.players) {
    if (s.out.includes(f) || ownedBy(s, f).length || comingBack(s, f)) continue;
    s.out.push(f);
    s.offers = s.offers.filter((o) => o.from !== f && o.to !== f);
    log(s, `☠️ ${FACTIONS[f].name} выбывает из игры.`, 'bad');
  }
  const left = s.players.filter((f) => !s.out.includes(f));
  if (left.length === 1) win(s, left[0]);
  else if (!left.length) Object.assign(s, { over: true, dialog: 'defeat', ending: 'waterloo' });
}

/** Провозглашает союзы, чьи земли все у Романа, и распускает те, что развалились. */
function updateUnions(s: GameState) {
  if (s.scenario !== 'europe') return;
  for (const id of UNION_IDS) {
    const { name, parts, bonus, withAllies } = UNIONS[id];
    const whole = parts.every((p) => s.regions[p].owner === 'R' || (withAllies && allied(s, 'R', sideOf(s, p))));
    const formed = s.unions.includes(id);
    if (whole && !formed) {
      s.unions.push(id);
      log(s, `🦅 Провозглашено «${name}»! Каждый ход +${men(bonus * scenario(s).pace)} рекрутов, пока все его земли у Романа${withAllies ? ' и его союзников. В землях малых союзников теперь можно набирать войска, и рекруты с них идут Роману' : ''}.`, 'good');
      notify(s, `🦅 ${name}!`, [30, 60, 30, 60, 30]);
    } else if (!whole && formed) {
      s.unions = s.unions.filter((u) => u !== id);
      log(s, `💔 «${name}» распалось: часть его земель больше не с Романом.`, 'bad');
    }
  }
}

/* ---------- ход противников ---------- */

function enemiesTurn(s: GameState) {
  if (onCourse(s)) {
    const why = deviation(s);
    if (why) goAstray(s, why);
  }
  const at = (id: RegionId) => s.regions[id];
  const coalition = s.scenario === 'europe' && !onCourse(s) && s.turn % B.coalitionEvery === 0 ? gatherCoalition(s) : [];
  sendHome(s);
  settleLandings(s);
  /** Кто сейчас в окружении; после каждой взятой земли считаем заново. */
  let cut = pockets(s);
  /** Как оборону видит нападающий: окружённые слабее. */
  const wall = (id: RegionId, f: FactionId) => resistance(s, id, f, cut);

  /** Удар компьютера: n солдат, которых уже нет в земле id; туда же отступают. */
  const aiStrike = (faction: FactionId, id: RegionId, n: number, targetId: RegionId, power = 1) => {
    const target = at(targetId);
    const defender = sideOf(s, targetId);
    const human = isHuman(s, target.owner);
    const held = defence(s, targetId, faction);
    const result = battle(s, n, held, faction === 'R', fortress(s, targetId, faction), human || (target.owner === 'R' && s.scenario === 'europe'), stands(s, targetId), false, power, guardPower(s, targetId, faction, cut));
    const whom = defender === 'R' ? 'Романа' : `стороны «${sideName(defender)}»`;
    if (result.won) {
      cut = pockets(s);
      const freed = take(s, faction, targetId, result.left);
      carryLine(s, faction, id, targetId);
      cut = pockets(s);
      if (!freed)
        log(s, `🔥 ${FACTIONS[faction].name}: «${REGIONS[targetId].name}» отбита у ${whom}!`, human ? 'bad' : 'plain');
      if (!human && !landsOf(s, defender).length) log(s, `🏳️ ${sideName(defender)}: капитуляция перед державой «${FACTIONS[faction].name}»!`);
    } else {
      holdOut(s, targetId, faction, result.left);
      reinforce(s, faction, id, result.retreat);
      log(
        s,
        `🛡️ ${FACTIONS[faction].name}: атака на «${REGIONS[targetId].name}» отбита, ${defender === 'R' ? 'Роман' : sideName(defender)} держится, потери: ${men(held - result.left)}.`,
        human ? 'good' : 'plain',
      );
    }
  };

  for (const faction of bots(s)) {
    // десанты прошлого хода: высаживаются, а если берег успели укрепить — уходят
    // кто сошёл на берег или вернулся с моря, до следующего хода стоит, как и у людей
    const landed = new Set<RegionId>();
    for (const l of (s.landings ?? []).filter((x) => x.owner === faction && x.turn < s.turn)) {
      if (!ownedBy(s, faction).length) continue;
      landed.add(l.to);
      if (stepAshore(s, l)) continue;
      const port = berth(s, l);
      if (port) landed.add(port);
      if (!port || !atWar(s, faction, sideOf(s, l.to)) || l.troops <= wall(l.to, faction) * (stronghold(s, l.to) ? B.aiCapitalRatio : B.aiAttackRatio)) {
        sailHome(s, l, 'берег защищён');
        continue;
      }
      leaveSea(s, [l]);
      aiStrike(faction, port, l.troops, l.to);
    }
    const mine = ownedBy(s, faction);
    if (!mine.length) continue;
    tendLines(s, faction);
    cut = pockets(s);
    if (onCourse(s)) {
      followHistory(s, faction, landed, (id, n, to, power) => aiStrike(faction, id, n, to, power), () => cut);
      starve(s, faction);
      continue;
    }
    // Роман под управлением компьютера: гений в бою и несколько ударов за ход
    const roman = faction === 'R';
    let attacks = roman ? B.romanAiAttacks : 1;
    const foe = (id: RegionId) => atWar(s, faction, sideOf(s, id));
    // корпуса, которые стоят в чужих землях, бьют оттуда так же, как из своих
    const camps = s.classic ? [] : (Object.keys(s.guests) as RegionId[]).filter((id) => s.guests[id]?.[faction]);
    const reach = new Map([...mine, ...camps].map((id) => [id, [...routes(s, id, faction).keys()]]));
    const around = new Map(mine.map((id) => [id, throughHost(s, faction, id, foe)]));
    const border = mine.filter((id) => reach.get(id)!.some(foe) || around.get(id)!.length);
    // войны рядом нет — рекруты встают у границ, а не в глубине страны
    const edge = mine.filter((id) => reach.get(id)!.some((n) => sideOf(s, n) !== faction));
    // в окружение подкреплений не привезти
    const trapped = cut(faction);
    const free = (ids: RegionId[]) => (ids.every((id) => trapped.has(id)) ? ids : ids.filter((id) => !trapped.has(id)));
    const pool = border.length ? border : edge.length ? edge : [...mine];
    // коалиция: подкрепления на три самые слабые приграничные земли (земель стало больше — не на каждую)
    if (coalition.includes(faction)) for (const id of free([...pool]).sort((x, y) => at(x).troops - at(y).troops).slice(0, 3)) {
      at(id).troops += B.coalitionTroops;
    }

    let recruits = botRecruits(s, faction);
    // к берегу идёт чужой десант: до половины рекрутов встаёт там
    const alarm = (id: RegionId) => (s.landings ?? []).reduce((sum, l) => sum + (l.to === id && atWar(s, faction, l.owner) ? l.troops : 0), 0);
    for (let guard = Math.floor(recruits / 4); guard > 0; guard--) {
      const shore = mine.find((id) => alarm(id) && alarm(id) >= at(id).troops);
      if (!shore) break;
      at(shore).troops++;
      recruits--;
    }
    // сколько людей даст провинция за ход, зависит от населения — как и у игроков
    const drafted = new Map<RegionId, number>();
    const room = (id: RegionId) => s.classic || (drafted.get(id) ?? 0) < draftCap(id, trapped.has(id));
    while (recruits-- > 0) {
      const open = pool.filter(room);
      const id = (open.length ? open : mine.some(room) ? mine.filter(room) : free(mine)).reduce((a, b) => (at(b).troops < at(a).troops ? b : a));
      at(id).troops++;
      drafted.set(id, (drafted.get(id) ?? 0) + 1);
    }

    for (const id of [...mine, ...camps]) {
      const abroad = at(id).owner !== faction;
      const troops = force(s, faction, id);
      if (troops < 4 || landed.has(id)) continue;
      const power = vigour(cut, faction, id);
      const ratioOf = (x: RegionId) => stronghold(s, x) ? B.aiCapitalRatio : B.aiAttackRatio;
      const goals = reach
        .get(id)!
        .filter((x) => foe(x) && !(abroad && crossing(s, id, x, faction)))
        .sort((a, b) => wall(a, faction) - wall(b, faction));
      // окружённая армия сначала ищет, где пробиться к своим
      const out = trapped.has(id) ? goals.find((x) => troops * power > wall(x, faction) * ratioOf(x) && neighbors(s, x).some((n) => at(n).owner === faction && !cut(faction).has(n))) : undefined;
      // враг за землёй, где пропускают: сначала войти в неё, ударить можно только следующим ходом
      const detour = goals.length ? undefined : throughHost(s, faction, id, foe).sort((a, b) => wall(a.to, faction) - wall(b.to, faction))[0];
      const targetId = out ?? goals[0] ?? detour?.to;
      if (!targetId) continue;
      const ratio = ratioOf(targetId);
      const sea = detour ? null : crossing(s, id, targetId, faction);
      const chance = (sea && s.scenario !== 'egypt' ? B.aiLanding : 1) * (roman ? B.romanAiChance : s.scenario === 'egypt' ? B.egyptAiAttackChance : s.classic ? B.classicAiAttackChance : B.aiAttackChance);
      if (!out && (troops * power <= wall(targetId, faction) * ratio + 2 || random(s) >= (detour ? (s.scenario === 'seven' || chapterOf(s.scenario) ? B.sevenApproach : B.aiApproach) : chance))) continue;

      // пустую землю занимает половина армии, другая прикрывает свою
      const n = defence(s, targetId, faction) ? troops : Math.ceil(troops / 2);
      if (sea) embark(s, faction, id, targetId, n, sea);
      else if (detour) {
        reinforce(s, faction, id, -n);
        carryLine(s, faction, id, detour.via);
        reinforce(s, faction, detour.via, n);
        landed.add(detour.via);
        continue; // это ещё не атака
      } else {
        reinforce(s, faction, id, -n);
        aiStrike(faction, id, n, targetId, power);
      }
      if (--attacks <= 0) break; // обычная держава атакует не больше раза за ход
    }
    helpAllies(s, faction, reach, landed);
    if (border.length) closeRanks(s, faction, reach, border, landed);
    starve(s, faction);
  }

  for (const id of lands(s)) {
    const land = at(id);
    if (land.owner === 'NEU' && land.troops && s.turn % (s.scenario === 'seven' || chapterOf(s.scenario) || onCourse(s) ? B.sevenNeutralEvery : B.neutralEvery) === 0) {
      land.troops++;
    }
    // слишком большие вражеские армии голодают
    if (!isHuman(s, land.owner) && land.troops > B.supplyLimit) land.troops -= Math.ceil((land.troops - B.supplyLimit) * B.starvation);
  }
}

/** Рекруты компьютера целыми отрядами: доли копятся до следующего хода. */
function botRecruits(s: GameState, f: FactionId) {
  const n = botIncome(s, f);
  const all = n + (s.carry?.[f] ?? 0);
  s.carry = { ...s.carry, [f]: all % 1 };
  return Math.floor(all);
}

/* ---------- Семилетняя война: ход истории ---------- */

/** Дальше каждый за себя: компьютер больше не держится учебника. */
function goAstray(s: GameState, why: string) {
  s.astray = why;
  if (s.scenario === 'europe' && s.turn < THIRD) thirdCoalition(s);
  proclaim(s, `🧭 История пошла другим путём: ${why}. Дальше державы воюют по обстановке.`, [...s.players], 'bad');
}
/** Роман не стал ждать 1805 года — не ждёт и Европа. Живых игроков, кроме самого Романа, в чужие войны не втягиваем. */
function thirdCoalition(s: GameState) {
  const pairs: [Side, Side][] = [];
  const now = startingRelations();
  // Голландия и Швейцария в большую войну за Романа не идут
  for (const x of ['NED', 'SWI']) if (allied(s, 'R', x) && !now[pair('R', x)]) {
    setRelation(s, 'R', x, 'peace');
    proclaim(s, `💔 ${sideName(x)} не хочет такой войны и остаётся в стороне.`, ['R'], 'bad');
  }
  for (const [key, rel] of Object.entries(now)) {
    const [a, b] = key.split('|');
    if (relation(s, a, b) !== 'peace' || truceLeft(s, a, b) || [a, b].some((x) => x !== 'R' && isHuman(s, x as FactionId))) continue;
    if (!landsOf(s, a).length || !landsOf(s, b).length) continue;
    setRelation(s, a, b, rel!);
    if (rel === 'war') pairs.push(a === 'R' ? [b, a] : [a, b]);
  }
  if (pairs.length) proclaim(s, `📜 Против Романа собралась Третья коалиция: ${names([...new Set(pairs.map(([x]) => x))])}.`, [...s.players], 'bad', { pairs });
}
/** Земля досталась тому, кому должна была: строка летописи или сюжетное окно. */
function remember(s: GameState, id: RegionId) {
  const steps = (historyOf(s).course[id] ?? []).filter((x) => x.turn <= s.turn + EARLY && holder(s, id, x) === sideOf(s, id));
  // сначала то, чему пора сейчас: у следующего дела хозяин может быть тот же
  const now = stepOf(s, id, s.turn);
  const step = now && steps.includes(now) && !s.flags.includes(`${id}:${now.turn}`) ? now : steps.at(-1);
  const flag = `${id}:${step?.turn}`;
  // взяли раньше срока — засчитываем, только если это не прошлое дело: Москва у Романа всего месяц
  if (!step || (stepOf(s, id, s.turn) !== step && stepOf(s, id, s.turn + EARLY) !== step) || s.flags.includes(flag)) return;
  s.flags.push(flag);
  if (step.story) scene(s, step.story);
  else if (step.as) log(s, `📖 ${step.as}.`, 'event');
}

/** Начало месяца: войны и события, которые случились бы и без игрока. */
function sevenNews(s: GameState) {
  // предложения компьютера ждут ответа один круг
  s.offers = s.offers.filter((o) => s.players.includes(o.from));
  if (s.astray && s.turn === 1) return;
  outbreaks(s);
  if (s.turn === WARS_ALLY && s.regions[CAPITALS.POR!].owner === 'POR' && !allied(s, 'GBR', 'POR') && relation(s, 'GBR', 'POR') === 'peace' && !clash(s, 'GBR', 'POR')) {
    setRelation(s, 'GBR', 'POR', 'ally');
    proclaim(s, `🤝 Союз: ${sideName('GBR')} и ${sideName('POR')} (старейший союз Европы).`, ['GBR', 'POR'], 'good');
  }
  if (s.turn === turnAt(1762, 1)) scene(s, 'elizabeth');
  if (s.turn >= turnAt(1762, 5)) for (const f of ['RUS', 'SWE'] as const) statusQuo(s, f);
  if (s.astray) return;
  annals(s);
}
/** Летопись месяца. */
function annals(s: GameState) {
  for (const { turn, text, holds = [], raid, story, at, fight } of historyOf(s).chronicle) {
    if (turn !== s.turn || !holds.every(([id, f]) => s.regions[id].owner === f)) continue;
    const berlin = s.regions.pru;
    if (raid) {
      if (berlin.owner !== 'PRU' || !atWar(s, 'PRU', 'AUT')) continue;
      if (isHuman(s, 'PRU') && berlin.troops >= B.berlinGuard) {
        log(s, '📖 Враг подошёл к Берлину, но гарнизон был наготове, и набег не удался.', 'good');
        continue;
      }
      berlin.troops = Math.max(0, berlin.troops - raid);
    }
    if (at && fight) clashAt(s, at, fight);
    if (story) scene(s, story);
    else log(s, `📖 ${text}.`, 'event');
  }
}
/** Войны, которым пришёл срок. */
function outbreaks(s: GameState) {
  const { wars } = historyOf(s);
  for (const [i, [a, b, from, to]] of wars.entries()) {
    // отказалась нападать Пруссия под началом человека — вместо неё начинает компьютер
    const late = !!s.astray && b === 'AUT';
    if (s.turn < from + (late ? EARLY : 0) || s.turn >= to || atWar(s, a, b) || allied(s, a, b)) continue;
    const again = wars.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a)) !== i;
    // перемирие прошлой войны новой по расписанию не мешает
    if (truceLeft(s, a, b) && !again) continue;
    const flag = `war:${a}|${b}${again ? `@${from}` : ''}`;
    const starter = late && isHuman(s, a as FactionId) ? b : a;
    if (s.flags.includes(flag) || isHuman(s, starter as FactionId) || !landsOf(s, a).length || !landsOf(s, b).length) continue;
    s.flags.push(flag);
    delete s.truces[pair(a, b)];
    setRelation(s, a, b, 'war');
    proclaim(s, `⚔️ Объявлена война: ${sideName(starter)} → ${sideName(starter === a ? b : a)}.`, [a, b], isHuman(s, a as FactionId) || isHuman(s, b as FactionId) ? 'bad' : 'event', { by: starter, pairs: [starter === a ? [a, b] : [b, a]] });
  }
}
/** Битва, после которой земля осталась у прежнего хозяина: потери армий в ней и рядом. Армии людей не трогаем: они воюют сами. */
function clashAt(s: GameState, at: RegionId, fight: NonNullable<History['chronicle'][number]['fight']>) {
  for (const [f, share] of Object.entries(fight) as [FactionId, number][]) {
    if (isHuman(s, f)) continue;
    for (const id of f === 'NEU' ? [at] : [at, ...neighbors(s, at)]) {
      const n = Math.floor(force(s, f, id) * share);
      if (n) reinforce(s, f, id, -n);
    }
  }
}

/* ---------- Наполеоновские войны: союзы, миры и передел Европы по расписанию ---------- */

function napoleonNews(s: GameState) {
  s.offers = s.offers.filter((o) => s.players.includes(o.from));
  if (!onCourse(s)) return;
  // сначала кончается старое, потом начинается новое
  for (const war of historyOf(s).wars) if (s.turn >= war[3] && atWar(s, war[0], war[1]) && !scheduled(s, war[0], war[1])) armistice(s, war);
  bonds(s);
  cessions(s);
  outbreaks(s);
  annals(s);
}
/** Союзы и право прохода. С человеком держава договаривается предложением, малые страны идут за ним сами. */
function bonds(s: GameState) {
  const { allies, passages } = historyOf(s);
  const there = (a: Side, b: Side) => landsOf(s, a).length > 0 && landsOf(s, b).length > 0;
  for (const term of allies) {
    const [a, b] = term;
    const other = allies.some((x) => x !== term && x[0] === a && x[1] === b && inForce(s, x));
    if (!inForce(s, term) && s.turn >= term[3] && s.turn < term[3] + GRACE && !other && allied(s, a, b)) {
      setRelation(s, a, b, 'peace');
      proclaim(s, `💔 Союза больше нет: ${sideName(a)} и ${sideName(b)}.`, [a, b], 'bad');
    }
  }
  for (const term of allies) {
    const [a, b, from] = term;
    const flag = `ally:${a}|${b}@${from}`;
    if (!inForce(s, term) || s.flags.includes(flag) || relation(s, a, b) !== 'peace' || !there(a, b)) continue;
    const people = [a, b].filter((x) => isHuman(s, x as FactionId));
    if (people.length && [a, b].every((x) => x in FACTIONS)) {
      s.flags.push(flag);
      if (people.length > 1) continue;
      const [bot, man] = people[0] === a ? [b, a] : [a, b];
      sendOffer(s, { kind: 'ally', from: bot as FactionId, to: man as FactionId });
      proclaim(s, `📨 Предложение (союз): ${sideName(bot)} → ${sideName(man)}.`, [bot, man], 'plain');
      continue;
    }
    s.flags.push(flag);
    delete s.truces[pair(a, b)];
    setRelation(s, a, b, 'ally');
    proclaim(s, `🤝 Союз: ${sideName(a)} и ${sideName(b)}.`, [a, b], 'good');
  }
  for (const term of passages) {
    const key = passageKey(term[0], term[1]);
    if (inForce(s, term)) {
      if (!s.passages.includes(key) && !atWar(s, term[0], term[1])) s.passages.push(key);
    } else if (s.turn === term[3]) s.passages = s.passages.filter((x) => x !== key);
  }
}
/** Земли, которые в этом месяце по договору должны перейти от a к b. */
const ceded = (s: GameState, a: Side, b: Side) =>
  lands(s).filter((id) => {
    const step = stepOf(s, id, s.turn);
    return step?.leave === 'treaty' && sideOf(s, id) === a && holder(s, id, step) === b;
  });
/** Срок войны вышел. Компьютеры мирятся сами, человеку враг предлагает мир на условиях истории. */
function armistice(s: GameState, [a, b, , to]: History['wars'][number]) {
  const [x, y] = [isHuman(s, a as FactionId), isHuman(s, b as FactionId)];
  if (!landsOf(s, a).length || !landsOf(s, b).length || (!x && !y)) {
    setRelation(s, a, b, 'peace');
    return log(s, `🕊️ Мир: ${sideName(a)} и ${sideName(b)}.`, 'event');
  }
  if ((x && y) || s.turn > to + EARLY) return;
  const [from, man] = x ? [b, a] : [a, b];
  if (!(from in FACTIONS)) return makePeace(s, from, [man]);
  sendOffer(s, { kind: 'peace', from: from as FactionId, to: man as FactionId, demand: ceded(s, man, from), give: ceded(s, from, man), course: true });
  proclaim(s, `📨 Предложение (мир): ${sideName(from)} → ${sideName(man)}, на условиях истории.`, [from, man], 'plain');
}
/** Мирные договоры, присоединения и Венский конгресс: земли меняют хозяев без боя. У человека их силой не отнимают, но занятую Францию союзники возвращают Бурбонам. */
function cessions(s: GameState) {
  for (const id of lands(s)) {
    const step = stepOf(s, id, s.turn);
    if (step?.leave !== 'treaty') continue;
    const to = holder(s, id, step);
    const from = sideOf(s, id);
    const mine = isHuman(s, s.regions[id].owner);
    if (from === to || (mine && !(step.loss && from !== 'R')) || (!step.loss && atWar(s, from, to) && isHuman(s, to as FactionId))) continue;
    const { troops } = s.regions[id];
    if (step.join) s.regions[id].troops = 0;
    else if (step.loss && !mine) s.regions[id].troops = Math.floor(troops * (1 - step.loss));
    settle(s, id, to, step.troops);
    if (step.join) s.regions[id].troops = troops;
    remember(s, id);
  }
}
/** Земля переходит стороне: державе или малому государству, даже если раньше была не его. */
function settle(s: GameState, id: RegionId, to: Side, troops = 1) {
  handOver(s, id, ownerOf(to));
  if (ownerOf(to) !== 'NEU') return;
  if (sideOf(s, id) !== to) (s.granted ??= {})[id] = to;
  s.regions[id].troops = troops;
}
/** Когда Португалия просит помощи у Британии. */
const WARS_ALLY = turnAt(1762, 5);
/** Пётр III мирится с Фридрихом и возвращает всё занятое, за ним Швеция. С человеком о том же договариваются предложением. */
function statusQuo(s: GameState, f: 'RUS' | 'SWE') {
  if (!atWar(s, f, 'PRU') || !landsOf(s, f).length || !landsOf(s, 'PRU').length) return;
  const [mine, theirs] = [landsOf(s, f).filter((id) => lawful(s, id) === 'PRU'), landsOf(s, 'PRU').filter((id) => lawful(s, id) === f)];
  const [a, b] = [f, 'PRU'] as const;
  if (!isHuman(s, a) && !isHuman(s, b)) return makePeace(s, a, [b], f === 'RUS' ? 'Пётр III преклоняется перед Фридрихом' : 'без России воевать незачем', theirs, mine);
  if (isHuman(s, a) && isHuman(s, b)) return;
  if (s.turn > turnAt(1762, 5) + EARLY) return;
  const [from, to] = isHuman(s, a) ? [b, a] : [a, b];
  const [ask, give] = from === a ? [theirs, mine] : [mine, theirs];
  sendOffer(s, { kind: 'peace', from, to, demand: ask, give });
  proclaim(s, `📨 Предложение (мир): ${sideName(from)} → ${sideName(to)}, каждому его прежние земли.`, [from, to], 'plain');
}

/** Ход державы компьютера, пока всё как в учебнике: набрать людей, подвести армии к месту и ударить в срок. */
function followHistory(s: GameState, f: FactionId, landed: Set<RegionId>, hit: (id: RegionId, n: number, to: RegionId, power: number) => void, cut: () => Pockets) {
  const open = (id: RegionId) => sideOf(s, id) === f || welcome(s, f, sideOf(s, id));
  const posted = historyOf(s).posts.length > 0;
  const camps = () => (Object.keys(s.regions) as RegionId[]).filter((id) => force(s, f, id) > 0);
  // срок вышел, а в истории отсюда ушли сами
  for (const id of ownedBy(s, f)) {
    const step = stepOf(s, id, s.turn);
    if (step?.leave === 'march' && step.who !== f && lawful(s, id) !== f) retreat(s, f, id, holder(s, id, step), open, step.loss);
  }
  const tasks = tasksOf(s, f, LEAD);
  /** Сколько шагов от каждой земли до цели: по своим и по тем, где пускают. Последний шаг — по суше, если она есть. */
  const walk = (goal: RegionId) => {
    const near = neighbors(s, goal);
    const dry = near.filter((id) => open(id) && !crossing(s, id, goal, f, []));
    const from = (first: RegionId[]) => {
      const steps = new Map<RegionId, number>(first.map((id) => [id, 1]));
      for (const id of steps.keys()) for (const n of neighbors(s, id)) if (!steps.has(n) && n !== goal && open(n)) steps.set(n, steps.get(id)! + 1);
      return steps;
    };
    const land = from(dry);
    // посуху к цели не дойти ни одной армии — плывём
    const sea = !dry.length || (posted && !camps().some((id) => land.has(id)));
    return { steps: sea ? from(near.filter(open)) : land, sea };
  };
  const plans = tasks.map((task) => ({ ...task, steps: walk(task.id).steps }));

  // рекруты — ближе к следующему делу; армия больше исторической не растёт, пока не пришлось воевать с человеком
  const fighting = s.players.some((p) => isHuman(s, p) && atWar(s, f, p) && (!posted || atBorder(s, f, (x) => x === p)));
  let recruits = botRecruits(s, f);
  // в большой войне у врага человека есть и другие дела по расписанию: без предела он сорвал бы их союзникам
  const most = strengthOf(s, f) * (!fighting ? 1 : chapterOf(s.scenario) ? B.courseRally : Infinity);
  recruits = Math.min(recruits, Math.max(0, Math.ceil(most) - troopsOf(s, f)));
  const drafted = new Map<RegionId, number>();
  const trapped = cut()(f);
  const mine = ownedBy(s, f).filter((id) => !trapped.has(id));
  const posts = historyOf(s).posts.filter((p) => p.f === f && s.turn >= p.from - EARLY && s.turn <= p.to && open(p.id));
  const steps = plans[0]?.steps ?? (posts[0] && walk(posts[0].id).steps);
  const depot = [...mine].sort((a, b) => (steps ? (steps.get(a) ?? 99) - (steps.get(b) ?? 99) : Number(b === CAPITALS[f]) - Number(a === CAPITALS[f])));
  while (recruits-- > 0) {
    const id = depot.find((x) => (drafted.get(x) ?? 0) < draftCap(x)) ?? depot[0];
    if (!id) break;
    s.regions[id].troops++;
    drafted.set(id, (drafted.get(id) ?? 0) + 1);
  }

  /** Кто уже ходил или занят другим делом. */
  const busy = new Map<RegionId, number>([...landed].map((id) => [id, force(s, f, id)]));
  const free = (id: RegionId) => Math.max(0, force(s, f, id) - (busy.get(id) ?? 0) - (id === CAPITALS[f] ? B.courseGuard : 0));
  for (const { id: goal, step } of plans) {
    // прошлый удар мог открыть новую дорогу
    const { steps, sea } = walk(goal);
    const due = step.turn <= s.turn || (sea && step.turn <= s.turn + 1);
    const enemy = sideOf(s, goal);
    if (due && !atWar(s, f, enemy)) continue;
    const wall = resistance(s, goal, f, cut());
    const foe = isHuman(s, enemy as FactionId);
    const need = Math.max(2, Math.ceil(wall * B.courseMass) + 1);
    const armies = camps().filter((id) => steps.get(id)! <= B.courseReach && free(id)).sort((a, b) => steps.get(a)! - steps.get(b)! || force(s, f, b) - force(s, f, a));
    let sum = 0;
    const ready: Army[] = [];
    const later: Army[] = [];
    for (const id of armies) {
      // кому в этом месяце идти дальше, бьют всеми, кто рядом
      const all = step.through && steps.get(id) === 1;
      if (sum >= need && !all) break;
      // до срока далеко — армия ждёт на месте и может заняться другим
      if (posted && step.turn - s.turn > Math.ceil(steps.get(id)! / B.courseMarch) + 1) continue;
      const size = all ? free(id) : Math.min(free(id), need - sum);
      sum += size;
      (steps.get(id) === 1 ? ready : later).push({ from: id, size });
    }
    const at = ready.reduce((n, a) => n + a.size, 0);
    // компьютер против компьютера бьётся при том же перевесе, что в истории: числом не задавить, но и чуда больше чем в courseEdge раз не бывает
    const base = at / Math.max(0.5, wall);
    const power = foe ? 1 : Math.min(B.courseEdge, Math.max(1 / B.courseEdge, B.courseRatio / base));
    if (due && at && base * power >= (foe ? B.aiAttackRatio : B.courseLeast)) {
      const main = ready.reduce((a, b) => (b.size > a.size ? b : a));
      if (sea) {
        if (!(s.landings ?? []).some((l) => l.owner === f && l.to === goal)) embark(s, f, main.from, goal, main.size, [main.from, goal]);
        continue;
      }
      for (const { from, size } of ready) reinforce(s, f, from, -size);
      hit(main.from, at, goal, power);
      // земля, откуда били, и взятая до следующего хода стоят
      for (const id of step.through ? [] : posted ? [goal] : [goal, main.from]) busy.set(id, force(s, f, id));
      continue;
    }
    for (const { from, size } of ready) busy.set(from, (busy.get(from) ?? 0) + size);
    for (const { from, size } of later) march(from, size, steps);
  }
  // остальные идут туда, где армия стояла в те месяцы
  for (const { id: goal, size } of posts) {
    busy.set(goal, Math.max(busy.get(goal) ?? 0, Math.min(size, force(s, f, goal))));
    const { steps } = walk(goal);
    let lack = size - force(s, f, goal);
    for (const id of camps().filter((id) => id !== goal && steps.has(id) && free(id)).sort((a, b) => steps.get(a)! - steps.get(b)!)) {
      if (lack <= 0) break;
      const n = Math.min(lack, free(id));
      march(id, n, steps, goal);
      lack -= n;
    }
  }
  /** Часть армии идёт к цели; дошла — до следующего хода стоит. */
  function march(from: RegionId, size: number, steps: Map<RegionId, number>, goal?: RegionId) {
    let here = from;
    for (let i = 0; i < B.courseMarch && here !== goal; i++) {
      if (steps.get(here) === 1) {
        if (goal) here = goal;
        break;
      }
      here = neighbors(s, here).filter((n) => steps.has(n)).sort((a, b) => steps.get(a)! - steps.get(b)!)[0];
    }
    reinforce(s, f, from, -size);
    carryLine(s, f, from, here);
    reinforce(s, f, here, size);
    busy.set(here, (busy.get(here) ?? 0) + size);
  }
}
/** Армия уходит из занятой земли без боя: в ближайшую свою или туда, где пускают. */
function retreat(s: GameState, f: FactionId, id: RegionId, to: Side, open: (id: RegionId) => boolean, loss = 0) {
  const troops = Math.ceil(s.regions[id].troops * (1 - loss));
  const near = neighbors(s, id).filter(open).sort((a, b) => Number(s.regions[b].owner === f) - Number(s.regions[a].owner === f))[0] ?? camp(s, f);
  s.regions[id] = { owner: ownerOf(to), troops: 0 };
  if (near && troops) {
    carryLine(s, f, id, near);
    reinforce(s, f, near, troops);
  }
  log(s, `🏳️ ${sideName(f)}: армия ушла из «${REGIONS[id].name}», земля снова у своего хозяина (${sideName(to)}).`);
  remember(s, id);
}
/** Мир подписан. В 1763-м всем вернули их земли, в 1815-м границы уже поделил конгресс; история свернула — каждый остаётся при своём. */
function finishHistory(s: GameState) {
  const chapter = chapterOf(s.scenario);
  if (s.scenario === 'europe') {
    s.relations = {};
    log(s, '🕊️ Второй Парижский мир: Европа поделена заново, Роман на острове Святой Елены.', 'event');
  } else if (chapter && onCourse(s)) {
    // договоры уже поделили земли в свой срок
    s.relations = {};
    log(s, `🕊️ ${chapter.peace.log}`, 'event');
  } else if (onCourse(s)) {
    for (const id of lands(s)) {
      const owner = lawfulOwner(s, id);
      if (s.regions[id].owner !== owner) handOver(s, id, owner);
    }
    s.relations = {};
    log(s, '🕊️ Губертусбург и Париж: мир подписан, границы в Европе те же, что и до войны. Силезия остаётся за Пруссией, Минорка возвращается к Британии.', 'event');
  } else log(s, '🕊️ Державы устали воевать и подписали мир: каждый остаётся при том, что занял.', 'event');
  const winners = s.players.filter((f) => isHuman(s, f) && aimMet(s, f));
  if (winners.length) return win(s, winners[0], winners);
  Object.assign(s, { over: true, dialog: 'treaty', ending: 'treaty', stories: [], offers: [], selected: null, viewed: null });
}

/** Враги за соседней чужой землёй, где державу пускают: через какую землю к кому можно выйти посуху. */
function throughHost(s: GameState, f: FactionId, from: RegionId, foe: (id: RegionId) => boolean) {
  if (s.classic || s.scenario === 'egypt') return [];
  const byLand = (a: RegionId, b: RegionId) => !crossing(s, a, b, f, []);
  return neighbors(s, from)
    .filter((via) => s.regions[via].owner !== f && welcome(s, f, sideOf(s, via)) && byLand(from, via))
    .flatMap((via) => neighbors(s, via).filter((to) => foe(to) && byLand(via, to)).map((to) => ({ via, to })));
}

/** Идёт война — тыловые армии компьютера подтягиваются к границе с врагом. Столичный гарнизон остаётся на месте. */
function closeRanks(s: GameState, f: FactionId, reach: Map<RegionId, RegionId[]>, border: RegionId[], landed: Set<RegionId>) {
  if (s.classic || s.scenario === 'egypt') return;
  const own = (id: RegionId) => s.regions[id].owner === f;
  // сколько шагов от границы по своим землям
  const steps = new Map(border.map((id) => [id, 0]));
  for (const id of steps.keys()) for (const n of neighbors(s, id)) if (own(n) && !steps.has(n)) steps.set(n, steps.get(id)! + 1);
  const rear = [...steps.keys()].filter((id) => steps.get(id) && own(id) && s.regions[id].troops && id !== CAPITALS[f] && !landed.has(id));
  // ближние к границе идут первыми: иначе одна армия прошла бы за ход несколько раз
  for (const id of rear) {
    const to = (reach.get(id) ?? []).filter((x) => own(x) && steps.has(x) && steps.get(x)! < steps.get(id)!).sort((a, b) => steps.get(a)! - steps.get(b)! || s.regions[a].troops - s.regions[b].troops)[0];
    if (!to) continue;
    const n = Math.min(s.regions[id].troops, B.supplyLimit - s.regions[to].troops);
    if (n <= 0) continue;
    reinforce(s, f, id, -n);
    carryLine(s, f, id, to);
    reinforce(s, f, to, n);
  }
}

/** Компьютер шлёт тыловую армию к союзнику, которому угрожает враг (далеко — за несколько ходов через союзные земли), и забирает её, когда враг ушёл. */
function helpAllies(s: GameState, f: FactionId, reach: Map<RegionId, RegionId[]>, landed: Set<RegionId>) {
  if (s.classic || s.scenario === 'egypt') return;
  const foesNear = (id: RegionId) => neighbors(s, id).filter((n) => atWar(s, f, sideOf(s, n)));
  const all = (id: RegionId) => guestsIn(s, id).reduce((sum, [, n]) => sum + n, s.regions[id].troops);
  const ally = (id: RegionId) => allied(s, f, sideOf(s, id));
  const inDanger = (id: RegionId) => ally(id) && all(id) < B.supplyLimit && foesNear(id).some((x) => s.regions[x].troops > all(id));
  // сколько шагов по своим и союзным землям до той, где нужна помощь
  const steps = new Map(lands(s).filter(inDanger).map((id) => [id, 0]));
  for (const id of steps.keys())
    for (const n of neighbors(s, id)) if (steps.get(id)! < B.helpSteps && !steps.has(n) && (ally(n) || s.regions[n].owner === f)) steps.set(n, steps.get(id)! + 1);
  /** Союзная земля на пути к опасному месту: само это место или шаг в его сторону. */
  const onward = (from: RegionId, ways: RegionId[]) =>
    ways.filter((id) => ally(id) && steps.has(id) && steps.get(id)! < (steps.get(from) ?? 0) && all(id) < B.supplyLimit).sort((a, b) => steps.get(a)! - steps.get(b)! || all(a) - all(b))[0];
  for (const id of Object.keys(s.guests) as RegionId[]) {
    const n = s.guests[id]?.[f];
    if (!n || landed.has(id) || foesNear(id).length) continue;
    const ways = [...routes(s, id, f).keys()];
    const next = onward(id, ways) ?? ways.find((x) => s.regions[x].owner === f);
    if (!next) continue;
    const go = s.regions[next].owner === f ? n : Math.min(n, B.supplyLimit - all(next));
    reinforce(s, f, id, -go);
    carryLine(s, f, id, next);
    reinforce(s, f, next, go);
  }
  const abroad = Object.values(s.guests).reduce((sum, g) => sum + (g[f] ?? 0), 0);
  const rear = ownedBy(s, f)
    .filter((id) => !landed.has(id) && s.regions[id].troops >= B.helpTroops && !(reach.get(id) ?? []).some((x) => atWar(s, f, sideOf(s, x))))
    .sort((a, b) => s.regions[b].troops - s.regions[a].troops);
  for (const from of rear) {
    const to = onward(from, reach.get(from) ?? []);
    if (!to) continue;
    // издалека, из-за границы, идёт только небольшой корпус: остальная армия остаётся дома
    const spare = steps.get(from)! > B.nearSteps ? B.farCorps - abroad : Infinity;
    const n = Math.min(s.regions[from].troops, B.supplyLimit - all(to), spare);
    if (n <= 0) continue;
    reinforce(s, f, from, -n);
    carryLine(s, f, from, to);
    reinforce(s, f, to, n);
    return proclaim(s, `🛡️ ${sideName(f)}: армия (${men(n)}) пришла на помощь союзнику, в «${REGIONS[to].name}».`, [sideOf(s, to)], 'plain');
  }
}

/** Где копятся нераспределённые рекруты державы. */
function camp(s: GameState, f: FactionId): RegionId | undefined {
  // Роман: во Франции или, после Абукира и без Тулона, в первой земле Востока
  if (f === 'R' && s.scenario === 'egypt' && (fleetLost(s) || s.regions[home(s)].owner !== 'R')) return scenario(s).goals.find((id) => s.regions[id].owner === 'R');
  const capital = f === 'R' ? home(s) : CAPITALS[f];
  if (capital && s.regions[capital].owner === f) return capital;
  return f === 'R' ? home(s) : refuge(s, f);
}

/** Конец партии для Романа: в одиночной игре — поражение, на нескольких — Роман выбывает. */
function romanFalls(s: GameState, ending: string) {
  const done = { over: true, dialog: 'defeat' as const, ending, selected: null, viewed: null };
  if (!multiplayer(s)) return void Object.assign(s, done);
  // в Египте выживший султан побеждает, если за него играет человек
  if (s.scenario === 'egypt' && isHuman(s, 'OTT')) return void (Object.assign(s, done), win(s, 'OTT'));
  if (ending === 'brumaire') return void Object.assign(s, done);
  for (const id of ownedBy(s, 'R')) s.regions[id].owner = 'NEU';
  // империи больше нет: её договоры не действуют, и вернуть её освобождением нельзя
  for (const key of Object.keys(s.relations)) if (key.split('|').includes('R')) delete s.relations[key];
  log(s, `☠️ Империя Романа пала.`, 'bad');
  checkOut(s);
}

function endTurn(s: GameState) {
  const f = me(s);
  // кого не вернули, те высаживаются; на один берег — вместе
  for (let l = s.landings?.find((x) => landingReady(s, x)); l && !s.over; l = s.landings?.find((x) => landingReady(s, x))) {
    const { to } = l;
    if (!stepAshore(s, l)) disembark(s, s.landings!.filter((x) => x.to === to && landingReady(s, x)));
  }
  if (s.over) return;
  if (s.reserve > 0) {
    const where = camp(s, f);
    if (where) {
      s.regions[where].troops += s.reserve;
      log(s, `Нераспределённые рекруты (${men(s.reserve)}) ушли в «${REGIONS[where].name}».`);
    }
    s.reserve = 0;
  }
  starve(s, f);
  // следующий игрок в этом же ходу
  const next = s.players.findIndex((p, i) => i > s.current && !s.out.includes(p));
  if (next !== -1) {
    s.current = next;
    return startTurn(s);
  }
  enemiesTurn(s);
  updateUnions(s);
  checkOut(s);
  // одиночная игра не за Романа: земель не осталось — конец, если только по истории их скоро не вернут
  if (!multiplayer(s) && f !== 'R' && !ownedBy(s, f).length && !comingBack(s, f)) return void Object.assign(s, { over: true, dialog: 'defeat', ending: 'fallen', selected: null, viewed: null });
  if (s.over) return;
  const capital = s.regions[home(s)];
  if (isHuman(s, 'R') && capital.owner !== 'R') {
    // Египетский поход: Париж далеко, а без Тулона армии Востока не на чем плыть и неоткуда ждать помощи
    if (s.scenario === 'egypt') {
      if (goalsTaken(s) === 0) romanFalls(s, 'toulon');
    } else if (s.elbaUsed) romanFalls(s, 'waterloo');
    else {
      s.elbaUsed = true;
      s.dialog = 'elba';
      s.regions[home(s)] = { owner: 'R', troops: Math.max(B.elbaTroops, capital.troops) };
    }
    if (s.over) return;
  }
  // последнюю вражескую землю мог взять и союзник; в Египте победа бывает только в ход Романа
  if (s.scenario !== 'egypt') {
    checkVictory(s);
    if (s.over) return;
  }
  if (s.scenario === 'egypt') {
    // армия Востока погибла: после Абукира подкреплений нет
    if (isHuman(s, 'R') && fleetLost(s) && goalsTaken(s) === 0) romanFalls(s, 'desert');
    else if (turnsLeft(s) === 1) romanFalls(s, 'brumaire');
    if (s.over) return;
  }
  if (s.scenario === 'seven' || chapterOf(s.scenario) ? s.turn >= historyOf(s).last : s.scenario === 'europe' && onCourse(s) && s.turn >= historyOf(s).last) return finishHistory(s);
  s.turn++;
  s.current = s.players.findIndex((p) => !s.out.includes(p));
  startTurn(s);
}

/* ---------- вход ---------- */

const NO_DIPLOMACY = () => ({ relations: {} as GameState['relations'], truces: {}, guests: {} as GameState['guests'], passages: [] as string[], aside: [] as RegionId[], offers: [], nextOfferId: 1, refusals: {} });

/** Отношения Третьей коалиции. */
function startingRelations() {
  const relations: GameState['relations'] = {};
  for (const a of START_COALITION) {
    for (const b of START_COALITION) if (a < b) relations[pair(a, b)] = 'ally';
    for (const b of ['R', ...START_FRIENDS]) relations[pair(a, b)] = 'war';
  }
  for (const a of START_FRIENDS) relations[pair('R', a)] = 'ally';
  return relations;
}

const firstBonds = ({ allies }: History): GameState['relations'] => Object.fromEntries(allies.filter(([, , from]) => from === 1).map(([a, b]) => [pair(a, b), 'ally' as const]));
/** Союзы и войны первого хода у сценария из `chapters.ts`. */
const firstRelations = (history: History): GameState['relations'] => ({ ...firstBonds(history), ...Object.fromEntries(history.wars.filter(([, , from]) => from === 1).map(([a, b]) => [pair(a, b), 'war' as const])) });
const sevenRelations = (): GameState['relations'] => ({
  ...Object.fromEntries(SEVEN_ALLIES.map(([a, b]) => [pair(a, b), 'ally' as const])),
  ...Object.fromEntries(SEVEN_WARS.map(([a, b]) => [pair(a, b), 'war' as const])),
});

export function newGame(seed: number, id: ScenarioId = 'europe', players: FactionId[] = ['R']): GameState {
  const regions = startingRegions(id);
  const chapter = chapterOf(id);
  const s: GameState = {
    ...NO_DIPLOMACY(),
    relations: chapter ? firstRelations(chapter.history) : id === 'europe' ? firstBonds(NAPOLEON) : id === 'seven' ? sevenRelations() : {},
    passages: chapter ? chapter.history.passages.filter(([, , from]) => from === 1).map(([guest, host]) => passageKey(guest, host)) : id === 'europe' ? OPEN_TO.flatMap((guest) => OPEN_GERMANY.map((host) => passageKey(guest, host))) : id === 'seven' ? SEVEN_PASSAGES.map(([guest, host]) => passageKey(guest, host)) : [],
    scenario: id,
    players,
    current: 0,
    out: [],
    winner: null,
    flags: [],
    stories: [],
    ending: null,
    seed,
    regions,
    turn: 1,
    reserve: 0,
    mode: 'deploy',
    step: 1,
    share: 'all',
    selected: null,
    viewed: null,
    arrived: [],
    tired: {},
    rev: REV,
    elbaUsed: false,
    unions: [],
    coalitions: 0,
    wins: 0,
    over: false,
    log: [],
    nextLogId: 1,
    dialog: 'intro',
    notice: null,
  };
  startTurn(s, true);
  log(s, chapter ? chapter.opening : id === 'seven' ? 'Май 1756 года. Британия объявила войну Франции, старые союзы Европы перевернулись.' : id === 'egypt' ? 'Тулон, 1798. Роман смотрит на карту и шепчет: «Египет…»' : 'Весна 1803 года. Роман — первый консул Франции, и Амьенский мир с Британией трещит по швам.', 'event');
  return s;
}

/** Европа 1803 года без расписания: с первого хода Третья коалиция против Романа и его друзей. */
export function free(seed: number, players: FactionId[]): GameState {
  return { ...newGame(seed, 'europe', players), astray: 'Роман не стал ждать', relations: startingRelations(), passages: OPEN_TO.flatMap((guest) => OPEN_GERMANY.map((host) => passageKey(guest, host))) };
}

/** Почему человек не может посреди партии сесть за державу компьютера; null — может. */
export function joinBar(s: GameState, f: FactionId): string | null {
  if (s.over) return 'Игра окончена';
  if (!PLAYABLE[s.scenario].includes(f)) return 'За эту державу играть нельзя';
  if (s.players.includes(f)) return 'За эту державу уже играет человек';
  return ownedBy(s, f).length ? null : 'У этой державы не осталось земель';
}
/** Человек садится за державу компьютера: всё, что у неё есть, остаётся при ней. Ходит в общем порядке; если её очередь уже прошла — со следующего круга. */
export function join(state: GameState, f: FactionId): GameState {
  if (joinBar(state, f)) return state;
  const s = copy(state);
  const now = me(s);
  s.players = PLAYABLE[s.scenario].filter((p) => p === f || s.players.includes(p));
  s.current = s.players.indexOf(now);
  if (s.notice) s.notice.old = true;
  proclaim(s, `🎺 ${sideName(f)}: теперь за неё играет человек.`, [...s.players]);
  return s;
}

/** Чистая функция: старое состояние не меняется. */
export function reduce(state: GameState, action: Action): GameState {
  if (action.type === 'new') return newGame(action.seed, action.scenario, action.players);
  if (state.over && action.type !== 'closeDialog') return state;
  // записи летописи не меняются: копируем только список, иначе на них уходит почти всё время
  const { log: entries, ...rest } = state;
  return apply({ ...copy(rest as GameState), log: [...entries] }, action);
}
/** Тот же ход, но прямо в переданной партии, без копии: так проверка баланса играет сотни партий быстрее. Интерфейсу и серверу нужен `reduce`. */
export function apply(s: GameState, action: Action): GameState {
  if (s.over && action.type !== 'closeDialog') return s;
  if (s.notice) s.notice.old = true;
  // чьи армии выбраны, важно только ползунку
  const chosen = s.send || action.type === 'amount' ? marching(s).join() : '';
  switch (action.type) {
    case 'tap':
      tap(s, action.region);
      break;
    case 'recruit':
      recruit(s, action.region);
      break;
    case 'deselect':
      Object.assign(s, { selected: null, viewed: null });
      break;
    case 'mode':
      s.mode = action.mode;
      s.party = undefined;
      keepOpen(s);
      break;
    case 'cycleAmount':
      if (s.mode === 'deploy') s.step = s.step === 1 ? 5 : s.step === 5 ? 'all' : 1;
      else {
        s.share = s.share === 'all' ? 'half' : 'all';
        notify(s, s.share === 'all' ? 'В поход идёт вся армия' : 'В поход идёт половина армии');
      }
      break;
    case 'amount':
      if (s.mode === 'deploy') s.step = action.amount;
      else {
        s.share = 'all';
        s.send = action.amount === 'all' ? undefined : action.amount;
      }
      break;
    case 'share':
      s.share = action.share;
      break;
    case 'endTurn':
      endTurn(s);
      break;
    case 'peace':
      if (action.all && !forbidden(s, 'peace', me(s), action.side)) proposeToAll(s, me(s), action.side, action.demand ?? [], action.give ?? []);
      else diplomacy(s, 'peace', action.side, action.demand, action.give);
      break;
    case 'lend':
      lend(s, action.region, action.to);
      break;
    case 'reclaim':
      reclaim(s, action.region);
      break;
    case 'supply':
      if (!orderLine(s, me(s), action.region, action.path)) notify(s, 'Здесь линию снабжения не провести');
      break;
    case 'stand':
      toggleStand(s, action.region);
      break;
    case 'declare':
    case 'ally':
    case 'break':
    case 'passage':
    case 'close':
      diplomacy(s, action.type, action.side);
      break;
    case 'aside':
      s.aside = s.aside.includes(action.region) ? s.aside.filter((id) => id !== action.region) : [...s.aside, action.region];
      break;
    case 'assault': {
      const plan = assault(s);
      if (plan) storm(s, plan.to, plan.from, plan.fleet);
      break;
    }
    case 'press':
      if (!s.classic) s.press = s.press ? undefined : true;
      break;
    case 'party':
      // армия, которую уже выбрали, сразу отмечена
      if (s.mode === 'march') Object.assign(s, { party: s.party ? undefined : s.selected ? [s.selected] : [], selected: null, viewed: null });
      break;
    case 'land': {
      const l = s.landings?.find((x) => x.id === action.landing);
      if (l && landingReady(s, l) && !stepAshore(s, l)) disembark(s, [l]);
      break;
    }
    case 'recall': {
      const l = s.landings?.find((x) => x.id === action.landing && x.owner === me(s));
      if (l) sailHome(s, l);
      break;
    }
    case 'answer':
      answer(s, action.offer, action.accept, action.counter);
      break;
    case 'closeDialog':
      // следующая сюжетная сцена, если их несколько
      if (s.dialog === 'story') s.stories.shift();
      s.dialog = s.stories.length && !s.over ? 'story' : null;
      break;
  }
  settleLoans(s);
  sendHome(s);
  if (!s.over) settleLandings(s);
  // союзник пришёл или ушёл — объединение могло сложиться или распасться
  if (!s.over) updateUnions(s);
  // выбрали другие армии — ползунок снова на «всех»
  if (s.send && marching(s).join() !== chosen) s.send = undefined;
  return s;
}

/** Из какой старой земли выросла новая провинция (до раздела на 60 земель). */
const PARENT: Record<string, string> = {
  orl: 'fra', pic: 'fra', loi: 'fra', lan: 'fra', prv: 'fra', lyo: 'fra', nmd: 'fra', bre: 'fra', gui: 'fra', blg: 'fra', rhl: 'fra', als: 'fra', bur: 'fra', pie: 'fra',
  wsx: 'gbr', mid: 'gbr', nen: 'gbr', wls: 'gbr', sco: 'gbr', irl: 'gbr', uls: 'irl', mun: 'irl',
  sar: 'pie', ven: 'ita', flo: 'ita', rom: 'ita',
  opo: 'por', ale: 'por', mor: 'boh', svk: 'hun', tra: 'hun', ega: 'apl', boh: 'aut', hun: 'aut', tir: 'aut', slz: 'aut', ill: 'aut', buk: 'apl',
  bul: 'bal', gre: 'bal', ser: 'bal', bos: 'bal', alb: 'bal', wal: 'bal', mol: 'bal',
  mes: 'ott', ana: 'ott', arm: 'ott', and: 'spa', cat: 'spa', ara: 'spa', gal: 'spa', ocs: 'spa', ext: 'spa', val: 'ara',
  nor: 'den', ber: 'nor', tro: 'nor', ice: 'den', got: 'swe', sve: 'swe', nrl: 'swe', fin: 'swe', sav: 'fin', oul: 'fin',
  apu: 'nap', cal: 'nap', sic: 'nap',
  pom: 'pru', sil: 'pru', wpr: 'pru', epr: 'pru', spb: 'rus', arh: 'spb', vol: 'rus', don: 'rus', ura: 'rus', lev: 'ukr', slo: 'ukr', nov: 'ukr', vit: 'bel',
  wes: 'rhe', thu: 'rhe', bad: 'rhe', wur: 'rhe', mec: 'han', frk: 'bav',
  // раздел 116 земель на 210
  lim: 'orl', poi: 'loi', dau: 'lyo', lux: 'blg', lor: 'als', frc: 'bur', man: 'spa', leo: 'ocs', nav: 'ocs', grn: 'and', asu: 'gal', ean: 'mid',
  yrk: 'nen', abe: 'sco', hig: 'sco', fri: 'ned', anc: 'rom', jut: 'den', opl: 'nor', hel: 'fin', brb: 'pru', poz: 'ppl', bia: 'ppl', sty: 'aut',
  zad: 'hun', zat: 'hun', ban: 'hun', kur: 'ost', est: 'ost', zmu: 'lit', grd: 'bel', pol: 'bel', mog: 'vit', vln: 'ukr', pod: 'ukr', chg: 'lev',
  stb: 'slo', kry: 'nov', ekt: 'nov', smo: 'rus', yar: 'rus', krs: 'rus', tam: 'rus', psk: 'spb', nvg: 'spb', olo: 'spb', kol: 'arh', vlg: 'arh',
  niz: 'vol', srt: 'vol', ast: 'vol', kub: 'don', gru: 'don', orb: 'ura', sib: 'ura', rum: 'bul', dob: 'bul', kos: 'ser', mac: 'ser', hrz: 'bos',
  mng: 'alb', olt: 'wal', bes: 'mol', brs: 'ott', izm: 'ott', krm: 'ana', trb: 'ana', diy: 'arm', mos: 'mes', bsr: 'mes', has: 'mes', meg: 'egy',
  ueg: 'egy', lib: 'egy', sin: 'egy', cro: 'ill', slv: 'ill', pfz: 'rhl', hes: 'wes', osw: 'wur', brm: 'han', aug: 'bav', obp: 'bav',
  gsc: 'gui', tls: 'lan', rou: 'lan', rge: 'lan', shm: 'lor', enk: 'brb', luz: 'sax', bol: 'ita', oen: 'aut', prg: 'boh', sch: 'jut',
  // раздел 210 земель на 236: Украина по областям, Скандинавия, середина России
  chk: 'ukr', zhi: 'vln', vin: 'pod', sum: 'chg', bgd: 'slo', zap: 'ekt', nik: 'nov', hrs: 'nov', ter: 'ega', sta: 'ega',
  suc: 'buk', uzh: 'zat', tve: 'yar', ryz: 'tam', vgd: 'don', sma: 'got', skn: 'got', jmt: 'nrl', nbt: 'nrl', tav: 'fin', vas: 'oul', lap: 'oul', nno: 'tro',
  // Австрийская Польша и Румелия поделены, Петербург — только город
  lub: 'apo', sof: 'rum', thr: 'rum', ing: 'spb',
  // Швейцария по кантонам, Генуя, Корсика и Гольштейн отдельно, Варшава натрое, Люблин надвое
  gva: 'swi', bsl: 'swi', zur: 'swi', gen: 'pie', cor: 'prv', hol: 'sch',
  plo: 'ppl', kal: 'ppl', sdl: 'lub',
  // Россия без двойных названий, Кавказ, Тоскана, Гренландия и Шведская Померания
  tul: 'krs', vla: 'yar', vrn: 'tam', std: 'smo', vya: 'vol', sim: 'srt', eli: 'chk', stv: 'kub', kab: 'kub', dag: 'kub', pis: 'flo', spo: 'skn', sie: 'flo', grb: 'swi', grl: 'jut',
  // Греция начетверо
  sal: 'gre', att: 'gre', pel: 'gre',
  // границы 1756 года: Речь Посполитая, Пруссия, Саксония, Италия
  ltg: 'ost', bct: 'ukr', prl: 'ukr', erm: 'epr', gum: 'epr', obl: 'epr', usl: 'sil', glz: 'sil', nmk: 'brb', klb: 'pom', klv: 'rhl', ans: 'enk', lie: 'blg', lmb: 'blg', nan: 'shm', hdm: 'hes', old: 'wes', brw: 'wes', lpz: 'sax', inn: 'oen', fbg: 'bad', svy: 'dau', nic: 'prv', bgm: 'ita', prm: 'ita', dlm: 'ill', ist: 'ill', mnr: 'val',
  // границы 1618 и 1700 годов: шведская Прибалтика, Бремен с Верденом, Магдебург, Артуа, Азов, Крит
  vyb: 'ing', ldg: 'ing', drp: 'est', lun: 'brm', azv: 'don', krt: 'pel', art: 'pic', mtu: 'ita', mgd: 'brb', nbr: 'ned', hls: 'jmt', gtl: 'sma', gyr: 'zad',
};
/** Провинции, которые влились в соседние: Ровно — в Волынь, Елисаветград — в Черкассы, Бахмут — в Донбасс. */
const MERGED: Record<string, RegionId> = { riv: 'vln', kir: 'chk', dnc: 'stb' };

/** Партия, где эти провинции ещё были отдельными: их войска и приказы переходят в объединённую землю. */
function withoutMerged(old: GameState): GameState {
  const gone = Object.keys(MERGED).filter((id) => id in old.regions && MERGED[id] in old.regions) as RegionId[];
  if (!gone.length) return old;
  const s = structuredClone(old);
  const at = (id: RegionId) => (gone.includes(id) ? MERGED[id] : id);
  const list = (ids: RegionId[]) => [...new Set(ids.map(at))];
  const armies = gone.flatMap((id) => {
    const { owner, troops } = s.regions[id];
    const all = [[owner, troops], ...Object.entries(s.guests?.[id] ?? {})] as [FactionId, number][];
    return all.map(([side, count]) => ({ side, count, to: MERGED[id], hosted: owner === s.regions[MERGED[id]].owner }));
  });
  for (const id of gone)
    for (const map of [s.regions, s.guests, s.lent, s.stand, s.drafted, s.tired]) if (map) delete (map as Partial<Record<RegionId, unknown>>)[id];
  for (const { side, count, to, hosted } of armies) {
    const own = REGION_IDS.filter((id) => s.regions[id]?.owner === side);
    // хозяева были разные: чужая армия уходит к себе домой
    const home = own.includes(to) ? to : (own.find((id) => id === CAPITALS[side]) ?? own[0]);
    if (home !== to && hosted) {
      const guests = (s.guests[to] ??= {});
      guests[side] = (guests[side] ?? 0) + count;
    } else if (home) s.regions[home].troops += count;
  }
  if (Array.isArray(s.arrived)) s.arrived = list(s.arrived);
  if (s.aside) s.aside = list(s.aside);
  if (s.party) s.party = list(s.party);
  for (const offer of s.offers ?? []) {
    if (offer.demand) offer.demand = list(offer.demand);
    if (offer.give) offer.give = list(offer.give);
  }
  return s;
}

/** Старые партии (сохранение или комната на сервере) на новой карте: новые провинции достаются хозяину старой земли. */
const REV = 3;
/** Раньше ход был сезоном, теперь месяц: дата партии остаётся прежней, а в Египте, где ходов в обрез, — их остаток. */
function toMonths(s: GameState): GameState {
  const egypt = s.scenario === 'egypt';
  const at = (turn: number) => (egypt ? turn + 4 : turn * 3 - 2);
  const all = <T,>(map: Record<string, T> | undefined, fix: (x: T) => T) => map && Object.fromEntries(Object.entries(map).map(([key, x]) => [key, fix(x)]));
  return {
    ...s,
    turn: at(s.turn),
    truces: all(s.truces, at) ?? {},
    since: all(s.since, (war) => ({ ...war, turn: at(war.turn) })),
    refusals: all(s.refusals, (no) => ({ ...no, turn: at(no.turn) })) ?? {},
    landings: s.landings?.map((l) => ({ ...l, turn: at(l.turn) })),
  };
}
/** Португалия раньше была записана за Британией, Швеция — за нейтралами: в старых партиях возвращаем им свои земли. */
function freeNewPowers(s: GameState): GameState {
  const was: [keyof typeof STATES, FactionId, FactionId][] = [['POR', 'GBR', 'POR'], ['SWE', 'NEU', 'SWE']];
  const regions = { ...s.regions };
  if (s.scenario === 'europe')
    for (const [state, from, to] of was)
      for (const id of STATES[state].parts) if (regions[id].owner === from && !s.players.includes(from)) regions[id] = { ...regions[id], owner: to };
  return { ...s, regions };
}
export function migrate(old: GameState): GameState {
  let s = withNewLands(withoutMerged(old));
  if ((s.rev ?? 0) < 1) s = freeNewPowers(s);
  if ((s.rev ?? 0) < 2) s = toMonths(s);
  // эти партии начались прямо с Третьей коалиции, расписания в них не было
  if ((s.rev ?? 0) < 3 && s.scenario === 'europe') s = { ...s, astray: 'эта партия началась сразу с Третьей коалиции' };
  s = { ...s, rev: REV };
  // партии первых дней дипломатии: права прохода ещё не было
  return s.relations ? { ...s, guests: s.guests ?? {}, passages: s.passages ?? [], aside: s.aside ?? [] } : withDiplomacy(s);
}
/** До дипломатии люди воевали со всеми: старая партия продолжается по прежним правилам. */
function withDiplomacy(old: GameState): GameState {
  const s: GameState = { ...old, ...NO_DIPLOMACY(), classic: true };
  if (s.scenario === 'europe') for (const f of s.players) for (const x of livingSides(s)) if (x !== f) s.relations[pair(f, x)] = 'war';
  return s;
}
function withNewLands(s: GameState): GameState {
  // раньше тут было число пришедших войск по землям или ничего
  if (!Array.isArray(s.arrived)) s = { ...s, arrived: Object.keys(s.arrived ?? {}) as RegionId[], tired: {} };
  if (REGION_IDS.every((id) => s.regions[id])) return s;
  const old = s.regions as Record<string, RegionState>;
  const start = startingRegions(s.scenario);
  const regions = {} as Record<RegionId, RegionState>;
  for (const id of REGION_IDS) {
    // предок может и сам появиться после раздела: Моравия — из Богемии, а та — из Австрии
    let from: string | undefined = id;
    while (from && !old[from]) from = PARENT[from];
    const parent = from ? old[from] : undefined;
    // войска старой земли остаются на ней; у исчезнувших земель (Балканы, Германия) их забирает первая наследница
    const heir = !old[id] && (id === 'bul' || id === 'wes');
    regions[id] = parent ? { owner: parent.owner, troops: old[id] || heir ? parent.troops : start[id].troops } : start[id];
  }
  // Египетский поход раньше начинался во «Франции», теперь — в Провансе: армия переходит туда
  if (s.scenario === 'egypt' && !old.prv && old.fra) regions.prv = { ...old.fra };
  // карта другая: линии снабжения шли по прежним землям, игра проложит новые
  return { ...s, regions, supply: undefined, selected: null, viewed: null };
}
