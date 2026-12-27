import { BALANCE as B, CAPITALS, occupied, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, SCENARIOS } from './data';
import { allied, atWar, canPass, guestsIn, sideOf } from './diplomacy';
import { seized } from './history';
import type { FactionId, GameState, RegionId, Side, SupplyLine } from './types';

/**
 * Снабжение. К каждой армии ведёт линия: цепочка земель от столицы, своей или союзной, по своим землям, землям союзников и тех, кто пропускает, в том числе морем.
 * Чем она длиннее, тем слабее армия: своя земля почти ничего не стоит, занятая — много.
 * Линию перерезали — армия в окружении, даже если рядом есть другая дорога: её ещё надо проложить. Уцелевшие концы строятся навстречу друг другу с той же скоростью, с какой ходят войска.
 * Пока никто не вмешался, линию ведёт сама игра: тянет за армией и меняет на лучшую, когда та готова.
 * В Египте, где флот сожжён по сюжету, и в партиях до дипломатии снабжения нет; малые государства его тоже не считают.
 */
export const counted = (s: GameState, f: FactionId) => s.scenario !== 'egypt' && !s.classic && f !== 'NEU';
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
  const lands = new Uint8Array(REGION_IDS.length); // 1 — открыта, 2 — закрыта
  return (id: RegionId) => {
    const i = INDEX[id];
    if (!lands[i]) {
      const side = sideOf(s, id);
      let open = known.get(side);
      if (open === undefined) known.set(side, (open = side === f || canPass(s, f, side)));
      lands[i] = open ? 1 : 2;
    }
    return lands[i] === 1;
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

/* ---------- дороги державы ---------- */

/** Во что обходится линии каждая земля. Складываем логарифмы, а доли силы перемножаются. */
const price = (share: number) => -Math.log(1 - share);
const HOME = price(B.supplyHome);
const FRIEND = price(B.supplyFriend);
const OCCUPIED = price(B.supplyOccupied);
const REAR = price(B.supplyRear);
const SEA = price(B.supplySea);
const REFUGE = price(B.supplyRefuge);
const ALLY = price(B.supplyAlly);
/** К кому из соседей плывут морем: в том же порядке, что и в `NEAR`. */
const BY_SEA = REGION_IDS.map((id) => (NEAR[id] ?? []).map((n) => SCENARIOS.europe.sea.some(([a, b]) => (a === id && b === n) || (a === n && b === id))));

const POWERS = Object.keys(CAPITALS) as FactionId[];

interface Net {
  open: (id: RegionId) => boolean;
  /** Откуда идут обозы и сколько стоит само начало пути. */
  sources: () => Map<RegionId, number>;
  /** Есть ли здесь склад, свой или союзный. */
  depot: (id: RegionId) => boolean;
  cost: (from: RegionId, to: RegionId) => number;
  /** Лучший путь от столицы до земли; нет дороги — undefined. */
  best: (id: RegionId) => RegionId[] | undefined;
}
/** Склады самой державы: столица, а без неё — все свои земли в самом богатом куске страны, но хлеба оттуда меньше. */
function depots(s: GameState, f: FactionId, open: (id: RegionId) => boolean): Map<RegionId, number> {
  const capital = CAPITALS[f];
  // обычно хватает взгляда на соседей столицы: рядом свои — она не в осаде
  if (capital && s.regions[capital].owner === f && NEAR[capital].some((id) => s.regions[id].owner === f)) return new Map([[capital, 0]]);
  const own = held(s, f);
  const line = lifeline(s, f, open, own);
  if (capital && s.regions[capital].owner === f && line.has(capital)) return new Map([[capital, 0]]);
  const part = own.filter((id) => line.has(id));
  const lawful = part.filter((id) => !seized(s, id));
  return new Map((lawful.length ? lawful : part).map((id) => [id, REFUGE]));
}
/**
 * Дороги зависят только от того, чьи земли и кто с кем в каких отношениях, а спрашивают про них по многу раз за ход.
 * Поэтому помним последнюю расстановку, свою копию: партия меняется на месте. Пока она та же, дороги держав не пересчитываем.
 */
let memory: { s: GameState; nets: Map<FactionId, Net> } | undefined;
const sameKeys = (a: object = {}, b: object = {}) => {
  const [x, y] = [a, b] as Record<string, unknown>[];
  let n = 0;
  for (const key in x) {
    if (x[key] !== y[key]) return false;
    n++;
  }
  for (const _ in y) n--;
  return n === 0;
};
const same = (s: GameState, was: GameState) =>
  s.scenario === was.scenario &&
  s.turn === was.turn && // по договорам земли делят в свой срок
  s.astray === was.astray &&
  s.classic === was.classic &&
  REGION_IDS.every((id) => s.regions[id].owner === was.regions[id].owner) &&
  s.passages.length === was.passages.length &&
  s.passages.every((x, i) => x === was.passages[i]) &&
  sameKeys(s.relations, was.relations) &&
  sameKeys(s.granted, was.granted);
function network(s: GameState, f: FactionId): Net {
  if (!memory || !same(s, memory.s)) {
    const regions = Object.fromEntries(REGION_IDS.map((id) => [id, { ...s.regions[id] }])) as GameState['regions'];
    memory = { s: { ...s, regions, relations: { ...s.relations }, passages: [...s.passages], granted: { ...s.granted } }, nets: new Map() };
  }
  let net = memory.nets.get(f);
  if (!net) memory.nets.set(f, (net = lay(memory.s, f)));
  return net;
}
function lay(s: GameState, f: FactionId): Net {
  const open = roads(s, f);
  const own = depots(s, f, open);
  let all: Map<RegionId, number> | undefined;
  const sources = () => {
    if (all) return all;
    all = new Map(own);
    // союзник кормит и своих гостей, и отрезанные от столицы земли друга
    for (const g of POWERS)
      if (g !== f && counted(s, g) && allied(s, f, g)) for (const [id, start] of depots(s, g, roads(s, g))) if (!all.has(id)) all.set(id, start + ALLY);
    return all;
  };
  const known = new Float64Array(REGION_IDS.length);
  /** Глубокий тыл: врага рядом нет ни по одну сторону дороги. */
  const rear = (id: RegionId) => NEAR[id].every((n, j) => BY_SEA[INDEX[id]][j] || open(n));
  const cost = (from: RegionId, to: RegionId) => {
    const i = INDEX[to];
    known[i] ||= s.regions[to].owner !== f ? FRIEND : !seized(s, to) ? HOME : rear(to) ? REAR : OCCUPIED;
    return known[i] + (BY_SEA[INDEX[from]][NEAR[from].indexOf(to)] ? SEA : 0);
  };
  let tree: Map<RegionId, RegionId | null> | undefined;
  return {
    open,
    sources,
    depot: (id) => own.has(id) || sources().has(id),
    cost,
    best(id) {
      tree ??= grow({ open, cost }, sources()).from;
      return tree.has(id) ? trace(tree, id) : undefined;
    },
  };
}
/** Самые дешёвые пути из начальных земель по открытым; с `goal` — только до первой такой земли. */
function grow({ open, cost }: Pick<Net, 'open' | 'cost'>, starts: Map<RegionId, number>, goal?: (id: RegionId) => boolean) {
  const from = new Map<RegionId, RegionId | null>();
  const price = new Float64Array(REGION_IDS.length).fill(Infinity);
  const parent: (RegionId | null)[] = [];
  const done = new Uint8Array(REGION_IDS.length);
  const queue = [...starts.keys()];
  for (const [id, start] of starts) {
    price[INDEX[id]] = start;
    parent[INDEX[id]] = null;
  }
  while (queue.length) {
    let k = 0;
    for (let i = 1; i < queue.length; i++) if (price[INDEX[queue[i]]] < price[INDEX[queue[k]]]) k = i;
    const id = queue[k];
    queue[k] = queue[queue.length - 1];
    queue.pop();
    const at = INDEX[id];
    done[at] = 1;
    from.set(id, parent[at]);
    if (goal?.(id)) return { from, end: id };
    const near = NEAR[id];
    for (let j = 0; j < near.length; j++) {
      const i = NEAR_INDEX[at][j];
      if (done[i] || !(open(near[j]) || goal?.(near[j]))) continue;
      const sum = price[at] + cost(id, near[j]);
      if (sum >= price[i]) continue;
      if (price[i] === Infinity) queue.push(near[j]);
      price[i] = sum;
      parent[i] = id;
    }
  }
  return { from, end: undefined };
}
function trace(from: Map<RegionId, RegionId | null>, id: RegionId) {
  const path = [id];
  for (let x = from.get(id); x; x = from.get(x)) path.unshift(x);
  return path;
}

/* ---------- линии ---------- */

const keyOf = (f: FactionId, id: RegionId) => `${f}>${id}`;
const forceOf = (s: GameState, f: FactionId, id: RegionId) => (s.regions[id].owner === f ? s.regions[id].troops : (s.guests[id]?.[f] ?? 0));
const armiesOf = (s: GameState, f: FactionId) => [...held(s, f).filter((id) => s.regions[id].troops), ...(Object.keys(s.guests) as RegionId[]).filter((id) => s.guests[id]?.[f])];
/** Новая армия на месте, куда дорога есть: обозы туда и так ходят. */
const fresh = (net: Net, id: RegionId): SupplyLine => {
  const path = net.best(id);
  return path ? { path, head: path.length, tail: 0 } : { path: [id], head: 0, tail: 0 };
};
const lineAt = (s: GameState, f: FactionId, id: RegionId, net: Net) => s.supply?.[keyOf(f, id)] ?? fresh(net, id);
/** Дорога цела: начинается у склада и вся идёт по открытым землям. Земля самой армии не в счёт. */
const whole = (net: Net, path: RegionId[]) => net.depot(path[0]) && path.every((id, i) => i === path.length - 1 || net.open(id));
const built = (line: SupplyLine) => !line.cut && line.head > 0 && line.head >= line.tail;
/** По какой дороге обозы идут сейчас; новую строят, а возят по старой. */
const working = (net: Net, line: SupplyLine) => (line.old && whole(net, line.old) ? line.old : built(line) && whole(net, line.path) ? line.path : null);
/** Какая доля силы остаётся у армии в конце такого пути. */
const strength = (net: Net, path: RegionId[]) => {
  let sum = net.sources().get(path[0]) ?? 0;
  for (let i = 1; i < path.length; i++) sum += net.cost(path[i - 1], path[i]);
  return Math.max(B.supplyFloor, Math.exp(-sum));
};

/** Через эту землю войска проходят за ход дальше, и линию тоже строят по две: своя или занятая рядом со своей. */
const quick = (s: GameState, f: FactionId, id: RegionId) => s.regions[id].owner === f && (!occupied(id, f, s.scenario) || NEAR[id].some((n) => s.regions[n].owner === f && !occupied(n, f, s.scenario)));
/** Один ход стройки: концы идут навстречу друг другу. */
function advance(s: GameState, f: FactionId, line: SupplyLine) {
  for (let i = 0; i < 2 && line.head < line.tail && (!i || quick(s, f, line.path[line.head - 1])); i++) line.head++;
  for (let i = 0; i < 2 && line.head < line.tail && (!i || quick(s, f, line.path[line.tail])); i++) line.tail--;
  if (line.head >= line.tail) settle(line);
}
/** Дорога готова. */
function settle(line: SupplyLine) {
  Object.assign(line, { head: line.path.length, tail: 0 });
  delete line.old;
}
/** Что осталось от линии после потерь; true — она перестала работать. */
function damage(net: Net, line: SupplyLine) {
  if (line.old) {
    if (whole(net, line.old)) {
      // возят по старой дороге, а новую перекрыли: стройку бросаем
      if (!whole(net, line.path)) {
        line.path = line.old;
        settle(line);
      }
      return false;
    }
    // своя дорога игрока строится дальше, а сама игра чинит ту, по которой возила
    if (!line.manual) Object.assign(line, { path: line.old, head: line.old.length, tail: 0 });
    delete line.old;
    if (line.manual && whole(net, line.path)) return (line.cut = 1), true;
  } else if (whole(net, line.path)) return false;
  const { path } = line;
  const bad = (id: RegionId, i: number) => (i === 0 && !net.depot(id)) || (i < path.length - 1 && !net.open(id));
  const first = path.findIndex(bad);
  if (first === -1) return false;
  const done = line.head >= line.tail;
  const last = path.length - 1 - [...path].reverse().findIndex((id, i) => bad(id, path.length - 1 - i));
  // столица сменилась: начало пути построено, только если там склад
  line.head = net.depot(path[0]) ? Math.min(line.head, first) : 0;
  line.tail = Math.min(path.length - 1, done ? last + 1 : Math.max(line.tail, last + 1));
  const fell = !line.cut;
  line.cut = 1;
  return fell;
}
/** Соединяет уцелевшие концы самым коротким путём. Дороги нет — ждём, пока откроется. */
function mend(net: Net, line: SupplyLine) {
  const tail = line.path.slice(line.tail);
  // линия сама дошла до склада
  const depot = tail.findLastIndex((id) => net.depot(id));
  if (depot >= 0) return void Object.assign(line, { path: tail.slice(depot), head: tail.length - depot, tail: 0 });
  const head = line.path.slice(0, line.head);
  const starts = head.length ? new Map(head.map((id) => [id, 0])) : new Map([...net.sources().keys()].map((id) => [id, 0]));
  const hops = { open: net.open, cost: (a: RegionId, b: RegionId) => 1 + net.cost(a, b) / 10 };
  let { from, end } = grow(hops, starts, (id) => tail.includes(id));
  // от старого начала дороги больше нет: тянем от любого склада
  if (!end && head.length) ({ from, end } = grow(hops, new Map([...net.sources().keys()].map((id) => [id, 0])), (id) => tail.includes(id)));
  if (!end) return;
  const gap = trace(from, end);
  const start = head.includes(gap[0]) ? head.slice(0, head.indexOf(gap[0])) : [];
  const before = [...start, ...gap.slice(0, -1)];
  Object.assign(line, { path: [...before, ...tail.slice(tail.indexOf(end))], head: start.length + 1, tail: before.length });
}
/** Переводит армию на другую дорогу: общие с нынешней концы уже готовы, до конца стройки возят по старой. */
function reroute(net: Net, line: SupplyLine, path: RegionId[]) {
  const now = working(net, line);
  const was = now ?? line.path;
  const [head, tail] = now ? [now.length, 0] : [line.head, line.tail];
  let first = 0;
  while (first < Math.min(path.length, was.length) && path[first] === was[first] && first < head) first++;
  let last = 0;
  while (last < Math.min(path.length, was.length) && path.at(-1 - last) === was.at(-1 - last) && was.length - 1 - last >= tail) last++;
  Object.assign(line, { path: [...path], head: Math.max(1, first), tail: path.length - Math.max(1, last) });
  delete line.cut;
  if (line.head >= line.tail && (now || path.length === 1)) return settle(line);
  if (now) line.old = now;
  else line.cut = 2;
}

/** Начало хода державы: линии строятся, рвутся, чинятся и спрямляются. */
export function tendLines(s: GameState, f: FactionId) {
  if (!counted(s, f)) return;
  const net = network(s, f);
  const lines = (s.supply ??= {});
  const armies = new Set(armiesOf(s, f));
  for (const key of Object.keys(lines)) if (key.startsWith(`${f}>`) && !armies.has(key.slice(f.length + 1) as RegionId)) delete lines[key];
  for (const id of armies) {
    const line = (lines[keyOf(f, id)] ??= fresh(net, id));
    damage(net, line);
    if (line.cut === 1) {
      mend(net, line);
      line.cut = 2;
      continue;
    }
    delete line.cut;
    if (!line.head) {
      // отрезанный край: дорога к нему могла только что открыться
      mend(net, line);
      if (line.head && line.head >= line.tail) line.cut = 2;
      continue;
    }
    advance(s, f, line);
    if (line.old || !built(line) || line.manual) continue;
    const best = net.best(id);
    if (best && strength(net, best) > strength(net, line.path) + 0.005) reroute(net, line, best);
  }
}
/** Земля сменила хозяина: какие армии остались без снабжения. Заметить это надо сразу: вернут землю в тот же ход — дорогу всё равно строить заново. */
export function breakLines(s: GameState, lost: RegionId): [FactionId, RegionId][] {
  const nets = new Map<FactionId, Net>();
  const out: [FactionId, RegionId][] = [];
  for (const [key, line] of Object.entries(s.supply ?? {})) {
    if (!line.path.includes(lost) && !line.old?.includes(lost)) continue;
    const [f, id] = key.split('>') as [FactionId, RegionId];
    let net = nets.get(f);
    if (!net) nets.set(f, (net = network(s, f)));
    if (damage(net, line) && forceOf(s, f, id)) out.push([f, id]);
  }
  return out;
}
/** Армия перешла: линия тянется за ней по тем же землям, а петли пропадают. Где уже стоят свои, остаётся лучшая из двух. */
export function carryLine(s: GameState, f: FactionId, from: RegionId, to: RegionId, way: RegionId[] = []) {
  if (!counted(s, f) || from === to) return;
  const net = network(s, f);
  const line = structuredClone(lineAt(s, f, from, net));
  let steps = [...way, to];
  if (!NEAR[from].includes(steps[0])) {
    const { from: tree, end } = grow(net, new Map([[from, 0]]), (id) => id === to);
    if (!end) return;
    steps = trace(tree, end).slice(1);
  }
  const follow = (path: RegionId[]) => {
    for (const id of steps) {
      const at = path.indexOf(id);
      if (at >= 0) path.length = at + 1;
      else path.push(id);
    }
  };
  const done = line.head >= line.tail;
  follow(line.path);
  if (line.old) follow(line.old);
  if (done || line.path.length <= line.head) {
    line.head = line.head && line.path.length;
    line.tail = 0;
    // вышла на уцелевшую часть дороги — снабжение снова есть
    if (!done) delete line.cut;
    if (line.head) delete line.old;
  } else line.tail = Math.min(line.tail, line.path.length - 1);
  const lines = (s.supply ??= {});
  const there = lines[keyOf(f, to)];
  const worth = (x: SupplyLine) => (working(net, x) ? strength(net, working(net, x)!) : 0);
  if (!there || worth(line) > worth(there) || !forceOf(s, f, to)) lines[keyOf(f, to)] = line;
}

/* ---------- кто окружён и насколько слаб ---------- */

/** Снабжение державы: какие земли в окружении и сколько силы осталось у армии в каждой. */
export interface Rations {
  has: (id: RegionId) => boolean;
  power: (id: RegionId) => number;
}
function rations(s: GameState, f: FactionId): Rations & { cut: Set<RegionId> } {
  const cut = new Set<RegionId>();
  if (!counted(s, f)) return { cut, has: () => false, power: () => 1 };
  const net = network(s, f);
  // своя дорога не нужна, пока врага рядом нет: край сам себя прокормит
  const threat = new Map<RegionId, boolean>();
  const threatened = (id: RegionId) => {
    if (!threat.has(id)) {
      const pocket = spread(id, net.open);
      const foe = pocket.list.some((x) => NEAR[x].some((n) => atWar(s, f, sideOf(s, n))));
      for (const x of pocket) threat.set(x, foe);
    }
    return threat.get(id)!;
  };
  const trapped = (id: RegionId) => !working(net, lineAt(s, f, id, net)) && threatened(id);
  for (const id of armiesOf(s, f)) if (trapped(id)) cut.add(id);
  // в пустых землях армий нет, но рекрутов туда могут и не довезти: про них считаем, только если спросят
  const has = (id: RegionId) => cut.has(id) || (!forceOf(s, f, id) && trapped(id));
  const known = new Map<RegionId, number>();
  return {
    cut,
    has,
    power(id) {
      if (!known.has(id)) {
        const line = lineAt(s, f, id, net);
        known.set(id, strength(net, working(net, line) ?? line.path) * (has(id) ? B.cutOffPower : 1));
      }
      return known.get(id)!;
    },
  };
}
/** Армии в окружении: земли, где они стоят, свои и чужие. Линии снабжения туда нет, а враг рядом. */
export const cutOff = (s: GameState, f: FactionId): Set<RegionId> => rations(s, f).cut;

/** Снабжение всех держав: ответы помнит, пока земли не сменили хозяев. */
export type Pockets = (f: FactionId) => Rations;
export function pockets(s: GameState): Pockets {
  const known = new Map<FactionId, Rations>();
  return (f) => {
    let got = known.get(f);
    if (!got) known.set(f, (got = rations(s, f)));
    return got;
  };
}
/** Сила солдата: чем длиннее линия, тем он слабее, а в окружении слабее ещё. */
export const vigour = (cut: Pockets, f: FactionId, id: RegionId) => cut(f).power(id);
/** Оборона земли с учётом снабжения: хозяин и гости, которые воюют с нападающим, каждый со своей силой. */
export const resistance = (s: GameState, id: RegionId, attacker: Side, cut: Pockets = pockets(s)) => {
  const { owner, troops } = s.regions[id];
  return guestsIn(s, id).reduce((sum, [f, n]) => sum + (atWar(s, f, attacker) ? n * vigour(cut, f, id) : 0), troops && troops * vigour(cut, owner, id));
};

/* ---------- показать и проложить самому ---------- */

/** Линия армии для карты и карточки. */
export interface LineView {
  /** Дорога, по которой возят сейчас; нет — снабжения нет. */
  now: RegionId[] | null;
  /** Стройка: весь путь и сколько земель готово от столицы (`head`) и от армии (с `tail`). */
  plan: { path: RegionId[]; head: number; tail: number } | null;
  /** Через сколько ходов стройка кончится; null — строить нечего или негде. */
  turns: number | null;
  power: number;
  cut: boolean;
  manual: boolean;
}
/** Сколько ходов уйдёт на стройку: проигрываем её на копии. */
function wait(s: GameState, f: FactionId, line: SupplyLine) {
  if (!line.head) return null;
  const copy = { ...line };
  let turns = line.cut === 1 ? 1 : 0;
  delete copy.cut;
  do {
    advance(s, f, copy);
    turns++;
  } while (copy.head < copy.tail);
  return turns;
}
export function lineView(s: GameState, f: FactionId, id: RegionId): LineView | null {
  if (!counted(s, f)) return null;
  const net = network(s, f);
  const line = structuredClone(lineAt(s, f, id, net));
  // перерезали только что: сразу показываем, откуда её станут чинить
  damage(net, line);
  if (line.cut === 1) mend(net, line);
  const now = working(net, line);
  const plan = line.path !== now ? { path: line.path, head: line.head, tail: line.tail } : null;
  const supply = rations(s, f);
  return { now, plan, turns: plan && whole(net, line.path) ? wait(s, f, line) : null, power: supply.power(id), cut: supply.has(id), manual: !!line.manual };
}
/** Дорога от склада к армии через отмеченные земли: порядок подбирается сам, чтобы вышло короче. Не провести — null. */
export function routeVia(s: GameState, f: FactionId, id: RegionId, via: RegionId[]): RegionId[] | null {
  if (!counted(s, f)) return null;
  const net = network(s, f);
  const through = (order: RegionId[]): RegionId[] | null => {
    const path: RegionId[] = [];
    const stops = [...order, id];
    for (const [i, stop] of stops.entries()) {
      const later = new Set(stops.slice(i + 1));
      const last = path.at(-1);
      const open = (x: RegionId) => net.open(x) && !path.includes(x) && !later.has(x);
      const starts = last ? new Map([[last, 0]]) : new Map([...net.sources()].filter(([x]) => !later.has(x)));
      const { from, end } = grow({ open, cost: net.cost }, starts, (x) => x === stop);
      if (!end) return null;
      path.push(...trace(from, end).slice(last ? 1 : 0));
    }
    return path;
  };
  let order: RegionId[] = [];
  for (const stop of via) {
    if (stop === id || order.includes(stop) || !net.open(stop)) return null;
    const ways = order.concat(stop).map((_, i) => [...order.slice(0, i), stop, ...order.slice(i)]);
    const ranked = ways.flatMap((way) => {
      const path = through(way);
      return path ? [{ way, power: strength(net, path) }] : [];
    });
    if (!ranked.length) return null;
    order = ranked.reduce((a, b) => (b.power > a.power ? b : a)).way;
  }
  return through(order);
}
/** Что даст такая дорога и сколько её строить: для подсказки, пока игрок её прокладывает. */
export function draftLine(s: GameState, f: FactionId, id: RegionId, path: RegionId[]) {
  const net = network(s, f);
  const line = structuredClone(lineAt(s, f, id, net));
  damage(net, line);
  reroute(net, line, path);
  return { power: strength(net, path), turns: built(line) ? 0 : (wait(s, f, line) ?? 0), head: line.head, tail: line.tail };
}
/** Приказ проложить линию по этим землям; без пути — снова вести её самой игре. false — так нельзя. */
export function orderLine(s: GameState, f: FactionId, id: RegionId, path: RegionId[] | null) {
  if (!counted(s, f) || !forceOf(s, f, id)) return false;
  const net = network(s, f);
  const line = ((s.supply ??= {})[keyOf(f, id)] ??= fresh(net, id));
  damage(net, line);
  if (!path) {
    delete line.manual;
    const best = net.best(id);
    if (best && working(net, line) && strength(net, best) > strength(net, working(net, line)!) + 0.005) reroute(net, line, best);
    return true;
  }
  if (path.at(-1) !== id || new Set(path).size !== path.length || !whole(net, path) || path.some((x, i) => i && !NEAR[path[i - 1]].includes(x))) return false;
  reroute(net, line, path);
  line.manual = true;
  return true;
}
