import { onCourse } from './history';
import { claimant, SINCE_1789, wishes } from './designs';
import { BALANCE as B, CAPITALS, FACTIONS, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, SCENARIOS, STATE_IN, STATE_NAMES } from './data';
import { men } from './men';
import type { FactionId, GameState, OfferKind, RegionId, Relation, ScenarioId, Side } from './types';

/* ---------- стороны ---------- */

const isPower = (side: Side): side is FactionId => side in FACTIONS && side !== 'NEU';
/** Ничья земля бывшей державы («~AUT»): сама держава может быть ещё жива, путать их нельзя. */
const STRAY = '~';
const neutralSides = (era: ScenarioId) => Object.fromEntries(REGION_IDS.map((id) => [id, isPower(STATE_IN[era][id]) ? STRAY + STATE_IN[era][id] : STATE_IN[era][id]])) as Record<RegionId, Side>;
const NEUTRAL_SIDE: Record<ScenarioId, Record<RegionId, Side>> = Object.fromEntries((Object.keys(STATE_IN) as ScenarioId[]).map((id) => [id, neutralSides(id)])) as Record<ScenarioId, Record<RegionId, Side>>;

/** Кому принадлежит земля: держава или отдельное малое государство. */
export const sideOf = (s: GameState, id: RegionId): Side => {
  const { owner } = s.regions[id];
  return owner === 'NEU' ? (s.granted?.[id] ?? NEUTRAL_SIDE[s.scenario][id]) : owner;
};
/** Законный хозяин земли. */
export const lawful = (s: GameState, id: RegionId): Side => {
  const state = STATE_IN[s.scenario][id];
  const { home } = SCENARIOS[s.scenario].states[state];
  return home === 'NEU' ? state : home;
};
export const sideName = (side: Side) =>
  isPower(side) ? FACTIONS[side].name : side.startsWith(STRAY) ? `${STATE_NAMES[side.slice(1)]} (ничьи земли)` : STATE_NAMES[side];
/** Как сторона записана в regions[].owner. */
export const ownerOf = (side: Side): FactionId => (isPower(side) ? side : 'NEU');

const allLands = (s: GameState) => SCENARIOS[s.scenario].lands;
/** Стороны, у которых есть хоть одна земля. */
export const livingSides = (s: GameState): Side[] => [...new Set(allLands(s).map((id) => sideOf(s, id)))];
export const landsOf = (s: GameState, side: Side) => allLands(s).filter((id) => sideOf(s, id) === side);
/** Союзные армии в земле: [держава, войска]. */
export const guestsIn = (s: GameState, id: RegionId) => Object.entries(s.guests[id] ?? {}) as [FactionId, number][];
/** Все войска стороны: в своих землях и в гостях у союзников. */
export const troopsOf = (s: GameState, side: Side) =>
  landsOf(s, side).reduce((sum, id) => sum + s.regions[id].troops, 0) +
  (Object.keys(s.guests) as RegionId[]).reduce((sum, id) => sum + (s.guests[id]?.[side as FactionId] ?? 0), 0) +
  (s.landings ?? []).reduce((sum, l) => sum + (l.owner === side ? l.troops : 0), 0);
/** Сколько войск встретит нападающего: хозяин и те его гости, кто с нападающим воюет. */
export const defence = (s: GameState, id: RegionId, attacker: Side) =>
  guestsIn(s, id).reduce((sum, [f, n]) => sum + (atWar(s, f, attacker) ? n : 0), s.regions[id].troops);
const isHumanSide = (s: GameState, side: Side) => s.players.includes(side as FactionId);

/* ---------- отношения ---------- */

/** Ключ пары сторон, порядок не важен. Сторон немного, а спрашивают их постоянно, поэтому готовые ключи храним. */
const PAIRS: Record<Side, Record<Side, string>> = {};
export const pair = (a: Side, b: Side) => ((PAIRS[a] ??= {})[b] ??= a < b ? `${a}|${b}` : `${b}|${a}`);

