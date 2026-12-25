import { describe, expect, it } from 'vitest';
import { landsOf, setRelation, troopsOf } from './diplomacy';
import { migrate, newGame, reduce } from './engine';
import type { Action, GameState, RegionId } from './types';
import { warOf } from './war';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const draft = (region: RegionId, amount: number): Action[] => [{ type: 'amount', amount }, { type: 'recruit', region }];

describe('набор и поход', () => {
  const tap = (region: RegionId): Action => ({ type: 'tap', region });
  const mode = (m: 'deploy' | 'march'): Action => ({ type: 'mode', mode: m });
  it('смена режима не снимает выбор земли', () => {
    let s = play(newGame(1), tap('fra'), mode('march'));
    expect([s.selected, s.viewed]).toEqual(['fra', null]);
    s = play(s, mode('deploy'));
    expect([s.selected, s.viewed]).toEqual([null, 'fra']);
    // в чужой земле армии нет: остаётся открытой карточка
    s = play(newGame(1), tap('tir'), mode('march'));
    expect([s.selected, s.viewed]).toEqual([null, 'tir']);
    s = play(s, mode('deploy'), { type: 'deselect' }, mode('march'));
    expect([s.selected, s.viewed]).toEqual([null, null]);
  });
});

describe('статистика войны', () => {
  it('в мире её нет, на старте ничего не набрано', () => {
    const s = newGame(1);
    const war = warOf(s, 'R')!;
    expect(war.ours.map((x) => x.side)).toEqual(expect.arrayContaining(['R', 'ESP', 'BAV', 'WUR', 'BAD']));
    expect(war.ours[0].side).toBe('R');
    expect(war.theirs.map((x) => x.side).sort()).toEqual(['AUT', 'GBR', 'NAP', 'RUS', 'SWE']);
    for (const x of [...war.ours, ...war.theirs]) expect([x.recruited, x.since, x.troops], x.side).toEqual([0, 1, troopsOf(s, x.side)]);
    s.relations = {};
    expect(warOf(s, 'R')).toBeNull();
  });

  it('считает поставленных рекрутов, и те, кого не расставили, тоже попадают в счёт', () => {
    let s = newGame(1);
    const reserve = s.reserve;
    s = play(s, ...draft('fra', 2));
    expect(warOf(s, 'R')!.ours[0].recruited).toBe(2);
    s = play(s, { type: 'endTurn' });
    const war = warOf(s, 'R')!;
    expect(war.ours[0].recruited).toBe(reserve);
    // компьютерные державы тоже набрали
    for (const x of ['AUT', 'RUS', 'GBR']) expect(war.theirs.find((f) => f.side === x)!.recruited, x).toBeGreaterThan(0);
    expect(war.ours.find((f) => f.side === 'ESP')!.recruited).toBeGreaterThan(0);
  });

  it('новая война считается с хода, когда её объявили', () => {
    let s = play(newGame(1), { type: 'endTurn' });
    s.relations = {};
    s = play(s, ...draft('fra', 1));
    setRelation(s, 'R', 'SWI', 'war');
    expect(warOf(s, 'R')!.ours).toMatchObject([{ side: 'R', since: 2, recruited: 0 }]);
    s = play(s, ...draft('fra', 3));
    expect(warOf(s, 'R')!.ours[0].recruited).toBe(3);
    setRelation(s, 'R', 'SWI', 'peace');
    expect(s.since).not.toHaveProperty('R|SWI');
  });

  it('фронт: только соседние с врагом земли, а каждая армия — один раз', () => {
    const s = newGame(1);
    s.relations = {};
    setRelation(s, 'R', 'SWI', 'war');
    for (const id of landsOf(s, 'SWI')) s.regions[id].troops = 2;
    for (const id of landsOf(s, 'R')) s.regions[id].troops = 0;
    s.regions.frc.troops = 5; // у Женевы, Берна и Базеля сразу
    s.regions.bre.troops = 50; // далеко от войны
    const { fronts } = warOf(s, 'R')!;
    expect(fronts).toMatchObject([{ name: 'Швейцария', mine: 5, allies: 0 }]);
    expect(fronts[0].contacts.find((c) => c.id === 'swi')).toEqual({ id: 'swi', theirs: 2, mine: 5, allies: 0 });
  });

  it('старая партия: счёт рекрутов начинается с хода, на котором её открыли', () => {
    const old = structuredClone(newGame(1)) as GameState;
    delete old.levied;
    old.turn = 7;
    const s = migrate(old);
    expect([s.counted, warOf(s, 'R')!.ours[0].since, warOf(s, 'R')!.ours[0].recruited]).toEqual([7, 7, 0]);
    expect(migrate(s)).toEqual(s);
  });
});
