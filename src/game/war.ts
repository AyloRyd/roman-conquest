import { startingRegions } from './data';
import { allied, atWar, landsOf, lawful, livingSides, pair, sideOf, troopsOf } from './diplomacy';
import { lands } from './engine';
import type { GameState, RegionId, ScenarioId, Side } from './types';

/** Война с одной страной глазами игрока. */
export interface War {
  side: Side;
  /** С какого хода. */
  since: number;
  /** Войск у меня и у врага. */
  mine: number;
  theirs: number;
  /** Какую долю его земель я занял и какую долю моих занял он, от 0 до 1. */
  won: number;
  lost: number;
  /** У врага не осталось земель. */
  fallen: boolean;
}

const starts: Partial<Record<ScenarioId, Pick<GameState, 'regions' | 'scenario'>>> = {};
/** Земли стороны в начале партии. */
const first = (s: GameState, side: Side) => {
  const start = (starts[s.scenario] ??= { regions: startingRegions(s.scenario), scenario: s.scenario });
  return lands(s).filter((id) => sideOf(start as GameState, id) === side);
};

/** Все войны игрока: и с теми, у кого он уже занял всё. Сильные враги первыми. В Египте дипломатии нет, и списка тоже. */
export function warsOf(s: GameState, f: Side): War[] {
  if (s.scenario === 'egypt') return [];
  const mine = troopsOf(s, f);
  return Object.keys(s.relations)
    .map((key) => key.split('|'))
    .filter((sides) => sides.includes(f))
    .map(([a, b]) => (a === f ? b : a))
    .filter((x) => atWar(s, f, x) && (landsOf(s, x).length || lands(s).some((id) => lawful(s, id) === x)))
    .map((side) => {
      const war = s.since?.[pair(f, side)];
      const share = (from: Side, to: Side) => {
        const had: RegionId[] = war?.held?.[from] ?? first(s, from);
        return had.length ? had.filter((id) => sideOf(s, id) === to).length / had.length : 0;
      };
      return { side, since: war?.turn ?? 1, mine, theirs: troopsOf(s, side), won: share(side, f), lost: share(f, side), fallen: !landsOf(s, side).length };
    })
    .sort((a, b) => Number(a.fallen) - Number(b.fallen) || b.theirs - a.theirs);
}

/** Все войска двух лагерей: мои с союзниками, которые воюют с тем же врагом, и всех моих врагов. */
export function camps(s: GameState, f: Side) {
  const sides = livingSides(s);
  const foes = sides.filter((x) => atWar(s, f, x));
  const friends = sides.filter((x) => allied(s, x, f) && foes.some((y) => atWar(s, x, y)));
  const sum = (list: Side[]) => list.reduce((all, x) => all + troopsOf(s, x), 0);
  return { ours: sum([f, ...friends]), theirs: sum(foes) };
}