/** В Египте дипломатии нет: там всегда война. Чего нет в таблице — мир. */
export function relation(s: GameState, a: Side, b: Side): Relation {
  if (a === b) return 'ally';
  if (s.scenario === 'egypt') return 'war';
  return s.relations[pair(a, b)] ?? 'peace';
}
export const atWar = (s: GameState, a: Side, b: Side) => relation(s, a, b) === 'war';
export const allied = (s: GameState, a: Side, b: Side) => a !== b && relation(s, a, b) === 'ally';
/** Сколько ходов ещё нельзя объявить войну. */
export const truceLeft = (s: GameState, a: Side, b: Side) => Math.max(0, (s.truces[pair(a, b)] ?? 0) - s.turn);

export const passageKey = (guest: Side, host: Side) => `${guest}>${host}`;
/** Пускает ли host войска guest через свои земли: союзники всегда, остальные — по договору. */
export function canPass(s: GameState, guest: Side, host: Side) {
  if (guest === host || s.scenario === 'egypt') return false;
  // в партиях до дипломатии компьютерные державы друг через друга не ходили
  if (allied(s, guest, host)) return !s.classic || isHumanSide(s, guest);
  return s.passages.includes(passageKey(guest, host));
}

/** Может ли армия guest встать в землях host: у союзника и у того, кто дал право прохода. */
export const welcome = (s: GameState, guest: Side, host: Side) => allied(s, guest, host) || canPass(s, guest, host);

/** Меняет черновик. Предложения этой пары сгорают: они были про старые отношения. */
export function setRelation(s: GameState, a: Side, b: Side, r: Relation) {
  if (r !== 'war') delete s.since?.[pair(a, b)];
  else if (!atWar(s, a, b)) {
    // земли запоминаем только для войн людей: показывать остальные некому
    const held = [a, b].some((x) => isHumanSide(s, x)) && { held: { [a]: landsOf(s, a), [b]: landsOf(s, b) } };
    (s.since ??= {})[pair(a, b)] = { turn: s.turn, ...held };
  }
  if (r === 'peace') delete s.relations[pair(a, b)];
  else s.relations[pair(a, b)] = r;
  s.offers = s.offers.filter((o) => pair(o.from, o.to) !== pair(a, b));
  // война и разрыв союза закрывают проход
  if (r !== 'ally') s.passages = s.passages.filter((p) => p !== passageKey(a, b) && p !== passageKey(b, a));
}

/**
 * Кто вступит в войну, если a нападёт на v. Союзы разматываются волнами от обоих, каждая сторона попадает
 * в список один раз, поэтому кольца союзов не зацикливаются. Кто в союзе с обоими лагерями — остаётся в мире.
 */
export function warCamps(s: GameState, a: Side, v: Side): { attackers: Side[]; defenders: Side[] } {
  const sides = livingSides(s);
  const attackers = [a];
  const defenders = [v];
  const seen = new Set([a, v]);
  const alliesOf = (wave: Side[]) => sides.filter((x) => !seen.has(x) && wave.some((y) => allied(s, x, y)));
  let left = [a];
  let right = [v];
  while (left.length || right.length) {
    const helpA = alliesOf(left);
    const helpV = alliesOf(right);
    for (const x of [...helpA, ...helpV]) seen.add(x);
    const joins = (x: Side, others: Side[], enemy: Side, camp: Side[]) =>
      !others.includes(x) && !camp.some((y) => allied(s, x, y)) && !truceLeft(s, x, enemy);
    // сначала защитники: союз с жертвой важнее
    right = helpV.filter((x) => joins(x, helpA, a, attackers));
    defenders.push(...right);
    left = helpA.filter((x) => joins(x, helpV, v, defenders));
    attackers.push(...left);
  }
  return { attackers, defenders };
}

/** Сторона, из-за которой союз a и b был бы противоречием: союзник одного воюет с другим. */
export const clash = (s: GameState, a: Side, b: Side) =>
  livingSides(s).find((x) => x !== a && x !== b && ((allied(s, x, a) && atWar(s, x, b)) || (allied(s, x, b) && atWar(s, x, a))));

/** Вся Европа у союза людей и их союзников. */
export function europeWon(s: GameState) {
  const humans = s.players.filter((f) => !s.out.includes(f) && landsOf(s, f).length);
  if (!humans.length || humans.some((a) => humans.some((b) => a !== b && !allied(s, a, b)))) return false;
  return livingSides(s).every(
    (x) => humans.includes(x as FactionId) || (humans.some((h) => allied(s, h, x)) && !humans.some((h) => atWar(s, h, x))),
  );
}

