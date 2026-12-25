import { GROUPS } from '../map/groups';
import { allied, atWar, guestsIn, livingSides, pair, sideOf, troopsOf } from './diplomacy';
import { lands, neighbors } from './engine';
import type { GameState, RegionId, Side } from './types';

/** Участник войны: сколько набрал с тех пор, как вступил в неё, и сколько войск у него сейчас. */
export interface Fighter {
  side: Side;
  /** С какого хода воюет с тем лагерем. */
  since: number;
  recruited: number;
  troops: number;
}
/** Место, где враги стоят рядом с нами. */
export interface Contact {
  id: RegionId;
  theirs: number;
  /** Мои войска и войска союзников в соседних землях. */
  mine: number;
  allies: number;
}
/** Фронт: край, где стоит враг, и все места встречи в нём. */
export interface Front extends Omit<Contact, 'id'> {
  name: string;
  contacts: Contact[];
}
export interface War {
  /** Первым идёт сам игрок. */
  ours: Fighter[];
  theirs: Fighter[];
  fronts: Front[];
}

function fighter(s: GameState, side: Side, foes: Side[]): Fighter {
  const start = s.counted ?? 1;
  const starts = foes.filter((x) => atWar(s, side, x)).map((x) => s.since?.[pair(side, x)] ?? { turn: start, at: { [side]: 0 } });
  const first = starts.reduce((a, b) => (b.turn < a.turn || (b.turn === a.turn && b.at[side] < a.at[side]) ? b : a));
  return { side, since: first.turn, recruited: (s.levied?.[side] ?? 0) - first.at[side], troops: troopsOf(s, side) };
}

/** Все нынешние войны игрока вместе: он и союзники, у которых с ним есть общий враг, против его врагов. Мир — null. */
export function warOf(s: GameState, f: Side): War | null {
  const sides = livingSides(s);
  const foes = sides.filter((x) => atWar(s, f, x));
  if (!foes.length || !sides.includes(f)) return null;
  const friends = sides.filter((x) => allied(s, x, f) && foes.some((y) => atWar(s, x, y)));
  const strong = (a: Fighter, b: Fighter) => b.troops - a.troops || b.recruited - a.recruited;
  return {
    ours: [fighter(s, f, foes), ...friends.map((x) => fighter(s, x, foes)).sort(strong)],
    theirs: foes.map((x) => fighter(s, x, [f])).sort(strong),
    fronts: fronts(s, f, friends, foes),
  };
}

function fronts(s: GameState, f: Side, friends: Side[], foes: Side[]): Front[] {
  /** Войска этих сторон в земле: хозяин и гости. */
  const inLand = (id: RegionId, camp: Side[]) =>
    (camp.includes(sideOf(s, id)) ? s.regions[id].troops : 0) + guestsIn(s, id).reduce((sum, [x, n]) => sum + (camp.includes(x) ? n : 0), 0);
  const camp = [f, ...friends];
  const ourLands = new Set(lands(s).filter((id) => camp.includes(sideOf(s, id)) || inLand(id, camp)));
  /** Враг и наши земли рядом с ним. */
  const meets = lands(s)
    .filter((id) => foes.includes(sideOf(s, id)))
    .map((id) => ({ id, near: neighbors(s, id).filter((n) => ourLands.has(n)) }))
    .filter(({ near }) => near.length);
  // одна наша земля может стоять против нескольких вражеских: в итоге фронта её армия считается один раз
  const total = (spots: typeof meets) => {
    const near = [...new Set(spots.flatMap((m) => m.near))];
    const sum = (ids: RegionId[], who: Side[]) => ids.reduce((all, id) => all + inLand(id, who), 0);
    return { theirs: sum(spots.map((m) => m.id), foes), mine: sum(near, [f]), allies: sum(near, friends) };
  };
  const size = (x: Omit<Contact, 'id'>) => x.theirs + x.mine + x.allies;
  return GROUPS.map(({ name, lands: inGroup }) => {
    const spots = meets.filter(({ id }) => inGroup.includes(id));
    const contacts = spots.map((spot) => ({ id: spot.id, ...total([spot]) })).filter(size);
    return { name, ...total(spots), contacts: contacts.sort((a, b) => size(b) - size(a)) };
  })
    .filter(size)
    .sort((a, b) => size(b) - size(a));
}
