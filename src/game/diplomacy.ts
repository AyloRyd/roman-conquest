import { BALANCE as B, CAPITALS, FACTIONS, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, SCENARIOS, STATE_OF, STATES } from './data';
import { men } from './men';
import type { FactionId, GameState, OfferKind, RegionId, Relation, Side } from './types';

/* ---------- стороны ---------- */

const isPower = (side: Side): side is FactionId => side in FACTIONS && side !== 'NEU';
/** Ничья земля бывшей державы («~AUT»): сама держава может быть ещё жива, путать их нельзя. */
const STRAY = '~';
const NEUTRAL_SIDE = Object.fromEntries(REGION_IDS.map((id) => [id, isPower(STATE_OF[id]) ? STRAY + STATE_OF[id] : STATE_OF[id]])) as Record<RegionId, Side>;

/** Кому принадлежит земля: держава или отдельное малое государство. */
export const sideOf = (s: GameState, id: RegionId): Side => {
  const { owner } = s.regions[id];
  return owner === 'NEU' ? NEUTRAL_SIDE[id] : owner;
};
/** Законный хозяин земли. */
export const lawful = (id: RegionId): Side => {
  const { home } = STATES[STATE_OF[id]];
  return home === 'NEU' ? STATE_OF[id] : home;
};
export const sideName = (side: Side) =>
  isPower(side) ? FACTIONS[side].name : side.startsWith(STRAY) ? `${STATES[side.slice(1)].name} (ничьи земли)` : STATES[side].name;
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

/* ---------- ответы компьютера ---------- */

export interface Answer {
  yes: boolean;
  /** Причина простыми словами. */
  why: string;
}

/** Войска стороны вместе с союзниками, которые воюют с тем же врагом. */
const might = (s: GameState, side: Side, enemy: Side) =>
  livingSides(s)
    .filter((x) => x === side || (allied(s, x, side) && atWar(s, x, enemy)))
    .reduce((sum, x) => sum + troopsOf(s, x), 0);

/** Земли стороны, которые заняла держава f: при мире их можно оставить себе или вернуть. */
export const occupied = (s: GameState, f: Side, side: Side) => landsOf(s, f).filter((id) => lawful(id) === side);
/** returned — сколько занятых земель вернут: ради этого мирятся охотнее. */
export function peaceAnswer(s: GameState, ai: Side, from: Side, returned = 0): Answer {
  const capital = CAPITALS[ai as FactionId];
  if (capital && sideOf(s, capital) !== ai) return { yes: true, why: 'столица потеряна' };
  const own = allLands(s).filter((id) => lawful(id) === ai);
  const lost = own.filter((id) => sideOf(s, id) !== ai).length;
  if (own.length && lost / own.length >= B.peaceLostShare) return { yes: true, why: 'потеряно слишком много земель' };
  const [ours, theirs] = [might(s, ai, from), might(s, from, ai)];
  if (theirs >= ours * B.peaceStrength) return { yes: true, why: 'силы неравны' };
  if (returned && theirs >= ours * B.peaceStrength * Math.max(0.5, 1 - returned * B.peaceReturn)) return { yes: true, why: 'вы возвращаете наши земли' };
  return { yes: false, why: `мы ещё не проигрываем (с союзниками у нас ${men(ours)} солдат, у вас ${men(theirs)})` };
}

/** Сколько земель сверх занятых компьютер уступит ради мира: чем безнадёжнее война, тем больше. */
export function concessions(s: GameState, ai: Side, from: Side, returned = 0): number {
  if (!peaceAnswer(s, ai, from, returned).yes) return 0;
  const strength = might(s, from, ai) / Math.max(1, might(s, ai, from));
  const capital = CAPITALS[ai as FactionId];
  const fallen = !!capital && sideOf(s, capital) !== ai;
  return Math.min(B.demandMax, 1 + B.demandStrength.filter((x) => strength >= x).length + (fallen ? 1 : 0));
}
/** Что можно потребовать: всё, чем сторона владеет. Последнюю землю отнять миром нельзя. */
export const validDemand = (s: GameState, side: Side, demand: RegionId[]) => {
  const own = landsOf(s, side);
  return new Set(demand).size === demand.length && demand.every((id) => own.includes(id)) && (!demand.length || demand.length < own.length);
};
/** Вернуть можно только то, что занял у этой стороны, и не последнюю свою землю. */
export const validGive = (s: GameState, from: Side, side: Side, give: RegionId[]) => {
  const held = occupied(s, from, side);
  return new Set(give).size === give.length && give.every((id) => held.includes(id)) && (!give.length || give.length < landsOf(s, from).length);
};
/** Мир с требованиями: сначала — нужен ли он вообще, потом — не слишком ли много просят. */
export function termsAnswer(s: GameState, ai: Side, from: Side, demand: RegionId[], give: RegionId[] = []): Answer {
  const peace = peaceAnswer(s, ai, from, give.length);
  if (!peace.yes || !demand.length) return peace;
  if (demand.includes(CAPITALS[ai as FactionId]!)) return { yes: false, why: 'столицу мы не отдадим' };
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
  const extra = demand.filter((id) => lawful(id) !== from).length;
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
      (atWar(s, ai, x) || landsOf(s, x).some((id) => lawful(id) === ai) || (borders(s, ai, x) && troopsOf(s, x) > troopsOf(s, ai))),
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
  if (landsOf(s, from).some((id) => lawful(id) === ai)) return { yes: false, why: 'вы держите наши земли' };
  const [ours, theirs] = [troopsOf(s, ai), troopsOf(s, from)];
  if (theirs < ours) return { yes: false, why: `ваша армия слабее нашей (у вас ${men(theirs)} солдат, у нас ${men(ours)})` };
  return { yes: true, why: 'ссориться с вами не хотят' };
}

/* ---------- что можно сделать ---------- */

export type Deed = 'declare' | 'peace' | 'ally' | 'break' | 'passage' | 'close';
export const KIND: Record<OfferKind, string> = { peace: 'мир', ally: 'союз', passage: 'проход' };
export const refusalKey = (kind: OfferKind, from: Side, to: Side) => `${kind}:${from}>${to}`;

/** Почему нельзя: null — можно. Проверяет и движок, и интерфейс. */
export function forbidden(s: GameState, deed: Deed, f: Side, side: Side): string | null {
  if (s.scenario === 'egypt') return 'В Египетском походе дипломатии нет';
  if (f === side || !landsOf(s, side).length) return 'Такой стороны на карте нет';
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
