import { describe, expect, it } from 'vitest';
import { newGame } from '../game/testing';
import { REGION_IDS } from '../game/data';
import { armyText, groupPosts, postKey, posts, stack } from './armies';
import { between, clampView, fitBox, groupScale, labelScale, MIN_WIDTH, moveView, overviewScale, penOf, scaleOf, wheelFactor, WORLD } from './camera';
import { GROUPS } from './groups';
import { type Rect, Spread } from './labels';
import { countryOps, groundOps } from './scene';
import { STANCE } from '../components/Diplomacy';
import type { RegionId, Side } from '../game/types';

const DESKTOP = { w: 1051, h: 824 };
const PHONE = { w: 390, h: 527 };

const game = () => newGame(1);
/** Прямоугольники ярлыков примерно как на экране. */
const rects = (list: ReturnType<typeof posts>): Rect[] =>
  list.map(({ armies, seat }) => {
    const half = (seat ? 8 : 7) + Math.max(...armies.map((a) => armyText(a).length)) * 3.2 + 6;
    return { left: -half, right: half, top: -7, bottom: 7 };
  });
/** Сколько площади ярлыков спрятано под соседями, доля от всей. */
function hidden(scale: number, size: typeof DESKTOP, list = posts(game(), false), bigger = 1) {
  const boxes = rects(list);
  const spread = new Spread(list, boxes, (s) => labelScale(s, size) * bigger);
  const k = labelScale(scale, size) * bigger;
  const at = list.map(({ x, y }, i) => {
    const [dx, dy] = spread.at(i, scale);
    const b = boxes[i];
    return [x * scale + dx + b.left * k, y * scale + dy + b.top * k, x * scale + dx + b.right * k, y * scale + dy + b.bottom * k];
  });
  let lost = 0;
  let all = 0;
  at.forEach((a, i) => {
    all += (a[2] - a[0]) * (a[3] - a[1]);
    for (const b of at.slice(i + 1)) lost += Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  });
  return lost / all;
}

describe('масштаб карты', () => {
  it('чем ближе карта, тем тоньше границы, а ярлыки вблизи крупнее', () => {
    for (const size of [DESKTOP, PHONE]) {
      const scales = [1, 1.5, 2, 3, 4].map((k) => overviewScale(size) * k).filter((s) => s <= size.w / MIN_WIDTH);
      const pens = scales.map((s) => penOf(s, size));
      expect(pens).toEqual([...pens].sort((a, b) => b - a));
      expect(new Set(pens).size).toBe(pens.length);
      // на обзорной карте размер прежний, вплотную — на четверть больше, а между ними ярлыки почти не мельчают
      const labels = scales.map((s) => labelScale(s, size));
      expect(labelScale(size.w / MIN_WIDTH, size) / labels[0]).toBeGreaterThan(1.15);
      expect(Math.min(...labels) / labels[0]).toBeGreaterThan(0.9);
    }
  });

  it('масштаб колесом держит точку под курсором на месте', () => {
    const v = clampView({ x: 200, y: 300, w: 500 }, DESKTOP);
    const at = { x: 300, y: 200 };
    const next = moveView(v, DESKTOP, 0, 0, wheelFactor(-120, 0, false), at);
    expect(scaleOf(next, DESKTOP)).toBeCloseTo(scaleOf(v, DESKTOP) * 1.15);
    expect(next.x + at.x / scaleOf(next, DESKTOP)).toBeCloseTo(v.x + at.x / scaleOf(v, DESKTOP));
  });

  it('тачпад мелкими шагами даёт то же, что один щелчок колеса', () => {
    const small = Array.from({ length: 12 }, () => wheelFactor(10, 0, false)).reduce((a, b) => a * b);
    expect(small).toBeCloseTo(wheelFactor(120, 0, false));
    expect(wheelFactor(3, 1, false)).toBeCloseTo(wheelFactor(120, 0, false));
  });

  it('плавный переход начинается и кончается ровно там, где надо', () => {
    const [a, b] = [fitBox(DESKTOP, WORLD), { x: 200, y: 300, w: 400 }];
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1)).toEqual(b);
    expect(between(a, b, 0.5).w).toBeCloseTo(Math.sqrt(a.w * b.w));
  });
});