/** Вражеский альянс: side и все, кто через союзы связан с ней и тоже воюет с f. Первой идёт сама side, потом державы. */
export function bloc(s: GameState, f: Side, side: Side): Side[] {
  const foes = livingSides(s).filter((x) => x !== side && atWar(s, x, f));
  const all = [side];
  for (const x of all) all.push(...foes.filter((y) => !all.includes(y) && allied(s, x, y)));
  return [side, ...all.slice(1).sort((a, b) => Number(isPower(b)) - Number(isPower(a)) || troopsOf(s, b) - troopsOf(s, a))];
}

/* ---------- ответы компьютера ---------- */

export interface Answer {
  yes: boolean;
  /** Причина простыми словами. */
  why: string;
}

/** Одна сторона или целый альянс: переговоры идут одинаково. */
type Camp = Side | Side[];
const list = (camp: Camp): Side[] => (typeof camp === 'string' ? [camp] : camp);

/** Войска лагеря вместе с союзниками, которые воюют с тем же врагом. */
const might = (s: GameState, camp: Camp, enemy: Camp) =>
  livingSides(s)
    .filter((x) => list(camp).includes(x) || (list(camp).some((y) => allied(s, x, y)) && list(enemy).some((y) => atWar(s, x, y))))
    .reduce((sum, x) => sum + troopsOf(s, x), 0);
const fallenCapitals = (s: GameState, camp: Camp) => list(camp).filter((x) => CAPITALS[x as FactionId] && sideOf(s, CAPITALS[x as FactionId]!) !== x);

/** Земли лагеря, которые заняла держава f: при мире их можно оставить себе или вернуть. */
export const occupied = (s: GameState, f: Side, camp: Camp) => landsOf(s, f).filter((id) => list(camp).includes(lawful(s, id)));
/** returned — сколько земель отдадут: ради этого мирятся охотнее. Альянс сдаётся, когда пала хотя бы половина его столиц. */
export function peaceAnswer(s: GameState, ai: Camp, from: Side, returned = 0): Answer {
  const alone = list(ai).length === 1;
  const capitals = list(ai).filter((x) => CAPITALS[x as FactionId]).length;
  if (capitals && fallenCapitals(s, ai).length * 2 >= capitals) return { yes: true, why: alone ? 'столица потеряна' : 'столицы потеряны' };
  const own = allLands(s).filter((id) => list(ai).includes(lawful(s, id)));
  const lost = own.filter((id) => !list(ai).includes(sideOf(s, id))).length;
  if (own.length && lost / own.length >= B.peaceLostShare) return { yes: true, why: 'потеряно слишком много земель' };
  const [ours, theirs] = [might(s, ai, from), might(s, from, ai)];
  if (theirs >= ours * B.peaceStrength) return { yes: true, why: 'силы неравны' };
  if (returned && theirs >= ours * B.peaceStrength * Math.max(0.5, 1 - returned * B.peaceReturn)) return { yes: true, why: 'вы возвращаете наши земли' };
  return { yes: false, why: `мы ещё не проигрываем (с союзниками у нас ${men(ours)} солдат, у вас ${men(theirs)})` };
}

/** Сколько земель сверх занятых компьютер уступит ради мира: чем безнадёжнее война, тем больше. */
export function concessions(s: GameState, ai: Camp, from: Side, returned = 0): number {
  if (!peaceAnswer(s, ai, from, returned).yes) return 0;
  const strength = might(s, from, ai) / Math.max(1, might(s, ai, from));
  return Math.min(B.demandMax, 1 + B.demandStrength.filter((x) => strength >= x).length + (fallenCapitals(s, ai).length ? 1 : 0));
}

/**
 * Что требует тот, кто не проигрывает. Сначала вернуть занятое: у него самого и у третьих стран, с которыми он не воюет. Потом то, за что державы и правда воевали (`designs.ts`):
 * от Франции — границ 1789 года, от Австрии — Силезии или Венгрии. Просить больше нечего — богатые земли у своих границ.
 * need — сколько из этого хватит для мира: запрошено с запасом, часть можно не отдавать.
 */
