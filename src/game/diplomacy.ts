import { BALANCE as B, CAPITALS, FACTIONS, SCENARIO_NEIGHBORS, SCENARIOS, STATE_OF, STATES } from './data';
import { men } from './men';
import type { FactionId, GameState, OfferKind, RegionId, Relation, Side } from './types';

/* ---------- стороны ---------- */

const isPower = (side: Side): side is FactionId => side in FACTIONS && side !== 'NEU';
/** Ничья земля бывшей державы («~AUT»): сама держава может быть ещё жива, путать их нельзя. */
const STRAY = '~';
const neutralSide = (id: RegionId): Side => (isPower(STATE_OF[id]) ? STRAY + STATE_OF[id] : STATE_OF[id]);

/** Кому принадлежит земля: держава или отдельное малое государство. */
export const sideOf = (s: GameState, id: RegionId): Side => (s.regions[id].owner === 'NEU' ? neutralSide(id) : s.regions[id].owner);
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
export const troopsOf = (s: GameState, side: Side) => landsOf(s, side).reduce((sum, id) => sum + s.regions[id].troops, 0);
const isHumanSide = (s: GameState, side: Side) => s.players.includes(side as FactionId);

/* ---------- отношения ---------- */

export const pair = (a: Side, b: Side) => (a < b ? `${a}|${b}` : `${b}|${a}`);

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

/** Меняет черновик. Предложения этой пары сгорают: они были про старые отношения. */
export function setRelation(s: GameState, a: Side, b: Side, r: Relation) {
  if (r === 'peace') delete s.relations[pair(a, b)];
  else s.relations[pair(a, b)] = r;
  s.offers = s.offers.filter((o) => pair(o.from, o.to) !== pair(a, b));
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

export function peaceAnswer(s: GameState, ai: Side, from: Side): Answer {
  const capital = CAPITALS[ai as FactionId];
  if (capital && sideOf(s, capital) !== ai) return { yes: true, why: 'столица потеряна' };
  const own = allLands(s).filter((id) => lawful(id) === ai);
  const lost = own.filter((id) => sideOf(s, id) !== ai).length;
  if (own.length && lost / own.length >= B.peaceLostShare) return { yes: true, why: 'потеряно слишком много земель' };
  const [ours, theirs] = [might(s, ai, from), might(s, from, ai)];
  if (theirs >= ours * B.peaceStrength) return { yes: true, why: 'силы неравны' };
  return { yes: false, why: `мы ещё не проигрываем (с союзниками у нас ${men(ours)} солдат, у вас ${men(theirs)})` };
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

/* ---------- что можно сделать ---------- */

export type Deed = 'declare' | 'peace' | 'ally' | 'break';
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
  if (deed === 'peace' && now !== 'war') return 'Войны и так нет';
  if (deed === 'ally') {
    if (now !== 'peace') return now === 'war' ? 'Сначала заключи мир' : 'Союз уже есть';
    const third = clash(s, f, side);
    if (third) return allied(s, side, third) ? `Союз невозможен: ${name} в союзе с твоим врагом (${sideName(third)})` : `Союз невозможен: ${name} воюет с твоим союзником (${sideName(third)})`;
  }
  if (s.offers.some((o) => o.kind === deed && o.from === f && o.to === side)) return 'Предложение отправлено, ждём ответа';
  const no = s.refusals[refusalKey(deed, f, side)];
  if (no?.turn === s.turn) return `Отказ: ${no.why}. Снова предложить можно на следующем ходу`;
  return null;
}
