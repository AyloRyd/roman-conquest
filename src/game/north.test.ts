import { describe, expect, it } from 'vitest';
import { CAPITALS, PLAYABLE, REGION_IDS, STATE_IN } from './data';
import { allied, atWar, lawful, ownerOf, sideOf } from './diplomacy';
import { apply, month, newGame, ownedBy, reduce, turnsLeft, year } from './engine';
import { aimMet, deviation, holder, onCourse, stepOf, tasksOf, warsAhead } from './history';
import { at, LAST_TURN, NORTH } from './north';
import type { Action, FactionId, GameState, RegionId, Side } from './types';

const H = NORTH.history;
const end: Action = { type: 'endTurn' };
const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const game = (f: FactionId, seed = 1) => newGame(seed, 'north', [f]);
/** Наблюдатель: державы нет в истории 1700 года, поэтому за всех её участников играет компьютер. */
const watch = (seed: number) => {
  const s = game('PRU', seed);
  s.regions.dag = { owner: 'PRU', troops: 0 };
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

describe('карта 1700 года', () => {
  it('каждая земля лежит ровно в одном государстве, столицы на месте', () => {
    expect(Object.values(NORTH.states).flatMap(({ parts }) => parts).sort()).toEqual([...REGION_IDS].sort());
    const s = watch(1);
    for (const f of PLAYABLE.north) expect(sideOf(s, CAPITALS[f]!), f).toBe(f);
  });

  it('границы того времени: Швеция вокруг Балтики, Испания с Миланом и Брюсселем, Азов у Петра, Морея у Венеции', () => {
    const s = watch(1);
    const holds = (f: Side, ...ids: RegionId[]) => { for (const id of ids) expect(sideOf(s, id), id).toBe(f); };
    holds('SWE', 'ost', 'est', 'drp', 'spb', 'ing', 'vyb', 'hel', 'pom', 'spo', 'brm', 'skn');
    holds('SXN', 'sax', 'lpz', 'luz');
    holds('POL', 'ppl', 'apo', 'lit', 'wpr', 'poz');
    holds('MOS', 'rus', 'azv', 'lev', 'ukr', 'ekt');
    holds('DNK', 'den', 'hol', 'nor', 'old');
    holds('GTP', 'sch');
    holds('ESP', 'spa', 'ita', 'nap', 'sic', 'sar', 'blg', 'lux', 'mnr');
    holds('BOU', 'art', 'als', 'frc', 'rou');
    holds('AUT', 'hun', 'tra', 'sil', 'fbg');
    holds('BRA', 'pru', 'epr', 'klv');
    holds('ENG', 'gbr', 'sco', 'irl');
    holds('OTT', 'ban', 'ser', 'bes', 'krt');
    expect([sideOf(s, 'pel'), sideOf(s, 'svy'), sideOf(s, 'han'), sideOf(s, 'kur')]).toEqual(['VEN', 'SVY', 'HAN', 'KUR']);
  });

  it('ход — месяц: с февраля 1700-го по сентябрь 1721-го', () => {
    const s = watch(1);
    expect([year(s), turnsLeft(s), month(s)]).toEqual([1700, LAST_TURN, expect.stringContaining('Февраль')]);
    const last = { ...s, turn: LAST_TURN };
    expect([year(last), month(last)]).toEqual([1721, expect.stringContaining('Сентябрь')]);
  });
});

describe('Северная война: расписание', () => {
  it('земли и стороны настоящие, сроки идут по порядку, у каждой державы есть цель', () => {
    const sides = new Set<Side>([...NORTH.powers, 'NEU', ...Object.keys(NORTH.states), ...Object.keys(NORTH.later ?? {})]);
    for (const [id, steps] of Object.entries(H.course)) {
      expect(REGION_IDS, id).toContain(id);
      for (const [i, x] of steps.entries()) {
        for (const side of [x.who, ...(x.by ? [x.by] : [])]) expect(sides.has(side), `${id} ${side}`).toBe(true);
        expect(x.turn >= 1 && x.turn <= LAST_TURN, id).toBe(true);
        if (i) expect(x.turn, id).toBeGreaterThan(steps[i - 1].turn);
        if (x.story) expect(NORTH.stories, x.story).toHaveProperty(x.story);
      }
    }
    for (const [a, b, from, to] of [...H.wars, ...H.allies, ...H.passages]) expect([sides.has(a), sides.has(b), from < to], `${a} ${b}`).toEqual([true, true, true]);
    for (const p of H.posts) expect([REGION_IDS.includes(p.id), p.from <= p.to], p.id).toEqual([true, true]);
    for (const f of PLAYABLE.north) expect([H.aims[f], NORTH.fate[f]], f).toEqual([expect.anything(), expect.any(String)]);
  });

  it('никто не воюет со своим союзником', () => {
    const now = (list: [Side, Side, number, number][], t: number) => list.filter(([, , from, to]) => t >= from && t < to).map(([a, b]) => [a, b].sort().join());
    for (let t = 1; t <= LAST_TURN; t++) {
      const friends = now(H.allies, t);
      expect(now(H.wars, t).filter((x) => friends.includes(x)), `ход ${t}`).toEqual([]);
    }
  });
});

describe('Северная война: компьютер ведёт её как в истории', () => {
  it('Варшава, Петербург, Бленхейм, Полтава, Утрехт, Белград и Ништадт случаются в свой срок', () => {
    const who = (s: GameState, ...ids: RegionId[]) => ids.map((id) => sideOf(s, id));
    let s = until(watch(1), at(1701, 6));
    expect([atWar(s, 'SXN', 'SWE'), atWar(s, 'MOS', 'SWE'), atWar(s, 'DNK', 'SWE'), allied(s, 'BOU', 'ESP')]).toEqual([true, true, false, true]);
    s = until(s, at(1703, 8));
    expect(who(s, 'ppl', 'apo', 'spb', 'ing', 'rhl')).toEqual(['SWE', 'SWE', 'MOS', 'MOS', 'NLD']);
    s = until(s, at(1705, 1));
    expect(who(s, 'aug', 'bav', 'drp', 'uzh', 'svk')).toEqual(['SWA', 'AUT', 'MOS', 'KRC', 'KRC']);
    s = until(s, at(1706, 1));
    expect(who(s, 'ppl', 'cat', 'val', 'kur')).toEqual(['POL', 'AUT', 'AUT', 'MOS']);
    expect(allied(s, 'SWE', 'POL')).toBe(true);
    s = until(s, at(1706, 11));
    expect(who(s, 'sax', 'blg', 'ita')).toEqual(['SWE', 'ENG', 'AUT']);
    s = until(s, at(1709, 6));
    expect(who(s, 'sax', 'lev', 'nap', 'art', 'sar', 'mnr')).toEqual(['SXN', 'SWE', 'AUT', 'NLD', 'AUT', 'ENG']);
    s = until(s, at(1710, 12));
    expect(who(s, 'lev', 'ost', 'est', 'vyb', 'kur')).toEqual(['MOS', 'MOS', 'MOS', 'MOS', 'KUR']);
    expect(atWar(s, 'OTT', 'MOS')).toBe(true);
    s = until(s, at(1713, 6));
    expect(who(s, 'azv', 'ekt', 'art', 'blg', 'sch', 'brm')).toEqual(['OTT', 'KRI', 'BOU', 'NLD', 'DNK', 'DNK']);
    expect([atWar(s, 'ENG', 'BOU'), atWar(s, 'AUT', 'BOU')]).toEqual([false, true]);
    s = until(s, at(1715, 1));
    expect(who(s, 'bav', 'cat', 'hel', 'fin', 'pom', 'sic')).toEqual(['BAV', 'ESP', 'MOS', 'MOS', 'BRA', 'SVY']);
    s = until(s, at(1716, 2));
    expect(who(s, 'brm', 'blg', 'pel', 'spo')).toEqual(['HAN', 'AUT', 'OTT', 'DNK']);
    s = until(s, at(1719, 1));
    expect(who(s, 'ban', 'ser', 'olt', 'sic', 'sar', 'nor')).toEqual(['AUT', 'AUT', 'AUT', 'ESP', 'ESP', 'DNK']);
    s = until(s, LAST_TURN + 1);
    expect(s).toMatchObject({ over: true, turn: LAST_TURN, dialog: 'treaty' });
    expect(s.astray).toBeUndefined();
    expect(who(s, 'ost', 'est', 'spb', 'vyb', 'hel', 'spo', 'pom', 'sch', 'sic', 'sar', 'blg', 'nav')).toEqual(['MOS', 'MOS', 'MOS', 'MOS', 'SWE', 'SWE', 'BRA', 'DNK', 'AUT', 'SVY', 'AUT', 'ESP']);
  });

  // Августу Рига так и не досталась: его цель в истории не сбылась. Швеция — в отдельном тесте
  it.each(PLAYABLE.north.filter((f) => f !== 'SWE'))('человек (%s) держится истории: она не сбивается, и цель к миру выполнена, если её добились', (f) => {
    const won = f !== 'SXN';
    // битвы компьютера друг с другом решает и удача: берём первую партию, где она не вмешалась
    let s: GameState | undefined;
    const why: string[] = [];
    for (let seed = 1; seed <= 4 && !s; seed++) {
      const x = until(game(f, seed), LAST_TURN + 1, follow(f));
      if (x.astray) why.push(x.astray);
      else s = x;
    }
    expect(s, why.join('; ')).toMatchObject({ over: true, dialog: won ? 'victory' : 'treaty' });
    expect(aimMet(s!, f)).toBe(won);
  }, 60_000);
});

describe('Северная война: история сворачивает', () => {
  it('лишняя война или разрыв — и компьютер воюет сам', () => {
    const war = play(game('SWE'), { type: 'declare', side: 'ENG' });
    expect(war.astray).toMatch(/войну, которой не было/);
    expect(onCourse(war)).toBe(false);
  });

  it('чужая ключевая земля в чужих руках сбивает расписание', () => {
    const s = structuredClone(game('BOU'));
    s.regions.nbr.owner = 'BOU';
    expect(deviation(s)).toBeTruthy();
    expect(play(s, end).astray).toBeTruthy();
  });

  it('дела в стороне от войны истории не мешают', () => {
    const s = play(game('OTT'), { type: 'declare', side: 'GEO' });
    expect(atWar(s, 'OTT', 'GEO')).toBe(true);
    expect(onCourse(play(s, end))).toBe(true);
  });

  it('Швед под началом человека сберёг армию и не отдал Ригу или Ревель: дальше всё не по учебнику', () => {
    const keep = follow('SWE');
    const s = until(game('SWE'), at(1711, 6), (x) => {
      keep(x);
      // такие гарнизоны приступом не взять
      for (const id of ['ost', 'est'] as RegionId[]) if (x.regions[id].owner === 'SWE') x.regions[id].troops = 60;
      return x;
    });
    expect(s.astray).toMatch(/Лифляндия|Эстляндия/);
    expect(s.regions.swe.owner).toBe('SWE');
  });

  it('Саксонию и Польшу по договору возвращает и человек', () => {
    const s = until(game('SWE'), at(1707, 11), follow('SWE'));
    expect([s.astray, sideOf(s, 'sax'), sideOf(s, 'ppl')]).toEqual([undefined, 'SXN', 'POL']);
  });

  it('Пётр под началом человека не вышел к Неве: история пошла иначе', () => {
    const s = until(game('MOS'), at(1704, 1));
    expect(s.astray).toBeTruthy();
  });

  it('после поворота партия идёт дальше без сбоев', () => {
    let s = play(game('POL', 2), { type: 'declare', side: 'BRA' });
    expect(s.astray).toBeTruthy();
    s = until(s, 60);
    for (const id of REGION_IDS) expect(s.regions[id].troops, id).toBeGreaterThanOrEqual(0);
  });
});

it('у каждой земли 1700 года есть законный хозяин', () => {
  const s = game('SWE');
  for (const id of REGION_IDS) expect(sideOf(s, id), `${id} ${STATE_IN.north[id]}`).toBe(lawful(s, id));
});
