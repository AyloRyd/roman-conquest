import { describe, expect, it } from 'vitest';
import { landsOf, relation, setRelation, troopsOf } from './diplomacy';
import { reduce } from './engine';
import { newGame } from './testing';
import type { Action, GameState, RegionId, Side } from './types';
import { camps, warsOf } from './war';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);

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

describe('войны игрока', () => {
  const war = (s: GameState, side: Side) => warsOf(s, 'R').find((w) => w.side === side);
  /** Роман занял всю Швейцарию. */
  const conquest = () => {
    const s = newGame(1);
    s.relations = {};
    setRelation(s, 'R', 'SWI', 'war');
    const swiss = landsOf(s, 'SWI');
    for (const id of swiss) s.regions[id] = { owner: 'R', troops: 1 };
    return { s, swiss };
  };

  it('все враги, силы обеих сторон, в мире списка нет', () => {
    const s = newGame(1);
    expect(warsOf(s, 'R').map((w) => w.side).sort()).toEqual(['AUT', 'GBR', 'NAP', 'RUS', 'SWE']);
    expect(war(s, 'AUT')).toMatchObject({ since: 1, mine: troopsOf(s, 'R'), theirs: troopsOf(s, 'AUT'), won: 0, lost: 0, fallen: false });
    expect(camps(s, 'R').ours).toBeGreaterThan(troopsOf(s, 'R'));
    s.relations = {};
    expect(warsOf(s, 'R')).toEqual([]);
  });

  it('доля занятых и потерянных земель считается от того, что было к началу войны', () => {
    const s = newGame(1);
    s.relations = {};
    s.turn = 5;
    const [swiss, french] = [landsOf(s, 'SWI'), landsOf(s, 'R')];
    setRelation(s, 'R', 'SWI', 'war');
    s.regions[swiss[0]].owner = 'R';
    expect(war(s, 'SWI')).toMatchObject({ since: 5, won: 1 / swiss.length, lost: 0 });
    setRelation(s, 'R', 'AUT', 'war');
    s.regions[french[0]].owner = 'AUT';
    expect(war(s, 'AUT')).toMatchObject({ won: 0, lost: 1 / (french.length + 1) });
  });

  it('с занятой целиком страной можно помириться и оставить её земли', () => {
    const { s, swiss } = conquest();
    expect(war(s, 'SWI')).toMatchObject({ won: 1, theirs: 0, fallen: true });
    const after = reduce(s, { type: 'peace', side: 'SWI' });
    expect(relation(after, 'R', 'SWI')).toBe('peace');
    expect(warsOf(after, 'R')).toEqual([]);
    expect(swiss.every((id) => after.regions[id].owner === 'R')).toBe(true);
  });

  it('или вернуть ей часть: страна снова появляется на карте', () => {
    const { s, swiss } = conquest();
    const after = reduce(s, { type: 'peace', side: 'SWI', give: [swiss[0]] });
    expect(landsOf(after, 'SWI')).toEqual([swiss[0]]);
    expect(relation(after, 'R', 'SWI')).toBe('peace');
  });

  it('выбывший игрок мир не задерживает: его ответа не ждут', () => {
    const s = newGame(1);
    s.players = ['R', 'PRU'];
    s.out = ['PRU'];
    s.relations = {};
    setRelation(s, 'R', 'PRU', 'war');
    for (const id of landsOf(s, 'PRU')) s.regions[id] = { owner: 'R', troops: 1 };
    const after = reduce(s, { type: 'peace', side: 'PRU' });
    expect(after.offers).toEqual([]);
    expect(relation(after, 'R', 'PRU')).toBe('peace');
  });
});
