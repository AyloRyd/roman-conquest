import { describe, expect, it } from 'vitest';
import { CAPITALS, PLAYABLE, REGION_IDS, STATES } from './data';
import { EARLY, GRACE } from './course';
import { allied, atWar, ownerOf, relation, sideOf, troopsOf } from './diplomacy';
import { apply, free, migrate, month, newGame, ownedBy, reduce, turnsLeft, year } from './engine';
import { aimMet, deviation, holder, onCourse, stepOf, tasksOf, warsAhead } from './history';
import { at, LAST_TURN, NAPOLEON, THIRD } from './napoleon';
import type { Action, FactionId, GameState, RegionId, Side } from './types';

const end: Action = { type: 'endTurn' };
const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
/** Наблюдатель: державы нет в истории 1803 года, поэтому за всех её участников играет компьютер. */
const watch = (seed: number) => {
  const s = newGame(seed, 'europe', ['POL']);
  s.regions.hej = { owner: 'POL', troops: 0 };
  return s;
};
const until = (s: GameState, turn: number, each = (x: GameState) => x) => {
  s = structuredClone(s);
  while (!s.over && s.turn < turn) apply(each(s), end);
  return s;
};
/** Человек, который делает всё, что подсказывает «Штаб». Сами битвы здесь не важны. */
const follow = (f: FactionId) => (s: GameState) => {
  for (const o of s.offers.filter((o) => o.to === f)) apply(s, { type: 'answer', offer: o.id, accept: true });
  for (const [, side] of warsAhead(s, f, 0)) apply(s, { type: 'declare', side });
  for (const { id, step, to } of tasksOf(s, f, 0)) if (step.turn <= s.turn) {
    delete s.guests[id];
    s.regions[id] = { owner: ownerOf(to), troops: 2 };
  }
  for (const id of ownedBy(s, f)) {
    const step = stepOf(s, id, s.turn);
    if (step?.leave === 'march' && holder(s, id, step) !== f) s.regions[id] = { owner: ownerOf(holder(s, id, step)), troops: 1 };
  }
  s.reserve = 0;
  return s;
};

describe('Наполеоновские войны: расписание', () => {
  it('ходы — месяцы с марта 1803-го по ноябрь 1815-го', () => {
    const s = newGame(1);
    expect([month(s), year(s), turnsLeft(s)]).toEqual(['🌸 Март', 1803, LAST_TURN]);
    expect([month({ ...s, turn: LAST_TURN }), year({ ...s, turn: LAST_TURN })]).toEqual(['🍂 Ноябрь', 1815]);
  });

  it('земли и стороны в расписании настоящие, сроки идут по порядку', () => {
    const sides = new Set<Side>([...PLAYABLE.europe, 'BOU', 'NEU', ...Object.keys(STATES)]);
    for (const [id, steps] of Object.entries(NAPOLEON.course)) {
      expect(REGION_IDS, id).toContain(id);
      for (const [i, x] of steps.entries()) {
        expect(sides.has(x.who), `${id} ${x.who}`).toBe(true);
        expect(x.turn >= 1 && x.turn <= LAST_TURN, id).toBe(true);
        if (i) expect(x.turn, id).toBeGreaterThan(steps[i - 1].turn);
      }
    }
    for (const [a, b, from, to] of [...NAPOLEON.wars, ...NAPOLEON.allies, ...NAPOLEON.passages]) expect([sides.has(a), sides.has(b), from < to], `${a} ${b}`).toEqual([true, true, true]);
    for (const p of NAPOLEON.posts) expect([REGION_IDS.includes(p.id), p.from <= p.to], p.id).toEqual([true, true]);
    for (const f of PLAYABLE.europe) expect(NAPOLEON.aims[f], f).toBeTruthy();
  });

  it('в один месяц никто не воюет со своим союзником', () => {
    const now = (list: [Side, Side, number, number][], t: number) => list.filter(([, , from, to]) => t >= from && t < to).map(([a, b]) => [a, b].sort().join());
    for (let t = 1; t <= LAST_TURN; t++) {
      const friends = now(NAPOLEON.allies, t);
      expect(now(NAPOLEON.wars, t).filter((x) => friends.includes(x)), `ход ${t}`).toEqual([]);
    }
  });
});

