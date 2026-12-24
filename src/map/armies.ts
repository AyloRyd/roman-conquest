import { FACTIONS, REGIONS, SEATS } from '../game/data';
import { atWar, guestsIn, sideName, sideOf } from '../game/diplomacy';
import { cutOff } from '../game/supply';
import { canMarch, force, frozen, home, lands, me } from '../game/engine';
import { menShort } from '../game/men';
import type { FactionId, GameState, Landing, RegionId, Side } from '../game/types';
import { type Group, GROUPS } from './groups';

/** Одна армия на карте: чей флаг и сколько людей. */
export interface Army {
  side: Side;
  color: string;
  troops: number;
  /** Не гарнизон, а десант в море. */
  landing?: boolean;
}
/** Всё, что стоит на земле или в целом краю: армии столбиком, столица, снег. */
export interface Post {
  /** Земля; у края — та, где стоит его главная армия. */
  id: RegionId;
  /** Номер десанта: у него с землёй, куда он плывёт, одно и то же `id`. */
  landing?: number;
  /** Все земли края; нет — это метка одной земли. */
  lands?: RegionId[];
  /** Подпись: край издалека, страна у своей столицы. Названия провинций на карте не пишем, они в карточке справа. */
  name: string;
  x: number;
  y: number;
  /** Снизу вверх: самая большая — первая. */
  armies: Army[];
  /** Чья это столица; `held` — хозяин на месте, иначе флаг серый. */
  seat: { side: Side; held: boolean; power: boolean } | null;
  snow: boolean;
  /** Армия в окружении: пути к столице нет. */
  cut?: boolean;
  /** Эта армия уже ходила. */
  dim: boolean;
  /** Чем больше, тем выше лежит и тем меньше уступает место соседям. */
  rank: number;
}

/** Армии земли снизу вверх: большая внизу, при равенстве ниже хозяин. В пустой земле список пуст. */
export function stack(game: GameState, id: RegionId): Army[] {
  const { owner, troops } = game.regions[id];
  const host: Army = { side: sideOf(game, id), color: FACTIONS[owner].dark, troops };
  const guests = guestsIn(game, id).map(([f, n]): Army => ({ side: f, color: FACTIONS[f].dark, troops: n }));
  return [host, ...guests].filter((army) => army.troops > 0).sort((a, b) => b.troops - a.troops);
}

/** Чья столица и на месте ли хозяин. В Египте столица одна — дом Романа. */
function seatOf(game: GameState, id: RegionId): Post['seat'] {
  if (game.scenario === 'egypt') return id === home(game) ? { side: 'R', held: game.regions[id].owner === 'R', power: true } : null;
  const side = SEATS[id];
  // малое государство живо, пока его столица за ним самим
  return side ? { side, held: sideOf(game, id) === side, power: side in FACTIONS } : null;
}

/** Земли, где стоит чья-нибудь окружённая армия. */
function trapped(game: GameState) {
  const cut = new Set<RegionId>();
  for (const f of Object.keys(FACTIONS) as FactionId[]) for (const id of cutOff(game, f)) if (force(game, f, id)) cut.add(id);
  return cut;
}

/** Страна, которая подписана у этой земли: здесь её столица, и она её держит. */
function countryOf(game: GameState, id: RegionId) {
  const side = seatOf(game, id)?.side ?? SEATS[id];
  return side && sideOf(game, id) === side ? sideName(side) : '';
}

/** Середина морского пути: здесь десант ждёт высадки. */
export const atSea = ({ sea: [a, b] }: Landing) => REGIONS[a].pos.map((v, i) => (v + REGIONS[b].pos[i]) / 2) as [number, number];

/** Десанты: ярлык посреди моря, поверх всех. Нажатие на него открывает землю, куда он плывёт. */
const fleets = (game: GameState): Post[] =>
  (game.landings ?? []).map((l) => {
    const [x, y] = atSea(l);
    return { id: l.to, landing: l.id, name: '', x, y, armies: [{ side: l.owner, color: FACTIONS[l.owner].dark, troops: l.troops, landing: true }], seat: null, snow: false, dim: false, rank: 4 };
  });

/** Имя ярлыка: своё у каждой земли и у каждого десанта. */
export const postKey = ({ id, landing }: Post) => (landing === undefined ? id : `${id}~${landing}`);

/** Кто поверх: столицы выше соседей, выше всех Роман. */
const rankOf = (seat: Post['seat']) => (!seat ? 0 : seat.side === 'R' ? 3 : seat.power ? 2 : 1);

