import { describe, expect, it } from 'vitest';
import { BALANCE, NEIGHBORS, occupied, PLAYABLE, REGION_IDS, REGIONS } from './data';
import { setRelation } from './diplomacy';
import { draftCap, draftRoom, reduce } from './engine';
import { newGame } from './testing';
import { breakLines, cutOff, draftLine, lineView, refuge, resistance, routeVia } from './supply';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const end: Action = { type: 'endTurn' };

/** Два игрока; вся Европа у Австрии, у Романа — только перечисленные земли. Компьютера нет, случайных боёв тоже. */
function pocket(mine: RegionId[], troops = 20) {
  const s = newGame(3, 'europe', ['R', 'AUT']);
  for (const id of REGION_IDS) s.regions[id] = mine.includes(id) ? { owner: 'R', troops } : { owner: 'AUT', troops: 1 };
  s.supply = {}; // дороги прежней Европы тут ни при чём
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
    expect(resistance(s, 'orl', 'AUT')).toBeCloseTo(20 * (1 - BALANCE.supplyHome), 5);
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

/** Кратчайшая цепочка земель по карте. */
function chain(from: RegionId, to: RegionId, without: RegionId[] = []) {
  const back = new Map<RegionId, RegionId | null>([[from, null]]);
  for (const id of back.keys()) for (const n of NEIGHBORS[id]) if (!back.has(n) && !without.includes(n)) back.set(n, id);
  const path = [to];
  while (back.get(path[0])) path.unshift(back.get(path[0])!);
  return path;
}
/** Полный круг: сходили оба игрока. */
const round = (s: GameState) => play(s, end, end);
const TROOPS = 40;
/** Земля перешла к другому и линии через неё порвались. */
function lose(s: GameState, id: RegionId, to: FactionId = 'AUT') {
  s.regions[id] = { owner: to, troops: to === 'R' ? TROOPS : 1 };
  breakLines(s, id);
}

describe('линии снабжения', () => {
  const road = chain('fra', 'mor');
  /** Узкий коридор от Парижа до Моравии, обозы уже ходят. */
  const corridor = (extra: RegionId[] = []) => round(pocket([...road, ...extra], TROOPS));

  it('перерезали — окружение, даже если землю сразу вернули: дорогу строят заново с обоих концов', () => {
    let s = corridor();
    expect(lineView(s, 'R', 'mor')).toMatchObject({ now: road, plan: null, cut: false });
    const middle = Math.floor(road.length / 2);
    for (const id of road.slice(middle - 1, middle + 2)) lose(s, id);
    for (const id of road.slice(middle - 1, middle + 2)) lose(s, id, 'R');
    expect(cut(s)).toContain('mor');
    // уцелели оба конца, строят от них навстречу
    const first = lineView(s, 'R', 'mor')!;
    expect(first.now).toBeNull();
    expect(first.plan!.path).toEqual(road);
    expect([first.plan!.head, first.plan!.tail]).toEqual([middle - 1, middle + 2]);
    let turns = 0;
    let gap = 3;
    while (cut(s).includes('mor') && turns < 10) {
      s = round(s);
      turns++;
      const plan = lineView(s, 'R', 'mor')!.plan;
      const left = plan ? plan.tail - plan.head : 0;
      expect(left).toBeLessThanOrEqual(gap);
      gap = left;
    }
    expect(turns).toBeGreaterThan(1);
    expect(turns).toBe(first.turns);
    expect(lineView(s, 'R', 'mor')).toMatchObject({ now: road, plan: null, cut: false });
  });

  it('другая дорога есть, но её ещё надо проложить', () => {
    const middle = road[Math.floor(road.length / 2)];
    const detour = chain('fra', 'mor', [middle]);
    let s = corridor(detour);
    const used = lineView(s, 'R', 'mor')!.now!;
    const lost = used.find((id) => id !== 'fra' && id !== 'mor' && !detour.includes(id)) ?? used.find((id) => !road.includes(id))!;
    lose(s, lost);
    expect(routeVia(s, 'R', 'mor', [])).not.toBeNull();
    expect(cut(s)).toContain('mor');
    for (let i = 0; i < 12 && cut(s).includes('mor'); i++) s = round(s);
    const now = lineView(s, 'R', 'mor')!.now!;
    expect(now).not.toContain(lost);
  });

  it('чем длиннее линия, тем слабее армия; занятые земли тяжелее своих', () => {
    const s = corridor();
    const powers = road.map((id) => lineView(s, 'R', id)!.power);
    powers.slice(1).forEach((power, i) => expect(power).toBeLessThan(powers[i]));
    expect(powers[0]).toBe(1);
    const home = road.findIndex((id) => occupied(id, 'R', 'europe'));
    expect(powers[home - 1]).toBeGreaterThan(0.95);
    expect(powers[home - 1] - powers[home]).toBeGreaterThan(powers[home - 2] - powers[home - 1]);
    // своя страна слабит чуть-чуть, даже самая большая
    const europe = newGame(1);
    for (const f of ['RUS', 'OTT', 'AUT', 'PRU'] as FactionId[])
      for (const id of REGION_IDS) if (europe.regions[id].owner === f) expect(lineView(europe, f, id)!.power, id).toBeGreaterThan(0.9);
  });

  it('линия тянется за армией', () => {
    const s = corridor();
    const next = NEIGHBORS.mor.find((id) => s.regions[id].owner === 'AUT' && NEIGHBORS[id].every((n) => n === 'mor' || s.regions[n].owner !== 'R'))!;
    s.regions[next].troops = 0;
    const after = play(s, { type: 'mode', mode: 'march' }, { type: 'tap', region: 'mor' }, { type: 'tap', region: next });
    expect(after.regions[next].owner).toBe('R');
    expect(lineView(after, 'R', next)!.now).toEqual([...road, next]);
  });

  it('дорогу можно проложить самому; пока строят, возят по старой, а потом игра её не меняет', () => {
    const side = NEIGHBORS.orl.find((id) => NEIGHBORS.fra.includes(id))!;
    let s = round(pocket(['fra', 'orl', side], TROOPS));
    expect(lineView(s, 'R', 'orl')!.now).toEqual(['fra', 'orl']);
    const path = routeVia(s, 'R', 'orl', [side])!;
    expect(path).toEqual(['fra', side, 'orl']);
    const { turns } = draftLine(s, 'R', 'orl', path);
    expect(turns).toBeGreaterThan(0);
    s = play(s, { type: 'supply', region: 'orl', path });
    expect(lineView(s, 'R', 'orl')).toMatchObject({ now: ['fra', 'orl'], turns, manual: true });
    for (let i = 0; i < turns + 2; i++) s = round(s);
    expect(lineView(s, 'R', 'orl')).toMatchObject({ now: path, plan: null, manual: true });
    s = play(s, { type: 'supply', region: 'orl', path: null });
    for (let i = 0; i < 3; i++) s = round(s);
    expect(lineView(s, 'R', 'orl')).toMatchObject({ now: ['fra', 'orl'], manual: false });
  });

  it('негодную дорогу игра не примет', () => {
    const s = corridor();
    for (const path of [['fra', 'mor'], ['orl', 'fra'], [...road].reverse(), []] as RegionId[][]) expect(play(s, { type: 'supply', region: 'mor', path }).supply).toEqual(s.supply);
    // чужой армии приказать нельзя
    expect(play(s, { type: 'supply', region: 'hun', path: null }).supply).toEqual(s.supply);
  });

  it('старая партия без линий продолжается: все дороги уже готовы', () => {
    const s = corridor();
    delete s.supply;
    expect(cut(s)).toEqual([]);
    expect(lineView(s, 'R', 'mor')!.now).toEqual(road);
    expect(cut(round(s))).toEqual([]);
  });
});
