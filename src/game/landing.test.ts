import { describe, expect, it } from 'vitest';
import { REGION_IDS } from './data';
import { setRelation, troopsOf } from './diplomacy';
import { assault, me, ownedBy, reduce } from './engine';
import { newGame } from './testing';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const tap = (region: RegionId): Action => ({ type: 'tap', region });
const march: Action = { type: 'mode', mode: 'march' };
const end: Action = { type: 'endTurn' };

/** Два игрока, Роман и Британия; остальная Европа — у Романа, чтобы никто не мешал. */
function duel(nmd = 40, wsx = 5) {
  const s = newGame(5, 'europe', ['R', 'GBR']);
  const isles = ownedBy(s, 'GBR');
  for (const id of REGION_IDS) s.regions[id] = isles.includes(id) ? { owner: 'GBR', troops: 5 } : { owner: 'R', troops: 5 };
  s.regions.nmd.troops = nmd;
  s.regions.wsx.troops = wsx;
  return s;
}
const launch = (s = duel()) => play(s, march, tap('nmd'), tap('wsx'));

describe('десант', () => {
  it('в первый ход только выходит в море, и его видят оба', () => {
    const start = duel();
    const s = launch(start);
    expect(s.regions.wsx).toEqual({ owner: 'GBR', troops: 5 });
    expect(s.regions.nmd.troops).toBe(0);
    expect(s.landings).toEqual([{ id: 1, owner: 'R', from: 'nmd', to: 'wsx', troops: 40, turn: 1, sea: ['nmd', 'wsx'] }]);
    expect(troopsOf(s, 'R')).toBe(troopsOf(start, 'R'));
    expect(s.notice?.news?.at(-1)?.to).toEqual(['R', 'GBR']);
    // раньше срока не высадить
    expect(play(s, { type: 'land', landing: 1 }).landings).toHaveLength(1);
  });

  it('на следующем ходу высаживается по приказу или сам в конце хода', () => {
    const next = play(launch(), end, end);
    expect([me(next), next.turn]).toEqual(['R', 2]);
    const now = play(next, { type: 'land', landing: 1 });
    expect(now.regions.wsx.owner).toBe('R');
    expect(now.arrived).toContain('wsx');
    expect(now.landings).toEqual([]);
    expect(play(next, end).regions.wsx.owner).toBe('R');
  });

  it('можно вернуть: в тот же ход без последствий, на следующий — с отдыхом', () => {
    const back = play(launch(), { type: 'recall', landing: 1 });
    expect(back.regions.nmd.troops).toBe(40);
    expect(back.tired).toEqual({});
    const later = play(launch(), end, end, { type: 'recall', landing: 1 });
    expect(later.regions.nmd.troops).toBe(40);
    expect(later.tired.nmd).toBe(40);
    expect(later.regions.wsx.owner).toBe('GBR');
  });

  it('две волны одним путём за ход плывут вместе', () => {
    let s = play(duel(), march, { type: 'amount', amount: 10 }, tap('nmd'), { type: 'amount', amount: 10 }, tap('wsx'));
    expect(s.landings!.map((l) => l.troops)).toEqual([10]);
    s = play(s, tap('nmd'), tap('wsx'));
    expect(s.landings!.map((l) => l.troops)).toEqual([40]);
    expect(s.regions.nmd.troops).toBe(0);
  });

  it('чужим десантом не командуют', () => {
    const s = play(launch(), end);
    expect(me(s)).toBe('GBR');
    expect(play(s, { type: 'recall', landing: 1 }, { type: 'land', landing: 1 }).landings).toHaveLength(1);
  });

  it('противник успевает укрепиться: отбитый десант отходит в свой порт', () => {
    let s = play(launch(), end);
    s.regions.wsx.troops = 90;
    s = play(s, end, { type: 'land', landing: 1 });
    expect(s.regions.wsx.owner).toBe('GBR');
    expect(s.regions.nmd.troops).toBeGreaterThan(1);
    expect(s.landings).toEqual([]);
  });

  it('порт потерян — десант возвращается в другую свою землю, а не к врагу', () => {
    let s = play(launch(), end, end);
    s.regions.nmd = { owner: 'GBR', troops: 7 };
    const before = s.regions.fra.troops;
    s = play(s, { type: 'recall', landing: 1 });
    expect(s.regions.nmd.troops).toBe(7);
    expect(s.regions.fra.troops).toBe(before + 40);
  });

  it('мир возвращает десант домой, а на свой берег он просто сходит', () => {
    const s = play(launch(), end, end);
    const peace = structuredClone(s);
    setRelation(peace, 'R', 'GBR', 'peace');
    const home = play(peace, { type: 'deselect' });
    expect(home.landings).toEqual([]);
    expect(home.regions.nmd.troops).toBe(40);
    const own = structuredClone(s);
    own.regions.wsx = { owner: 'R', troops: 3 };
    expect(play(own, end).regions.wsx).toEqual({ owner: 'R', troops: 43 });
  });

  it('общая атака: по суше бьют сразу, морем выходят, готовый десант бьёт вместе', () => {
    let s = duel(40, 60);
    s.regions.mid = { owner: 'R', troops: 5 };
    s = play(s, march, tap('nmd'), tap('wsx'), end, end, march, tap('wsx'));
    const plan = assault(s)!;
    expect(plan.fleet).toHaveLength(1);
    expect(plan.near).toEqual(expect.arrayContaining(['mid', 'pic', 'bre']));
    s = play(s, { type: 'aside', region: 'mid' }, { type: 'assault' });
    // пикардийцы и бретонцы только в пути
    expect(s.landings!.map((l) => [l.from, l.turn])).toEqual(expect.arrayContaining([['pic', 2], ['bre', 2]]));
    expect(s.landings!.every((l) => l.turn === 2)).toBe(true);
    // Мидленд в удар не пошёл, но за прошлый ход потерял отряд: он в окружении
    expect(s.regions.mid.troops).toBe(4);
  });

  it('переброска к себе через море идёт сразу', () => {
    const s = duel();
    s.regions.wsx = { owner: 'R', troops: 3 };
    expect(play(s, march, tap('nmd'), tap('wsx')).regions.wsx.troops).toBe(43);
  });

  it('компьютер тоже предупреждает о высадке за ход и не топит армии', () => {
    let seen = 0;
    // десант — редкость, меньше одного на партию: партий нужно побольше
    for (let seed = 1; seed <= 20; seed++) {
      let s = newGame(seed, 'europe', ['POR'] as FactionId[]);
      for (let i = 0; i < 24 && !s.over; i++) {
        const was = s.landings ?? [];
        s = play(s, end);
        seen += (s.landings ??= []).length;
        for (const l of s.landings!) expect([l.turn, l.troops > 0, ownedBy(s, l.owner).length > 0]).toEqual([s.turn - 1, true, true]);
        for (const l of was) expect(s.landings!.some((x) => x.id === l.id && x.turn === l.turn)).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('десант компьютера после высадки стоит до следующего хода: Рейнскую область в тот же ход не взять', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = newGame(seed);
      for (const id of ownedBy(s, 'R')) s.regions[id].troops = 1;
      s.landings = [{ id: 1, owner: 'GBR', from: 'gbr', to: 'blg', troops: 60, turn: s.turn - 1, sea: ['gbr', 'blg'] }];
      const after = reduce(s, { type: 'endTurn' });
      expect(after.regions.blg.owner).toBe('GBR');
      const taken = (['rhl', 'pic', 'lux', 'shm'] as RegionId[]).filter((id) => after.regions[id].owner === 'GBR');
      expect(taken, `партия ${seed}`).toEqual([]);
    }
  });
});