export function claims(s: GameState, ai: Camp, from: Side): { lands: RegionId[]; need: number } {
  const none = { lands: [], need: 0 };
  if (peaceAnswer(s, ai, from).yes) return none;
  const strength = might(s, from, ai) / Math.max(1, might(s, ai, from));
  const wish = B.claimLeast + B.claimStrength.filter((x) => strength < x).length;
  const near = (id: RegionId) => SCENARIO_NEIGHBORS[s.scenario][id].some((n) => list(ai).includes(sideOf(s, n)));
  const rich = (a: RegionId, b: RegionId) => REGIONS[b].income - REGIONS[a].income;
  const own = landsOf(s, from).filter((id) => validGive(s, from, ai, [id]));
  const back = own.filter((id) => list(ai).includes(lawful(s, id)));
  const freed = own.filter((id) => !back.includes(id) && seizedFrom(s, from, id) && !list(ai).some((x) => atWar(s, x, lawful(s, id))));
  const lands = [...back.sort(rich), ...freed.sort(rich)];
  const old = wishes(s.scenario, list(ai), from).filter((id) => own.includes(id) && !lands.includes(id));
  lands.push(...old.slice(0, Math.max(B.claimLeast, wish + B.claimSpare - lands.length)));
  if (lands.length < B.claimLeast + B.claimSpare) lands.push(...own.filter((id) => !lands.includes(id) && near(id)).sort(rich).slice(0, B.claimLeast + B.claimSpare - lands.length));
  lands.length = Math.min(lands.length, landsOf(s, from).length - 1);
  return lands.length < B.claimLeast ? none : { lands, need: Math.max(B.claimLeast, Math.min(wish, lands.length - B.claimSpare)) };
}
/** Земля третьей страны, которую держит эта сторона. */
const seizedFrom = (s: GameState, side: Side, id: RegionId) => lawful(s, id) !== side && s.granted?.[id] !== side;

/** Что можно потребовать: всё, чем сторона владеет. Последнюю землю отнять миром нельзя. */
export const validDemand = (s: GameState, camp: Camp, demand: RegionId[]) =>
  new Set(demand).size === demand.length &&
  demand.every((id) => list(camp).includes(sideOf(s, id)) && allLands(s).includes(id)) &&
  list(camp).every((side) => {
    const own = landsOf(s, side);
    return !own.some((id) => demand.includes(id)) || own.some((id) => !demand.includes(id));
  });
/** Отдать можно всё занятое и свои законные земли, кроме столицы. Последнюю землю отдать нельзя, а малые государства чужого не берут. */
export const validGive = (s: GameState, from: Side, camp: Camp, give: RegionId[]) =>
  new Set(give).size === give.length &&
  give.every((id) => sideOf(s, id) === from && (list(camp).includes(lawful(s, id)) || (id !== CAPITALS[from as FactionId] && list(camp).some(isPower)))) &&
  (!give.length || give.length < landsOf(s, from).length);
/**
 * Кому достанется отданная земля. Законному хозяину: он в альянсе или, если там одни компьютеры, хотя бы не воюет с ними. Иначе тому в альянсе, кто на неё давно метит,
 * завоевания Франции после 1789 года — прежним странам, остальное — соседней державе посильнее.
 */
export function heir(s: GameState, camp: Camp, id: RegionId): Side {
  const [owner, from] = [lawful(s, id), sideOf(s, id)];
  // живой игрок за третьих не хлопочет: что ему отдают, то его
  const peaceful = (x: Side) => x !== from && !list(camp).some((y) => atWar(s, x, y) || isHumanSide(s, y));
  if (list(camp).includes(owner) || peaceful(owner)) return owner;
  const wants = claimant(s.scenario, list(camp), from, id);
  if (wants) return wants;
  const before = s.scenario === 'europe' && from === 'R' ? SINCE_1789[id] : undefined;
  if (before && peaceful(before)) return before;
  const powers = list(camp).filter(isPower).sort((a, b) => troopsOf(s, b) - troopsOf(s, a));
  return powers.find((x) => SCENARIO_NEIGHBORS[s.scenario][id].some((n) => sideOf(s, n) === x)) ?? powers[0] ?? list(camp)[0];
}
/** Кому достанется земля, которую требует asker: человек берёт её себе, по договорам из истории её получает он сам, а в остальном компьютер возвращает занятое третьим странам. */
export const taker = (s: GameState, asker: Side, id: RegionId): Side => (isHumanSide(s, asker) || onCourse(s) ? asker : heir(s, asker, id));
/** Почему лагерь просит эти земли у стороны from: строки для переговоров. */
export function grounds(s: GameState, camp: Camp, from: Side, lands: RegionId[]): { title: string; lands: RegionId[] }[] {
  const old = s.scenario === 'europe' && from === 'R';
  const why = (id: RegionId) =>
    seizedFrom(s, from, id) ? 'Вернуть занятое' : old && id in SINCE_1789 ? 'Границы 1789 года' : claimant(s.scenario, list(camp), from, id) ? 'Давние притязания' : 'Земли у границы';
  return [...new Set(lands.map(why))].map((title) => ({ title, lands: lands.filter((id) => why(id) === title) }));
}