describe('большие края', () => {
  const label = (s: ReturnType<typeof game>, name: string) => groupPosts(s).find((post) => post.name === name);

  it('каждая земля входит ровно в один край', () => {
    for (const groups of Object.values(GROUPS)) expect(groups.flatMap(({ lands }) => lands).sort()).toEqual([...REGION_IDS].sort());
  });

  it('у каждой державы сумма по краям равна сумме по землям', () => {
    const s = game();
    // свои гости в чужом краю тоже считаются
    s.guests = { bav: { R: 4 }, swi: { AUT: 2 } };
    const count = (list: ReturnType<typeof posts>) => {
      const sums: Record<string, number> = {};
      for (const { side, troops } of list.flatMap((post) => post.armies)) sums[side] = (sums[side] ?? 0) + troops;
      return sums;
    };
    const [near, far] = [count(posts(s, false)), count(groupPosts(s))];
    for (const power of ['R', 'GBR', 'AUT', 'PRU', 'RUS', 'ESP', 'OTT', 'SWE', 'POR']) expect([power, far[power]]).toEqual([power, near[power]]);
  });

  it('армии мелких немцев и итальянцев издалека не видны, а войска держав там видны', () => {
    const s = game();
    // из держав там сначала только гарнизон прусских анклавов
    expect(label(s, 'Германия')!.armies).toMatchObject([{ side: 'PRU', troops: s.regions.enk.troops }]);
    s.regions.enk.troops = 0;
    expect(label(s, 'Германия')).toBeUndefined();
    expect(label(s, 'Италия')!.armies.map((a) => a.side)).toEqual(['R']);
    // Голландия — в том же краю, а Пруссия — отдельный
    expect(GROUPS.europe.find(({ name }) => name === 'Германия')!.lands).toEqual(expect.arrayContaining(['ned', 'han', 'bav', 'sax', 'enk']));
    expect(GROUPS.europe.find(({ name }) => name === 'Пруссия')!.lands).toContain('brb');
    expect(GROUPS.europe.find(({ name }) => name === 'Пруссия')!.lands).not.toContain('enk');
    s.guests = { bav: { R: 4 }, sax: { AUT: 6 } };
    // враги в одном краю: столбики по обе стороны черты, Роман западнее
    s.regions.bav.troops = 0;
    expect(label(s, 'Германия')).toMatchObject({ split: 1, armies: [{ side: 'R', troops: 4 }, { side: 'AUT', troops: 6 }] });
  });

  it('в краю враги: метка одна, на своём месте, а лагеря по разные стороны черты', () => {
    const s = game();
    const [x, y] = [label(s, 'Австрия')!.x, label(s, 'Австрия')!.y];
    expect(label(s, 'Австрия')!.split).toBeUndefined();
    for (const id of ['tir', 'ven', 'slz'] as const) s.regions[id] = { owner: 'R', troops: 20 };
    s.guests = { boh: { RUS: 400 }, tir: { ESP: 3 } };
    const all = () => groupPosts(s).filter((post) => post.lands?.includes('tir'));
    expect(all()).toMatchObject([{ name: 'Австрия', x, y, split: 2 }]);
    // Роман вторгся с запада — он слева; в столбике самая большая армия снизу, даже если она союзная
    expect(all()[0].armies.map((a) => a.side)).toEqual(['R', 'ESP', 'RUS', 'AUT']);
    // вторгся с востока — справа
    for (const id of ['tir', 'ven', 'slz'] as const) s.regions[id] = { owner: 'AUT', troops: 5 };
    s.guests = {};
    for (const id of ['zat', 'uzh', 'tra'] as const) s.regions[id] = { owner: 'R', troops: 20 };
    expect(all()[0].armies.map((a) => a.side)).toEqual(['AUT', 'R']);
    // помирились — черты нет
    s.relations = {};
    expect(all()).toMatchObject([{ name: 'Австрия', split: undefined }]);
  });

  it('у десанта свой ярлык, хотя он плывёт к той же земле', () => {
    const s = game();
    s.landings = [{ id: 3, owner: 'GBR', from: 'gbr', to: 'blg', troops: 16, turn: 1, sea: ['gbr', 'blg'] }];
    const keys = posts(s, false).map(postKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('столица видна и на метке края', () => {
    expect(label(game(), 'Франция')).toMatchObject({ id: 'fra', seat: { side: 'R', held: true } });
    expect(label(game(), 'Турция')).toMatchObject({ id: 'ott', seat: { side: 'OTT', held: true } });
    expect(label(game(), 'Балканы')!.seat).toBeNull();
  });

  it('в Египетском походе земель мало: края не нужны', () => {
    expect(groupPosts(newGame(1, 'egypt'))).toEqual([]);
  });

  it('вся карта — края, а два нажатия на «плюс» на компьютере раскрывают провинции', () => {
    for (const size of [DESKTOP, PHONE]) expect(overviewScale(size)).toBeLessThan(groupScale(size));
    expect(overviewScale(DESKTOP) * 1.4 ** 2).toBeGreaterThan(groupScale(DESKTOP));
  });
});

describe('ярлыки войск', () => {
  it('рядом со столицей отходит сосед, а не она', () => {
    const box = { left: -20, right: 20, top: -7, bottom: 7 };
    const spots = [{ x: 100, y: 100, rank: 0 }, { x: 104, y: 108, rank: 2 }];
    const spread = new Spread(spots, [box, box], () => 1);
    const [land, capital] = [0, 1].map((i) => Math.hypot(...spread.at(i, 1)));
    expect(land).toBeGreaterThan(capital * 2);
  });

  it('где тесно, от ярлыка остаётся флаг, но столицы видны целиком, а вблизи — все', () => {
    const list = posts(game(), false);
    const dot = { left: -7, right: 7, top: -7, bottom: 7 };
    const spread = new Spread(list, rects(list), (s) => labelScale(s, PHONE), list.map((p) => (p.rank ? undefined : dot)));
    const folded = (scale: number) => list.filter((_, i) => spread.folded(i, scale));
    const far = folded(overviewScale(PHONE));
    expect(far.length).toBeGreaterThan(0);
    expect(far.length).toBeLessThan(list.length / 3);
    expect(far.every((p) => !p.seat)).toBe(true);
    expect(folded(scaleOf({ x: 0, y: 0, w: MIN_WIDTH }, PHONE))).toEqual([]);
  });

  it('армии стоят столбиком: самая большая снизу', () => {
    const s = game();
    s.regions.fra.troops = 6;
    s.guests = { fra: { ESP: 9, OTT: 2 } };
    expect(stack(s, 'fra').map((a) => [a.side, a.troops])).toEqual([['ESP', 9], ['R', 6], ['OTT', 2]]);
    s.guests = { fra: { ESP: 6 } };
    expect(stack(s, 'fra').map((a) => a.side)).toEqual(['R', 'ESP']);
  });

  it('у пустой земли ярлыка с войсками нет, а у пустой столицы остаётся флаг', () => {
    const s = game();
    s.regions.lyo.troops = 0;
    expect(stack(s, 'lyo')).toEqual([]);
    s.regions.fra.troops = 0;
    const at = (id: string) => posts(s, false).find((post) => post.id === id)!;
    expect([at('lyo').armies, at('lyo').name]).toEqual([[], '']);
    // подписаны страны у своих столиц, а не провинции
    expect([at('aut').name, at('fra').name, at('oen').name]).toEqual(['Австрия', 'Империя Романа', '']);
    expect(at('fra').armies.map(armyText)).toEqual(['']);
  });

  it('ярлыки почти не закрывают друг друга', () => {
    // издалека видны метки краёв, а ярлыки провинций — с того приближения, на котором края раскрываются
    for (const size of [DESKTOP, PHONE]) {
      expect(hidden(overviewScale(size), size, groupPosts(game()), 1.25)).toBeLessThan(0.01);
      expect(hidden(groupScale(size) * 0.94, size)).toBeLessThan(0.01);
    }
    expect(hidden(2, DESKTOP)).toBeLessThan(0.01);
    expect(hidden(390 / 700, PHONE)).toBeLessThan(0.08);
  });
});

describe('плитки', () => {
  it('смена хозяина меняет только саму землю', () => {
    const [a, b] = [game(), game()];
    b.regions.lyo.owner = 'AUT';
    const [was, now] = [groundOps(a, null), groundOps(b, null)].map((ops) => new Set(ops.map((op) => JSON.stringify(op))));
    const changed = [...now].filter((op) => !was.has(op)).flatMap((op) => (JSON.parse(op) as { paths: string[] }).paths);
    expect(new Set(changed)).toEqual(new Set(['lyo']));
  });
});

it('карта отношений смотрит глазами выбранной страны: она синяя, её союзники зелёные, враги красные', () => {
  const s = newGame(1);
  const fill = (as: Side, id: RegionId) => groundOps(s, as).findLast((op) => op.paths[0] === id && op.fill && op.fill !== 'hatch')!.fill;
  expect((['fra', 'aut', 'rus', 'ott'] as const).map((id) => fill('R', id))).toEqual([STANCE.me, STANCE.war, STANCE.war, STANCE.peace]);
  expect((['fra', 'aut', 'rus', 'ott'] as const).map((id) => fill('AUT', id))).toEqual([STANCE.war, STANCE.me, STANCE.ally, STANCE.peace]);
  // Ганновер пропускает австрийцев, но не французов
  expect([fill('AUT', 'han'), fill('R', 'han')]).toEqual([STANCE.pass, STANCE.peace]);
});

it('у выбранной Франции остаётся граница между Пьемонтом и Миланом', () => {
  const ops = countryOps(newGame(1), 'R', 'R');
  const last = (path: string) => ops.findLastIndex((op) => op.paths.includes(path));
  expect(last('st:CIS')).toBeGreaterThan(Math.max(last('pie'), last('ita')));
});
