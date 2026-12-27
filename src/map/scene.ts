import { MAP } from '../assets/map';
import { CHAPTER_IDS, chapterOf, type ChapterId } from '../game/chapters';
import { FACTIONS, occupied, REGION_IDS, UNIONS } from '../game/data';
import { lands, me, party, routes, scenario, united as joined } from '../game/engine';
import { atWar, landsOf, lawful, sideOf, welcome } from '../game/diplomacy';
import { onCourse, titled } from '../game/history';
import type { GameState, RegionId, Side } from '../game/types';
import { STANCE, stance } from '../components/Diplomacy';

/** Одно действие художника: залить и обвести контуры. Ширина и штрихи — в «перьях» (см. penOf). */
export interface Op {
  /** Имена контуров из OUTLINES; у моря пусто: оно всюду, где нет суши. */
  paths: string[];
  /** Цвет, море или штриховка занятой земли. */
  fill?: string | 'sea' | 'hatch';
  stroke?: string;
  width?: number;
  dash?: [number, number];
  alpha?: number;
  /** Закрасить щели вокруг земли: ширину знает художник. */
  crack?: boolean;
}

const ATTACK = '#e0161e';
const MOVE = '#13a03b';
/** Объединения земель, например Рейнский союз: светлее самой империи. */
const UNITED = '#6f93ea';
/** Сосед, на которого нельзя напасть без войны. */
const CLOSED = '#5d574c';
const INK = '#3b2c12';
const GROUND = '#e9dfc6';

/** Все контуры карты под короткими именами: художнику их передают один раз. */
export const OUTLINES: Record<string, string> = { land: MAP.land, lakes: MAP.lakes };
for (const id of REGION_IDS) OUTLINES[id] = MAP.reg[id].d;
for (const [state, d] of Object.entries(MAP.inner)) OUTLINES['in:' + state] = d;
for (const [union, d] of Object.entries(MAP.unions)) OUTLINES['un:' + union] = d;
for (const [state, d] of Object.entries(MAP.states)) OUTLINES['st:' + state] = d;
for (const [state, d] of Object.entries(MAP.inner7)) OUTLINES['in7:' + state] = d;
for (const [state, d] of Object.entries(MAP.states7)) OUTLINES['st7:' + state] = d;
for (const id of CHAPTER_IDS) {
  for (const [state, d] of Object.entries(MAP.eras[id].inner)) OUTLINES[`in@${id}:${state}`] = d;
  for (const [state, d] of Object.entries(MAP.eras[id].states)) OUTLINES[`st@${id}:${state}`] = d;
}

/** Сюда можно привести войска миром: своя земля или земля союзника. */
export const friendly = (game: GameState, id: RegionId) => game.regions[id].owner === me(game) || welcome(game, me(game), sideOf(game, id));

/** Бледный цвет земли вне кампании: 30% цвета поверх суши. */
const pale = (color: string) => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [a, b] = [rgb(color), rgb(GROUND)];
  return '#' + a.map((v, i) => Math.round(v * 0.3 + b[i] * 0.7).toString(16).padStart(2, '0')).join('');
};

const LAKES: Op = { paths: ['lakes'], fill: '#a9cbe0', stroke: '#4a3a1a', width: 0.8 };
/** Пунктир между провинциями. */
const dashes = (path: string): Op => ({ paths: [path], stroke: '#4a3a1a', alpha: 0.7, width: 1.1, dash: [4, 3] });
/** Границы эпохи: у 1756 года свои государства. */
function borders(game: GameState) {
  const seven = game.scenario === 'seven';
  const chapter = chapterOf(game.scenario) && (game.scenario as ChapterId);
  const tag = chapter ? `@${chapter}:` : seven ? '7:' : ':';
  return {
    /** Государства, у которых внутри есть границы провинций. */
    split: chapter ? MAP.eras[chapter].inner : seven ? MAP.inner7 : MAP.inner,
    inner: (state: string) => dashes('in' + tag + state),
    border: (state: string): Op => ({ paths: ['st' + tag + state], stroke: INK, width: 2.2 }),
  };
}

function brushes(game: GameState, diplomacy: Side | null) {
  const active = new Set(lands(game));
  const united = (id: RegionId) => joined(game, id);
  const color = (id: RegionId) => (diplomacy ? STANCE[stance(game, diplomacy, id)] : FACTIONS[game.regions[id].owner].color);
  /** Заливка земли; тонкий контур того же цвета, чтобы между соседями не было щелей. */
  const land = (id: RegionId, outline?: Partial<Op>): Op => {
    const own = united(id) && !diplomacy ? UNITED : color(id);
    const fill = active.has(id) ? own : pale(own);
    return { paths: [id], fill, stroke: fill, width: 0.8, ...outline };
  };
  // занята чужими войсками — штриховка, а по договору своя или отвоёванная исконная уже нет; у выбранной земли она тоже остаётся, меняется только контур
  const foreign = (id: RegionId) => (onCourse(game) ? ![titled(game, id), lawful(game, id)].includes(sideOf(game, id)) : occupied(id, game.regions[id].owner, game.scenario));
  const hatch = (id: RegionId): Op[] => (active.has(id) && !united(id) && foreign(id) ? [{ paths: [id], fill: 'hatch' }] : []);
  return { color, land, hatch };
}

