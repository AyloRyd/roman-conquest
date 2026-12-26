import { describe, expect, it } from 'vitest';
import { NEIGHBORS, PLAYABLE, REGION_IDS, REGIONS } from './data';
import { setRelation } from './diplomacy';
import { draftCap, draftRoom, reduce } from './engine';
import { newGame } from './testing';
import { cutOff, refuge, resistance } from './supply';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const end: Action = { type: 'endTurn' };

/** Два игрока; вся Европа у Австрии, у Романа — только перечисленные земли. Компьютера нет, случайных боёв тоже. */
function pocket(mine: RegionId[], troops = 20) {
  const s = newGame(3, 'europe', ['R', 'AUT']);
  for (const id of REGION_IDS) s.regions[id] = mine.includes(id) ? { owner: 'R', troops } : { owner: 'AUT', troops: 1 };
  return s;
}
const cut = (s: GameState, f: FactionId = 'R') => [...cutOff(s, f)].sort();

describe('снабжение', () => {
  it('на старте никто не окружён', () => {
    const s = newGame(1);
    for (const f of PLAYABLE.europe) expect(cut(s, f)).toEqual([]);
  });

  it('путь от столицы есть — всё хорошо, нет — окружение', () => {
    expect(cut(pocket(['fra', 'orl']))).toEqual([]);
    expect(cut(pocket(['fra', 'orl', 'mor']))).toEqual(['mor']);
  });

  it('обозы идут по морю и через союзника, но не через того, с кем просто мир', () => {
    const s = pocket(['fra', 'nmd', 'wsx', 'mor']);
    expect(cut(s)).toEqual(['mor']);
    // вся остальная Европа — у Пруссии
    for (const id of REGION_IDS) if (s.regions[id].owner === 'AUT' && id !== 'hun') s.regions[id].owner = 'PRU';
    setRelation(s, 'R', 'PRU', 'ally');
    expect(cut(s)).toEqual([]);
    setRelation(s, 'R', 'PRU', 'peace');
    s.passages = [];
    // без пути, но и без врага рядом армия не голодает; рядом с Моравией враг встал — окружение
    expect(NEIGHBORS.mor).not.toContain('hun');
    expect(cut(s)).toEqual([]);
    s.regions[NEIGHBORS.mor[0]].owner = 'AUT';
    expect(cut(s)).toEqual(['mor']);
  });

  it('гостей кормит союзная держава, даже если своей земли у них не осталось', () => {
    const s = pocket(['orl', 'mor']);
    for (const id of REGION_IDS) if (s.regions[id].owner === 'R') s.regions[id].owner = 'PRU';
    s.regions.ber = { owner: 'PRU', troops: 5 };
    setRelation(s, 'R', 'PRU', 'ally');
    setRelation(s, 'R', 'AUT', 'war');
    setRelation(s, 'PRU', 'AUT', 'war');
    s.guests = { ber: { R: 7 }, mor: { R: 7 } };
    // у Берлина снабжение от столицы, Моравия отрезана и для хозяина
    s.regions[NEIGHBORS.ber[0]].owner = 'PRU';
    expect(cut(s, 'PRU')).toContain('mor');
    expect(cut(s, 'PRU')).not.toContain('ber');
    expect(cut(s)).toEqual(['mor']);
  });

  it('отрезанные от столицы земли снабжает союзная держава, если сама не отрезана', () => {
    // Вена осаждена, Бельгия, Люксембург и Брейсгау — рядом с союзной Францией
    const s = newGame(1, 'seven');
    const west = ['blg', 'lmb', 'lux', 'fbg'] as RegionId[];
    for (const id of REGION_IDS) if (s.regions[id].owner === 'AUT' && ![...west, 'aut', 'hun', 'zad', 'zat'].includes(id)) s.regions[id].owner = 'PRU';
    for (const id of NEIGHBORS.aut) s.regions[id].owner = 'PRU';
    for (const id of ['lie', 'rhl', 'osw', 'bad'] as RegionId[]) s.regions[id].owner = 'PRU';
    for (const id of west) s.regions[id].troops = 5;
    setRelation(s, 'PRU', 'AUT', 'war');
    setRelation(s, 'AUT', 'BOU', 'ally');
    expect(cut(s, 'AUT')).toContain('aut');
    for (const id of ['blg', 'lux', 'fbg'] as RegionId[]) expect(cut(s, 'AUT'), id).not.toContain(id);
    // просто пропускать мало: без союза хлеба не дадут
    setRelation(s, 'AUT', 'BOU', 'peace');
    expect(cut(s, 'AUT')).toEqual(expect.arrayContaining(['blg', 'fbg']));
  });

  it('каждый ход гибнет двадцатая часть, хотя бы один отряд; пробился — потерь нет', () => {
    const s = pocket(['fra', 'orl', 'mor', 'gre']);
    s.regions.gre.troops = 1;
    s.reserve = 0;
    const next = play(s, end);
    expect(next.regions.mor.troops).toBe(19);
    expect(next.regions.gre.troops).toBe(0);
    expect(next.regions.gre.owner).toBe('R');
    expect(next.regions.orl.troops).toBe(20);
    const linked = pocket(['fra', 'orl', 'nmd']);
    linked.reserve = 0;
    expect(play(linked, end).regions.nmd.troops).toBe(20);
  });

  it('набрать можно только рекрутов самой провинции', () => {
    const s = pocket(['fra', 'orl', 'mor']);
    s.reserve = 50;
    s.step = 'all';
    const own = Math.ceil(REGIONS.mor.income);
    expect(own).toBeLessThan(draftCap('mor'));
    expect(draftRoom(s, 'mor')).toBe(own);
    expect(play(s, { type: 'recruit', region: 'mor' }, { type: 'recruit', region: 'mor' }).regions.mor.troops).toBe(20 + own);
    expect(draftRoom(s, 'orl')).toBe(draftCap('orl'));
  });

  it('окружённые слабее в атаке и в обороне', () => {
    const s = pocket(['fra', 'orl', 'mor']);
    expect(resistance(s, 'mor', 'AUT')).toBe(15);
    expect(resistance(s, 'orl', 'AUT')).toBe(20);
    /** Сколько раз из сотни 20 отрядов берут соседа с 18. */
    const wins = (mine: RegionId[], from: RegionId, to: RegionId) =>
      Array.from({ length: 100 }, (_, seed) => {
        const game = pocket(mine);
        game.seed = seed * 101;
        game.regions[to].troops = 18;
        return play(game, { type: 'mode', mode: 'march' }, { type: 'tap', region: from }, { type: 'tap', region: to }).regions[to].owner === 'R';
      }).filter(Boolean).length;
    const to = NEIGHBORS.mor.find((id) => id !== 'aut')!;
    const free = wins(REGION_IDS.filter((id) => id !== to), 'mor', to);
    expect(wins(['fra', 'orl', 'mor'], 'mor', to)).toBeLessThan(free - 20);
  });

  it('столицу взяли или осадили одну — страну снабжает самая богатая часть', () => {
    const lost = pocket(['orl', 'loi', 'mor']);
    expect(cut(lost)).toEqual(['mor']);
    expect(refuge(lost, 'R')).toMatch(/orl|loi/);
    const south = ['prv', 'lan', 'dau'] as RegionId[];
    expect(cut(pocket(['fra', ...south, 'mor']))).toEqual(['fra', 'mor']);
    // последняя земля сама себя кормит
    expect(cut(pocket(['fra']))).toEqual([]);
  });

  it('в Египетском походе и в старых партиях окружения нет', () => {
    const egypt = newGame(1, 'egypt');
    egypt.regions.pal = { owner: 'R', troops: 10 };
    expect(cut(egypt)).toEqual([]);
    expect(cut({ ...pocket(['fra', 'orl', 'mor']), classic: true })).toEqual([]);
  });
});