export function posts(game: GameState, diplo: boolean): Post[] {
  const tired = (id: RegionId, f: FactionId) => !diplo && game.mode === 'march' && game.regions[id].owner === f && !canMarch(game, id);
  const cut = trapped(game);
  return lands(game)
    .map((id): Post => {
      const seat = seatOf(game, id);
      const [x, y] = REGIONS[id].pos;
      const armies = stack(game, id);
      // пустая столица показывает один флаг
      if (!armies.length && seat?.held) armies.push({ side: seat.side, color: '', troops: 0 });
      return { id, name: countryOf(game, id), x, y, armies, seat, snow: frozen(game, id), cut: cut.has(id), dim: !!armies.length && tired(id, me(game)), rank: rankOf(seat) };
    })
    .sort((a, b) => a.rank - b.rank)
    .concat(fleets(game));
}

/** Стороны края по лагерям: враги порознь, остальные вместе; первый лагерь — самый большой. */
function camps(game: GameState, sums: Army[]): Army[][] {
  const list: Army[][] = [];
  for (const army of sums) {
    const camp = list.find((side) => !side.some((other) => atWar(game, army.side, other.side)));
    if (camp) camp.push(army);
    else list.push([army]);
  }
  return list;
}

const gap = (id: RegionId, [x, y]: readonly [number, number]) => Math.hypot(REGIONS[id].pos[0] - x, REGIONS[id].pos[1] - y);
const nearest = (list: RegionId[], at: readonly [number, number]) => list.reduce((a, b) => (gap(b, at) < gap(a, at) ? b : a));
/** Земля посередине куска. */
const middle = (list: RegionId[]) => nearest(list, [0, 1].map((i) => list.reduce((sum, id) => sum + REGIONS[id].pos[i], 0) / list.length) as [number, number]);

/**
 * Метки края: сколько в нём войск у каждой стороны. Обычно метка одна, а если край поделили враги —
 * у каждого лагеря своя, на той части, которую он держит. Нечего показать издалека — меток нет.
 */
function groupPost(game: GameState, { name, at, lands, minor }: Group, cut: Set<RegionId>): Post[] {
  const sums = new Map<Side, Army>();
  for (const id of lands)
    for (const army of stack(game, id)) {
      const sum = sums.get(army.side);
      if (sum) sum.troops += army.troops;
      else if (!minor || (army.side in FACTIONS && army.side !== 'NEU')) sums.set(army.side, { ...army });
    }
  const sides = camps(game, [...sums.values()].sort((a, b) => b.troops - a.troops));
  // чей это кусок: хозяина земли, у ничьей для войны земли — самого сильного гостя, иначе главного лагеря
  const campOf = (id: RegionId) => {
    const here = [sideOf(game, id), ...stack(game, id).map((army) => army.side)];
    for (const side of here) {
      const camp = sides.findIndex((list) => list.some((army) => army.side === side));
      if (camp >= 0) return camp;
    }
    return 0;
  };
  const owners = lands.map(campOf);
  // имя и привычное место — у того, кто держит середину края
  const heart = campOf(nearest(lands, at));
  return sides.map((all, camp): Post => {
    let part = lands.filter((_, i) => owners[i] === camp);
    // лагерь только гостит в чужих землях
    if (!part.length) part = lands.filter((id) => stack(game, id).some((army) => all.some(({ side }) => side === army.side)));
    const armies = all.filter((army) => army.troops > 0);
    // столицы мелких государств издалека не видны, как и их армии
    const seat = minor ? null : (part.map((id) => seatOf(game, id)).find(Boolean) ?? null);
    const main = part.filter((id) => sideOf(game, id) === all[0].side);
    const id = main.find((x) => SEATS[x]) ?? main[0] ?? part.find((x) => stack(game, x).some((army) => army.side === all[0].side)) ?? part[0];
    const snow = part.filter((x) => frozen(game, x)).length * 2 > part.length;
    const [x, y] = camp === heart ? at : REGIONS[middle(part)].pos;
    const title = camp === heart ? name : '';
    return { id, lands: part.length > 1 ? part : undefined, name: title, x, y, armies: armies.length ? armies : [all[0]], seat, snow, cut: part.some((x) => cut.has(x)), dim: false, rank: rankOf(seat) };
  });
}
/** Ярлыки издалека: по одному на край, а у поделённого врагами — по одному на каждый лагерь. В Египетском походе земель мало, там края не нужны. */
export function groupPosts(game: GameState): Post[] {
  if (game.scenario === 'egypt') return [];
  const cut = trapped(game);
  return GROUPS.flatMap((group) => groupPost(game, group, cut))
    .sort((a, b) => a.rank - b.rank)
    .concat(fleets(game));
}

export const armyText = (army: Army) => (!army.troops ? '' : army.landing ? `десант ${menShort(army.troops)}` : menShort(army.troops));