/** Мир с требованиями: сначала — нужен ли он вообще, потом — не слишком ли много просят. Кто не проигрывает, согласится только за свои требования. */
export function termsAnswer(s: GameState, ai: Camp, from: Side, demand: RegionId[], give: RegionId[] = []): Answer {
  const peace = peaceAnswer(s, ai, from, give.length);
  if (!peace.yes) {
    const { lands, need } = claims(s, ai, from);
    if (!need || demand.length) return peace;
    const met = lands.filter((id) => give.includes(id)).length;
    if (met >= need) return { yes: true, why: 'вы отдаёте то, что мы требуем' };
    return { yes: false, why: `${peace.why}. Из наших требований нужно отдать земель: ${need}, вы отдаёте: ${met}` };
  }
  if (!demand.length) return peace;
  if (list(ai).some((x) => demand.includes(CAPITALS[x as FactionId]!))) return { yes: false, why: 'столицу мы не отдадим' };
  // земля должна примыкать к владениям того, кто просит, или к другой уступленной
  const got = new Set(landsOf(s, from).filter((id) => !give.includes(id)));
  let rest = demand;
  for (let near = rest; near.length; ) {
    near = rest.filter((id) => SCENARIO_NEIGHBORS[s.scenario][id].some((n) => got.has(n)));
    near.forEach((id) => got.add(id));
    rest = rest.filter((id) => !got.has(id));
  }
  if (rest.length) return { yes: false, why: `«${REGIONS[rest[0]].name}» далеко от ваших границ` };
  // чужое законное возвращают без торга
  const extra = demand.filter((id) => lawful(s, id) !== from).length;
  const limit = concessions(s, ai, from, give.length);
  if (extra > limit) return { yes: false, why: `это слишком много, согласны отдать земель: ${limit}` };
  return peace;
}

/** Почему землю нельзя отдать союзнику на время; null — можно. */
export function lendBar(s: GameState, f: FactionId, id: RegionId, to: Side): string | null {
  if (s.scenario === 'egypt') return 'В Египетском походе земли не передают';
  if (s.regions[id].owner !== f) return 'Это не твоя земля';
  if (CAPITALS[f] === id) return 'Столицу отдать нельзя';
  if (s.lent?.[id]) return 'Эта земля сама отдана тебе на время';
  if (!isPower(to) || !allied(s, f, to) || !landsOf(s, to).length) return 'Отдать землю можно только союзной державе';
  return null;
}

const borders = (s: GameState, a: Side, b: Side) =>
  landsOf(s, a).some((id) => SCENARIO_NEIGHBORS[s.scenario][id].some((n) => sideOf(s, n) === b));

/** Общие враги: с кем воюет from, а ai тоже воюет, потерял от него земли или боится сильного соседа. */
const commonEnemies = (s: GameState, ai: Side, from: Side) =>
  livingSides(s).filter(
    (x) =>
      x !== ai &&
      atWar(s, from, x) &&
      (atWar(s, ai, x) || landsOf(s, x).some((id) => lawful(s, id) === ai) || (borders(s, ai, x) && troopsOf(s, x) > troopsOf(s, ai))),
  );

