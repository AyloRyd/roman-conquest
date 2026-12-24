import { FACTIONS, REGIONS, SEATS } from '../game/data';
import { guestsIn, sideOf } from '../game/diplomacy';
import { canMarch, frozen, home, lands, me } from '../game/engine';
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
  /** Все земли края; нет — это метка одной земли. */
  lands?: RegionId[];
  name: string;
  x: number;
  y: number;
  /** Снизу вверх: самая большая — первая. */
  armies: Army[];
  /** Чья это столица; `held` — хозяин на месте, иначе флаг серый. */
  seat: { side: Side; held: boolean; power: boolean } | null;
  snow: boolean;
  /** Эта армия уже ходила. */
  dim: boolean;
  /** Чем больше, тем выше лежит и тем меньше уступает место соседям. */
  rank: number;
}

/** Армии земли снизу вверх: большая внизу, при равенстве ниже хозяин. */
export function stack(game: GameState, id: RegionId): Army[] {
  const { owner, troops } = game.regions[id];
  const host: Army = { side: sideOf(game, id), color: FACTIONS[owner].dark, troops };
  const guests = guestsIn(game, id).map(([f, n]): Army => ({ side: f, color: FACTIONS[f].dark, troops: n }));
  const all = [host, ...guests].filter((army) => army.troops > 0).sort((a, b) => b.troops - a.troops);
  return all.length ? all : [host];
}

/** Чья столица и на месте ли хозяин. В Египте столица одна — дом Романа. */
function seatOf(game: GameState, id: RegionId): Post['seat'] {
  if (game.scenario === 'egypt') return id === home(game) ? { side: 'R', held: game.regions[id].owner === 'R', power: true } : null;
  const side = SEATS[id];
  // малое государство живо, пока его столица за ним самим
  return side ? { side, held: sideOf(game, id) === side, power: side in FACTIONS } : null;
}

/** Середина морского пути: здесь десант ждёт высадки. */
export const atSea = ({ sea: [a, b] }: Landing) => REGIONS[a].pos.map((v, i) => (v + REGIONS[b].pos[i]) / 2) as [number, number];

/** Десанты: ярлык посреди моря, поверх всех. Нажатие на него открывает землю, куда он плывёт. */
const fleets = (game: GameState): Post[] =>
  (game.landings ?? []).map((l) => {
    const [x, y] = atSea(l);
    return { id: l.to, name: '', x, y, armies: [{ side: l.owner, color: FACTIONS[l.owner].dark, troops: l.troops, landing: true }], seat: null, snow: false, dim: false, rank: 4 };
  });

/** Кто поверх: столицы выше соседей, выше всех Роман. */
const rankOf = (seat: Post['seat']) => (!seat ? 0 : seat.side === 'R' ? 3 : seat.power ? 2 : 1);

export function posts(game: GameState, diplo: boolean): Post[] {
  const tired = (id: RegionId, f: FactionId) => !diplo && game.mode === 'march' && game.regions[id].owner === f && !canMarch(game, id);
  return lands(game)
    .map((id): Post => {
      const seat = seatOf(game, id);
      const [x, y] = REGIONS[id].pos;
      return { id, name: REGIONS[id].name, x, y, armies: stack(game, id), seat, snow: frozen(game, id), dim: tired(id, me(game)), rank: rankOf(seat) };
    })
    .sort((a, b) => a.rank - b.rank)
    .concat(fleets(game));
}

/** Общая метка края: сколько в нём войск у каждой стороны. null — показывать издалека нечего. */
function groupPost(game: GameState, { name, at: [x, y], lands, minor }: Group): Post | null {
  const sums = new Map<Side, Army>();
  for (const id of lands)
    for (const army of stack(game, id)) {
      const sum = sums.get(army.side);
      if (sum) sum.troops += army.troops;
      else if (!minor || (army.side in FACTIONS && army.side !== 'NEU')) sums.set(army.side, { ...army });
    }
  const all = [...sums.values()].sort((a, b) => b.troops - a.troops);
  if (!all.length) return null;
  const armies = all.filter((army) => army.troops > 0);
  // столицы мелких государств издалека не видны, как и их армии
  const seat = minor ? null : (lands.map((id) => seatOf(game, id)).find(Boolean) ?? null);
  const main = lands.filter((id) => sideOf(game, id) === all[0].side);
  const id = main.find((x) => SEATS[x]) ?? main[0] ?? lands[0];
  const snow = lands.filter((x) => frozen(game, x)).length * 2 > lands.length;
  return { id, lands: lands.length > 1 ? lands : undefined, name, x, y, armies: armies.length ? armies : [all[0]], seat, snow, dim: false, rank: rankOf(seat) };
}
/** Ярлыки издалека: по одному на край. В Египетском походе земель мало, там края не нужны. */
export function groupPosts(game: GameState): Post[] {
  if (game.scenario === 'egypt') return [];
  return GROUPS.map((group) => groupPost(game, group))
    .filter((post) => post !== null)
    .sort((a, b) => a.rank - b.rank)
    .concat(fleets(game));
}

export const armyText = (army: Army) => (army.landing ? `десант ${menShort(army.troops)}` : menShort(army.troops));