describe('Наполеоновские войны: компьютер ведёт их как в истории', () => {
  it('Вена, Берлин, Москва, Париж, Эльба и Ватерлоо случаются в свой месяц', () => {
    const who = (s: GameState, ...ids: RegionId[]) => ids.map((id) => sideOf(s, id));
    let s = until(watch(2), at(1805, 12));
    expect(who(s, 'han', 'aut', 'bav')).toEqual(['R', 'R', 'BAV']);
    s = until(s, at(1806, 5));
    expect(who(s, 'aut', 'ven', 'tir', 'nap', 'han')).toEqual(['AUT', 'R', 'BAV', 'R', 'PRU']);
    s = until(s, at(1806, 11));
    expect(who(s, 'pru')).toEqual(['R']);
    s = until(s, at(1807, 9));
    expect(who(s, 'pru', 'ppl', 'bia')).toEqual(['PRU', 'R', 'RUS']);
    expect(s.unions).toContain('warsaw');
    expect(allied(s, 'R', 'RUS')).toBe(true);
    s = until(s, at(1809, 1));
    expect(who(s, 'hel', 'spa', 'por')).toEqual(['RUS', 'R', 'POR']);
    expect(s.unions).toContain('rhine');
    s = until(s, at(1812, 10));
    expect(who(s, 'rus', 'smo', 'spb')).toEqual(['R', 'R', 'RUS']);
    expect(s.flags).toContain('moscow');
    s = until(s, at(1813, 11));
    expect(who(s, 'ppl', 'lpz', 'spa')).toEqual(['RUS', 'RUS', 'ESP']);
    s = until(s, at(1814, 7));
    expect(who(s, 'fra', 'blg', 'nap', 'pie')).toEqual(['BOU', 'NED', 'R', 'SAR']);
    s = until(s, at(1815, 5));
    expect(who(s, 'fra', 'bre')).toEqual(['R', 'R']);
    expect(atWar(s, 'R', 'GBR')).toBe(true);
    s = until(s, LAST_TURN + 1);
    expect(s).toMatchObject({ over: true, turn: LAST_TURN, dialog: 'treaty' });
    expect(s.astray).toBeUndefined();
    expect(who(s, 'fra', 'nap', 'rhl', 'ven', 'nor', 'hel', 'ppl', 'sax')).toEqual(['BOU', 'NAP', 'PRU', 'AUT', 'SWE', 'RUS', 'RUS', 'SAX']);
    expect(ownedBy(s, 'R')).toEqual([]);
  });

  // у португальца в 1807 году не остаётся ни одной земли, но партия идёт дальше
  it.each(['PRU', 'AUT', 'POR', 'OTT'] as FactionId[])('человек (%s) держится истории: она не сбивается, и цель к миру выполнена', (f) => {
    // битвы компьютера друг с другом решает и удача: берём первую партию, где она не вмешалась
    const s = [1, 2, 3, 4].map((seed) => until(newGame(seed, 'europe', [f]), LAST_TURN + 1, follow(f))).find((x) => !x.astray)!;
    expect(s).toMatchObject({ over: true, dialog: 'victory', winners: [f] });
    expect(aimMet(s, f)).toBe(true);
  });
});

describe('Наполеоновские войны: история сворачивает', () => {
  it('Роман напал первым — сразу Третья коалиция, как в игре без расписания', () => {
    const s = play(newGame(1), { type: 'declare', side: 'AUT' });
    expect(s.astray).toMatch(/войну, которой не было/);
    expect(s.relations).toEqual(free(1, ['R']).relations);
    expect(turnsLeft(s)).toBeNull();
    expect(relation(s, 'R', 'NED')).toBe('peace');
  });

  it('других живых игроков коалиция в войну не втягивает', () => {
    const s = play(newGame(1, 'europe', ['R', 'RUS']), { type: 'declare', side: 'AUT' });
    expect([atWar(s, 'R', 'AUT'), atWar(s, 'R', 'GBR'), relation(s, 'R', 'RUS')]).toEqual([true, true, 'peace']);
  });

  it('после 1805 года коалицию заново не собирают', () => {
    const s = structuredClone(newGame(1, 'europe', ['PRU']));
    s.turn = THIRD + 30;
    const next = play(s, { type: 'declare', side: 'SWE' });
    expect(next.astray).toBeTruthy();
    expect(atWar(next, 'AUT', 'R')).toBe(false);
  });

  it('потеряна или удержана ключевая земля: людям полгода отсрочки', () => {
    const s = structuredClone(newGame(1, 'europe', ['AUT']));
    s.turn = at(1806, 1);
    s.relations = {};
    for (const id of ['mor', 'aut', 'oen'] as const) expect(sideOf(s, id)).toBe('AUT');
    const wars = NAPOLEON.wars.filter(([, , from, to]) => s.turn >= from && s.turn < to);
    for (const [a, b] of wars) s.relations[[a, b].sort().join('|')] = 'war';
    s.turn += GRACE;
    expect(deviation(s)).toMatch(/Венеция|Неаполь/);
  });

  it('«Штаб» напоминает и о земле, за которую война ещё не объявлена', () => {
    const s = structuredClone(newGame(1));
    s.turn = at(1803, 6);
    const lands = (undeclared: boolean) => tasksOf(s, 'R', 0, undeclared).map((t) => t.id);
    expect([lands(true), lands(false)]).toEqual([['han'], []]);
  });

  it('начать войну можно на три месяца раньше срока', () => {
    const s = structuredClone(newGame(1, 'europe', ['GBR']));
    expect(EARLY).toBe(3);
    expect(play(s, { type: 'declare', side: 'R' }).astray).toBeUndefined();
  });

  it('в мирные годы армия человека не растёт без предела, а свернул — растёт', () => {
    const s = until(newGame(1), at(1804, 12));
    expect(onCourse(s) || !!s.astray).toBe(true);
    const calm = structuredClone(newGame(1));
    calm.regions.fra.troops = 500;
    expect(play(calm, end).reserve).toBe(0);
    expect(troopsOf(calm, 'R')).toBeGreaterThan(500);
    expect(play({ ...calm, astray: 'проверка' }, end).reserve).toBeGreaterThan(0);
  });

  it('старые партии 1803 года расписания не получают', () => {
    const old = structuredClone(newGame(1));
    old.rev = 2;
    expect(migrate(old).astray).toBeTruthy();
    expect(migrate(structuredClone(newGame(1))).astray).toBeUndefined();
  });

  it('столица Бурбонов — тот же Париж', () => expect(CAPITALS.BOU).toBe('fra'));
});