/** Море, суша и земли со всеми границами. */
export function groundOps(game: GameState, diplomacy: Side | null): Op[] {
  const { color, land, hatch } = brushes(game, diplomacy);
  const { split, inner, border } = borders(game);
  return [
    { paths: ['land'], fill: GROUND },
    // в контурах есть щели между соседями: вблизи тонкая граница их не закрывает, поэтому сначала красим их сами
    ...REGION_IDS.map((id): Op => ({ paths: [id], stroke: land(id).fill, crack: true })),
    // море ложится сверху и прячет всё, что вышло за берег
    { paths: [], fill: 'sea' },
    { paths: ['land'], stroke: '#b7a57c', width: 0.8 },
    ...REGION_IDS.map((id) => land(id)),
    ...REGION_IDS.flatMap(hatch),
    // пунктир между провинциями: каждая граница один раз, поэтому штрихи не накладываются
    ...Object.keys(split).map(inner),
    ...Object.keys(scenario(game).states).map(border),
    // объединение — одна страна: общий контур, свой цвет, вместо прежних границ внутри — пунктир между провинциями
    ...game.unions.flatMap((union): Op[] => {
      const extra = (UNIONS[union].extra ?? []).filter((id) => joined(game, id));
      const parts = [...UNIONS[union].parts, ...extra];
      // границы необязательных земель лежат отдельно, «союз:земля»: видны, пока все названные земли в союзе
      const inside = Object.keys(MAP.unions).filter((key) => key.split(':').every((x, i) => (i ? extra.includes(x as RegionId) : x === union)));
      return [
        { paths: parts, stroke: INK, width: 5 },
        // на карте отношений свои земли и земли союзников остаются разного цвета
        ...parts.map((id): Op => ({ paths: [id], fill: diplomacy ? color(id) : UNITED, stroke: diplomacy ? color(id) : UNITED, width: 1.6 })),
        ...inside.map((key) => dashes('un:' + key)),
      ];
    }),
    LAKES,
  ];
}

/** Выбранная земля и цели похода: поверх границ государств. */
export function litOps(game: GameState): Op[] {
  const { land, hatch } = brushes(game, null);
  const { selected, viewed } = game;
  // отмеченные вместе видят только общие цели
  const { from, goals } = party(game);
  const chosen = selected ? [selected] : from;
  const targets = selected ? [...routes(game, selected, me(game)).keys()] : goals;
  const outline = (id: RegionId): Partial<Op> => {
    if (chosen.includes(id)) return { stroke: '#ffd400', width: 5 };
    // земля, на которую нажали: обводим, чтобы были видны её границы
    if (!targets.includes(id)) return { stroke: '#14204a', width: 4.5 };
    return { stroke: friendly(game, id) ? MOVE : atWar(game, me(game), sideOf(game, id)) ? ATTACK : CLOSED, width: 4, dash: [10, 6] };
  };
  // подсвеченные земли рисуем последними, чтобы соседи не закрывали их контур
  const rank = (id: RegionId) => (chosen.includes(id) || id === viewed ? 2 : targets.includes(id) ? 1 : 0);
  const lit = REGION_IDS.filter((id) => rank(id) > 0).sort((a, b) => rank(a) - rank(b));
  return lit.length ? [...lit.flatMap((id) => [land(id, outline(id)), ...hatch(id)]), LAKES] : [];
}

/** Выбранная страна: общий контур вокруг всех её земель. */
export function countryOps(game: GameState, diplomacy: Side, side: Side): Op[] {
  const { land, hatch } = brushes(game, diplomacy);
  const { split, inner, border } = borders(game);
  const own = landsOf(game, side);
  const states = Object.entries(scenario(game).states).filter(([, { parts }]) => parts.some((id) => own.includes(id))).map(([state]) => state);
  return [
    { paths: own, stroke: '#14204a', width: 10 }, ...own.map((id) => land(id)), ...own.flatMap(hatch), ...states.filter((state) => split[state]).map(inner),
    // заливка закрыла границы между занятыми государствами, например между Пьемонтом и Миланом
    ...states.map(border), LAKES,
  ];
}