export function allyAnswer(s: GameState, ai: Side, from: Side): Answer {
  const foes = commonEnemies(s, ai, from);
  if (!foes.length) return { yes: false, why: 'у нас нет общего врага' };
  const mine = troopsOf(s, from);
  if (!foes.some((x) => mine >= troopsOf(s, x) * B.allyStrength))
    return { yes: false, why: `вы слабее нашего общего врага (${sideName(foes[0])}: ${men(troopsOf(s, foes[0]))} солдат, у вас ${men(mine)})` };
  // победу надо завоевать: союзники не могут занять слишком большую часть Европы, и последний союз не приносит победу
  const friends = livingSides(s).filter((x) => !isHumanSide(s, x) && (x === ai || allied(s, from, x)));
  const held = friends.reduce((sum, x) => sum + landsOf(s, x).length, 0);
  const after = structuredClone(s);
  setRelation(after, ai, from, 'ally');
  if (held > allLands(s).length * B.allyShare || europeWon(after)) return { yes: false, why: 'ваш союз и так слишком велик, мы опасаемся за свою свободу' };
  return { yes: true, why: `общий враг — ${sideName(foes[0])}` };
}

/** Проход просят у того, с кем мир: пустит, если не дружит с твоим врагом, ты не держишь его земли и не слабее его. */
export function passageAnswer(s: GameState, ai: Side, from: Side): Answer {
  const friend = livingSides(s).find((x) => allied(s, x, ai) && atWar(s, x, from));
  if (friend) return { yes: false, why: `мы в союзе с вашим врагом (${sideName(friend)})` };
  if (landsOf(s, from).some((id) => lawful(s, id) === ai)) return { yes: false, why: 'вы держите наши земли' };
  const [ours, theirs] = [troopsOf(s, ai), troopsOf(s, from)];
  if (theirs < ours) return { yes: false, why: `ваша армия слабее нашей (у вас ${men(theirs)} солдат, у нас ${men(ours)})` };
  return { yes: true, why: 'ссориться с вами не хотят' };
}

/* ---------- что можно сделать ---------- */

export type Deed = 'declare' | 'peace' | 'ally' | 'break' | 'passage' | 'close';
export const KIND: Record<OfferKind, string> = { peace: 'мир', ally: 'союз', passage: 'проход' };
export const refusalKey = (kind: OfferKind, from: Side, to: Side) => `${kind}:${from}>${to}`;

/** Страна занята целиком, но война с ней не кончена: с ней можно заключить мир и оставить земли себе или вернуть. */
export const conquered = (s: GameState, f: Side, side: Side) => !landsOf(s, side).length && atWar(s, f, side) && allLands(s).some((id) => lawful(s, id) === side);

/** Почему нельзя: null — можно. Проверяет и движок, и интерфейс. */
export function forbidden(s: GameState, deed: Deed, f: Side, side: Side): string | null {
  if (s.scenario === 'egypt') return 'В Египетском походе дипломатии нет';
  if (f === side || !(landsOf(s, side).length || (deed === 'peace' && conquered(s, f, side)))) return 'Такой стороны на карте нет';
  const now = relation(s, f, side);
  const name = sideName(side);
  if (deed === 'break') return now === 'ally' ? null : `${name} не твой союзник`;
  if (deed === 'declare') {
    if (now === 'war') return 'Война уже идёт';
    if (now === 'ally') return `${name} — твой союзник. Сначала разорви союз`;
    const left = truceLeft(s, f, side);
    return left ? `Действует перемирие, осталось ходов: ${left}` : null;
  }
  if (deed === 'close') return s.passages.includes(passageKey(side, f)) ? null : 'Права прохода и так нет';
  if (deed === 'passage') {
    if (now !== 'peace') return now === 'war' ? 'Сначала заключи мир' : 'Союзники и так пропускают войска';
    if (canPass(s, f, side)) return 'Право прохода уже есть';
  }
  if (deed === 'peace' && now !== 'war') return 'Войны и так нет';
  if (deed === 'ally') {
    if (now !== 'peace') return now === 'war' ? 'Сначала заключи мир' : 'Союз уже есть';
    const third = clash(s, f, side);
    if (third) return allied(s, side, third) ? `Союз невозможен: ${name} в союзе с твоим врагом (${sideName(third)})` : `Союз невозможен: ${name} воюет с твоим союзником (${sideName(third)})`;
  }
  if (s.offers.some((o) => o.kind === deed && o.from === f && o.to === side)) return `Предложение отправлено (${KIND[deed]}), ждём ответа`;
  const no = s.refusals[refusalKey(deed, f, side)];
  if (no?.turn === s.turn) return `Отказ (${KIND[deed]}): ${no.why}. Снова предложить можно на следующем ходу`;
  return null;
}
