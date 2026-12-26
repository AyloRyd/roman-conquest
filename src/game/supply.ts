import { BALANCE as B, CAPITALS, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, SCENARIOS } from './data';
import { allied, atWar, canPass, guestsIn, sideOf } from './diplomacy';
import type { FactionId, GameState, RegionId, Side } from './types';

/**
 * Снабжение: от столицы к армии должен вести путь по своим землям, землям союзников и тех, кто пропускает войска,
 * в том числе морем. Годится и путь от союзной державы: и её гостей, и отрезанные от столицы земли друга кормит она сама, пока её обозы туда доходят. Нет ни того ни другого,
 * а рядом враг — армия в окружении. В Египте, где флот сожжён по сюжету,
 * и в партиях до дипломатии снабжения нет; малые государства его тоже не считают.
 */
const counted = (s: GameState, f: FactionId) => s.scenario !== 'egypt' && !s.classic && f !== 'NEU';
/** У обоих сценариев на всей карте соседи одни и те же. */
const NEAR = SCENARIO_NEIGHBORS.europe;

/** Номера земель и их соседей: обход идёт по числам, это быстрее множества. */
const INDEX = Object.fromEntries(REGION_IDS.map((id, i) => [id, i])) as Record<RegionId, number>;
const NEAR_INDEX = REGION_IDS.map((id) => (NEAR[id] ?? []).map((n) => INDEX[n]));
/** Земли, до которых дошёл обход, в порядке обхода. */
class Reach {
  list: RegionId[];
  mark: Uint8Array;
  constructor(list: RegionId[] = [], mark = new Uint8Array(REGION_IDS.length)) {
    this.list = list;
    this.mark = mark;
  }
  has(id: RegionId) {
    return this.mark[INDEX[id]] === 1;
  }
  [Symbol.iterator]() {
    return this.list[Symbol.iterator]();
  }
}
/** Всё, куда можно дойти из земли по дружественным землям. */
function spread(from: RegionId, open: (id: RegionId) => boolean) {
  const mark = new Uint8Array(REGION_IDS.length); // 1 — дошли, 2 — закрыто
  mark[INDEX[from]] = 1;
  const list = [from];
  for (let i = 0; i < list.length; i++) {
    const near = NEAR[list[i]];
    const at = NEAR_INDEX[INDEX[list[i]]];
    for (let j = 0; j < near.length; j++) {
      if (mark[at[j]]) continue;
      mark[at[j]] = open(near[j]) ? 1 : 2;
      if (mark[at[j]] === 1) list.push(near[j]);
    }
  }
  return new Reach(list, mark);
}
/** Проходимы ли земли для обозов державы. Сторон мало: ответ про каждую помним. */
function roads(s: GameState, f: FactionId) {
  const known = new Map<Side, boolean>();
  return (id: RegionId) => {
    const side = sideOf(s, id);
    let open = known.get(side);
    if (open === undefined) known.set(side, (open = side === f || canPass(s, f, side)));
    return open;
  };
}
const held = (s: GameState, f: FactionId) => SCENARIOS[s.scenario].lands.filter((id) => s.regions[id].owner === f);

/** Земли, куда доходят обозы. Столицу взяли или она одна в осаде — страну снабжает самый богатый из оставшихся кусков. */
function lifeline(s: GameState, f: FactionId, open: (id: RegionId) => boolean, own = held(s, f)): Reach {
  const capital = CAPITALS[f];
  if (capital && s.regions[capital].owner === f) {
    const line = spread(capital, open);
    if (own.length === 1 || own.some((id) => id !== capital && line.has(id))) return line;
  }
  let best = new Reach();
  let most = -1;
  const seen = new Set<RegionId>();
  for (const id of own) {
    if (seen.has(id) || id === capital) continue;
    const part = spread(id, open);
    let worth = 0;
    for (const x of part) {
      seen.add(x);
      if (s.regions[x].owner === f) worth += REGIONS[x].income;
    }
    if (worth > most) [best, most] = [part, worth];
  }
  return best;
}
/** Откуда идёт снабжение, когда столица потеряна: первая земля самого богатого куска. */
export function refuge(s: GameState, f: FactionId): RegionId | undefined {
  const own = held(s, f);
  if (!counted(s, f)) return own[0];
  const line = lifeline(s, f, roads(s, f));
  return own.find((id) => line.has(id));
}

/** Земли в окружении: свои и союзные, где стоит армия державы, но ни пути к столице, ни снабжения от союзника нет, а враг рядом. */
export function cutOff(s: GameState, f: FactionId): Set<RegionId> {
  const cut = new Set<RegionId>();
  if (!counted(s, f)) return cut;
  const open = roads(s, f);
  const own = held(s, f);
  const guests = (Object.keys(s.guests) as RegionId[]).filter((id) => s.guests[id]?.[f]);
  const line = lifeline(s, f, open, own);
  /** Хозяин земли — держава, которая пускает к себе, и его обозы сюда доходят: гостей он прокормит. Так живут и армии погибшей страны. */
  const hosts = new Map<FactionId, Reach>();
  const fed = (id: RegionId) => {
    const host = s.regions[id].owner;
    if (host === f || !counted(s, host) || !open(id)) return false;
    let supply = hosts.get(host);
    if (!supply) hosts.set(host, (supply = lifeline(s, host, roads(s, host))));
    return supply.has(id);
  };
  const seen = new Set<RegionId>();
  for (const id of [...own, ...guests]) {
    if (line.has(id) || seen.has(id)) continue;
    const pocket = spread(id, open);
    let foe = false;
    let helped = false;
    for (const x of pocket) {
      seen.add(x);
      // союзник снабжает не только гостей: от него обозы идут и дальше, по землям друга
      helped ||= allied(s, f, sideOf(s, x)) && fed(x);
      foe ||= NEAR[x].some((n) => atWar(s, f, sideOf(s, n)));
    }
    if (foe && !helped) for (const x of pocket) if (s.regions[x].owner === f || (s.guests[x]?.[f] && !fed(x))) cut.add(x);
  }
  return cut;
}

/** Кто в окружении: ответы помнит, пока земли не сменили хозяев. */
export type Pockets = (f: FactionId) => Set<RegionId>;
export function pockets(s: GameState): Pockets {
  const known = new Map<FactionId, Set<RegionId>>();
  return (f) => {
    let cut = known.get(f);
    if (!cut) known.set(f, (cut = cutOff(s, f)));
    return cut;
  };
}
/** Сила солдата: в окружении он бьётся хуже. */
export const vigour = (cut: Pockets, f: FactionId, id: RegionId) => (cut(f).has(id) ? B.cutOffPower : 1);
/** Оборона земли с учётом окружения: хозяин и гости, которые воюют с нападающим, каждый со своей силой. */
export const resistance = (s: GameState, id: RegionId, attacker: Side, cut: Pockets = pockets(s)) => {
  const { owner, troops } = s.regions[id];
  return guestsIn(s, id).reduce((sum, [f, n]) => sum + (atWar(s, f, attacker) ? n * vigour(cut, f, id) : 0), troops && troops * vigour(cut, owner, id));
};
