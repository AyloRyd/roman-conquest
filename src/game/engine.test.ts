import { describe, expect, it } from 'vitest';
import { MAP } from '../assets/map';
import { NEIGHBORS, REGION_IDS, REGIONS, UNIONS } from './data';
import { canMarch, income, marchSize, newGame, ownedBy, reduce } from './engine';
import type { Action, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const tap = (region: RegionId): Action => ({ type: 'tap', region });

describe('правила', () => {
  it('начинается с одной Франции', () => {
    const s = newGame(1);
    expect(ownedBy(s, 'R')).toEqual(['fra']);
    expect(s.reserve).toBe(income(s));
  });

  it('не меняет старое состояние и воспроизводится по зерну', () => {
    const s = newGame(7);
    const before = structuredClone(s);
    const a = play(s, { type: 'endTurn' }, { type: 'endTurn' });
    expect(s).toEqual(before);
    expect(play(s, { type: 'endTurn' }, { type: 'endTurn' })).toEqual(a);
  });

  it('рекруты ставятся только на свои земли', () => {
    const s = newGame(1);
    expect(play(s, tap('spa')).reserve).toBe(s.reserve);
    const after = play(s, tap('fra'));
    expect(after.reserve).toBe(s.reserve - 1);
    expect(after.regions.fra.troops).toBe(s.regions.fra.troops + 1);
  });

  it('армия ходит раз за ход и только к соседям', () => {
    const s = play(newGame(1), { type: 'mode', mode: 'march' }, tap('fra'));
    expect(play(s, tap('rus')).selected).toBe('fra');
    const after = play(s, tap('swi'));
    expect(after.acted).toContain('fra');
    expect(canMarch(after, 'fra')).toBe(false);
  });

  it('первая потеря Франции — Эльба, вторая — поражение', () => {
    const doomed = (s: GameState) => {
      s.regions.fra.troops = 0;
      s.reserve = 0;
      s.regions.gbr.troops = s.regions.ita.troops = s.regions.spa.troops = s.regions.pru.troops = 60;
      return s;
    };
    const until = (s: GameState, dialog: string) => {
      for (let i = 0; i < 20 && s.dialog !== dialog; i++) s = play(doomed(structuredClone(s)), { type: 'endTurn' });
      return s;
    };
    const elba = until(newGame(3), 'elba');
    expect(elba).toMatchObject({ dialog: 'elba', over: false });
    expect(elba.regions.fra.owner).toBe('R');
    expect(until(elba, 'defeat')).toMatchObject({ dialog: 'defeat', over: true });
  });

  it('союз провозглашается, когда взяты все его земли, и даёт рекрутов', () => {
    const s = newGame(1);
    s.regions.ppl = { owner: 'R', troops: 3 };
    s.regions.apl = { owner: 'AUT', troops: 1 };
    s.regions.fra.troops = 2;
    s.regions.ppl.troops = 40;
    const before = income(s);
    const after = play(s, { type: 'mode', mode: 'march' }, tap('ppl'), tap('apl'));
    expect(after.regions.apl.owner).toBe('R');
    expect(after.unions).toEqual(['warsaw']);
    expect(income(after)).toBe(before + REGIONS.apl.income + UNIONS.warsaw.bonus);
  });

  it('союз распадается, если земля потеряна', () => {
    const s = newGame(1);
    for (const id of UNIONS.rhine.parts) s.regions[id] = { owner: 'R', troops: 1 };
    s.unions = ['rhine'];
    s.regions.han.troops = 1;
    s.regions.gbr.troops = 200;
    s.regions.pru.troops = s.regions.aut.troops = 200;
    let after = s;
    for (let i = 0; i < 10 && after.unions.length; i++) after = play(after, { type: 'endTurn' });
    expect(after.unions).toEqual([]);
    expect(after.log.some((e) => e.text.includes('распалось'))).toBe(true);
  });

  it('у каждой земли есть контур на карте и соседи', () => {
    for (const id of REGION_IDS) {
      expect(MAP.reg[id]?.d, id).toBeTruthy();
      expect(NEIGHBORS[id].length, id).toBeGreaterThan(0);
    }
  });

  it('последняя захваченная земля приносит победу', () => {
    const s = newGame(1);
    for (const id of REGION_IDS) s.regions[id] = { owner: 'R', troops: 5 };
    s.regions.spa = { owner: 'ESP', troops: 1 };
    s.regions.fra.troops = 90;
    expect(play(s, { type: 'mode', mode: 'march' }, tap('fra'), tap('spa'))).toMatchObject({ over: true, dialog: 'victory' });
  });
});

/** Простой бот: прикрывает Францию, остальное шлёт на слабейшего соседа. */
function botGame(seed: number) {
  let s = newGame(seed);
  const act = (a: Action) => (s = reduce(s, a));
  const foes = (id: RegionId) =>
    NEIGHBORS[id].filter((n) => s.regions[n].owner !== 'R').sort((a, b) => s.regions[a].troops - s.regions[b].troops);
  for (let turn = 0; turn < 80 && !s.over; turn++) {
    const threat = Math.max(0, ...foes('fra').map((id) => s.regions[id].troops));
    while (s.step !== 1) act({ type: 'cycleAmount' });
    while (s.reserve > 0 && s.regions.fra.troops < threat + 3) act(tap('fra'));
    if (s.reserve > 0) {
      act({ type: 'cycleAmount' });
      act({ type: 'cycleAmount' });
      const front = ownedBy(s, 'R')
        .filter((id) => id !== 'fra' && foes(id).length)
        .sort((a, b) => s.regions[b].troops - s.regions[a].troops);
      act(tap(front[0] ?? 'fra'));
    }
    act({ type: 'mode', mode: 'march' });
    for (const id of ownedBy(s, 'R')) {
      if (s.over || !canMarch(s, id)) continue;
      if (s.share !== (id === 'fra' ? 'half' : 'all')) act({ type: 'cycleAmount' });
      const [target] = foes(id);
      if (!target || marchSize(s, id) <= s.regions[target].troops + 1 || (target === 'rus' && s.turn % 4 === 0)) continue;
      act(tap(id));
      act(tap(target));
    }
    if (!s.over) act({ type: 'endTurn' });
  }
  return s;
}

it('баланс: бот выигрывает не всегда, но регулярно', () => {
  const games = Array.from({ length: 200 }, (_, i) => botGame(i * 7919 + 1));
  const rate = games.filter((g) => g.dialog === 'victory').length / games.length;
  console.log(`доля побед бота: ${Math.round(rate * 100)}%`);
  expect(rate).toBeGreaterThan(0.2);
  expect(rate).toBeLessThan(0.7);
}, 60_000);
