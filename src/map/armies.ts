import { FACTIONS, REGIONS, SEATS_IN } from '../game/data';
import { atWar, guestsIn, sideName, sideOf } from '../game/diplomacy';
import { counted, type Pockets, pockets } from '../game/supply';
import { canMarch, force, frozen, home, lands, me } from '../game/engine';
import { menShort } from '../game/men';
import type { FactionId, GameState, Landing, RegionId, Side } from '../game/types';
import { type Group, GROUPS } from './groups';

/** Одна армия на карте: чей флаг и сколько людей. */
export interface Army {
  side: Side;
  color: string;
  troops: number;
  /** Какая доля силы осталась на конце линии снабжения; полная или неизвестна — нет. */
  power?: number;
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
  /** В краю стоят враги: столько первых армий — слева от черты, остальные справа, каждый лагерь своим столбиком. */
  split?: number;
  /** Чья это столица; `held` — хозяин на месте, иначе флаг серый. */
  seat: { side: Side; held: boolean; power: boolean } | null;
  snow: boolean;
  /** Армия в окружении. Только у отдельных земель: у целого края непонятно, кто и где окружён. */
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
  const side = SEATS_IN[game.scenario][id];
  // малое государство живо, пока его столица за ним самим
  return side ? { side, held: sideOf(game, id) === side, power: side in FACTIONS } : null;
}

/** Армии земли вместе с их силой: она зависит от длины линии снабжения. */
function rated(game: GameState, id: RegionId, rations: Pockets): Army[] {
  return stack(game, id).map((army) => {
    if (!(army.side in FACTIONS) || !counted(game, army.side as FactionId)) return army;
    const power = Math.round(rations(army.side as FactionId).power(id) * 100) / 100;
    return power < 1 ? { ...army, power } : army;
  });
}
/** Стоит ли здесь чья-нибудь окружённая армия. */
const trapped = (game: GameState, id: RegionId, rations: Pockets) =>
  (Object.keys(FACTIONS) as FactionId[]).some((f) => force(game, f, id) > 0 && rations(f).has(id));

/** Страна, которая подписана у этой земли: здесь её столица, и она её держит. */
function countryOf(game: GameState, id: RegionId) {
  const side = seatOf(game, id)?.side ?? SEATS_IN[game.scenario][id];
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
  const rations = pockets(game);
  return lands(game)
    .map((id): Post => {
      const seat = seatOf(game, id);
      const [x, y] = REGIONS[id].pos;
      const armies = rated(game, id, rations);
      // пустая столица показывает один флаг
      if (!armies.length && seat?.held) armies.push({ side: seat.side, color: '', troops: 0 });
      return { id, name: countryOf(game, id), x, y, armies, seat, snow: frozen(game, id), cut: trapped(game, id, rations), dim: !!armies.length && tired(id, me(game)), rank: rankOf(seat) };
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

/**
 * Метка края: сколько в нём войск у каждой стороны. Если в краю стоят враги, между ними черта:
 * слева лагерь, который держит запад края, справа — восток. Нечего показать издалека — метки нет.
 */
function groupPost(game: GameState, { name, at: [x, y], lands, minor }: Group): Post[] {
  const sums = new Map<Side, Army>();
  for (const id of lands)
    for (const army of stack(game, id)) {
      const sum = sums.get(army.side);
      if (sum) sum.troops += army.troops;
      else if (!minor || (army.side in FACTIONS && army.side !== 'NEU')) sums.set(army.side, { ...army });
    }
  const all = [...sums.values()].sort((a, b) => b.troops - a.troops);
  if (!all.length) return [];
  /** Середина лагеря с запада на восток: по его землям, а если он только гостит — по тем, где стоит. */
  const west = (camp: Army[]) => {
    const ours = (side: Side) => camp.some((army) => army.side === side);
    const held = lands.filter((id) => ours(sideOf(game, id)));
    const part = held.length ? held : lands.filter((id) => stack(game, id).some((army) => ours(army.side)));
    return part.reduce((sum, id) => sum + REGIONS[id].pos[0], 0) / part.length;
  };
  // бывает и третий лагерь, враждебный обоим: он встаёт к первому с востока
  const [first, ...others] = camps(game, all).sort((a, b) => west(a) - west(b));
  const armies = [...first, ...others.flat().sort((a, b) => b.troops - a.troops)];
  // столицы мелких государств издалека не видны, как и их армии
  const seat = minor ? null : (lands.map((id) => seatOf(game, id)).find(Boolean) ?? null);
  const main = lands.filter((id) => sideOf(game, id) === all[0].side);
  const id = main.find((l) => SEATS_IN[game.scenario][l]) ?? main[0] ?? lands.find((l) => stack(game, l).some((army) => army.side === all[0].side)) ?? lands[0];
  const snow = lands.filter((l) => frozen(game, l)).length * 2 > lands.length;
  return [{ id, lands: lands.length > 1 ? lands : undefined, name, x, y, armies, split: others.length ? first.length : undefined, seat, snow, dim: false, rank: rankOf(seat) }];
}
/** Ярлыки издалека: по одному на край. В Египетском походе земель мало, там края не нужны. */
export function groupPosts(game: GameState): Post[] {
  if (game.scenario === 'egypt') return [];
  return GROUPS[game.scenario].flatMap((group) => groupPost(game, group))
    .sort((a, b) => a.rank - b.rank)
    .concat(fleets(game));
}

export const armyText = (army: Army) => (!army.troops ? '' : army.landing ? `десант ${menShort(army.troops)}` : menShort(army.troops));
