import { describe, expect, it } from 'vitest';
import { CAPITALS, PLAYABLE, REGION_IDS, STATE_IN } from './data';
import { atWar, lawful, ownerOf, sideOf } from './diplomacy';
import { apply, month, newGame, ownedBy, reduce, turnsLeft, year } from './engine';
import { aimMet, deviation, holder, onCourse, stepOf, tasksOf, warsAhead } from './history';
import { at, LAST_TURN, THIRTY } from './thirty';
import type { Action, FactionId, GameState, RegionId, Side } from './types';

const H = THIRTY.history;
const end: Action = { type: 'endTurn' };
const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const game = (f: FactionId, seed = 1) => newGame(seed, 'thirty', [f]);
/** Наблюдатель: державы нет в истории 1618 года, поэтому за всех её участников играет компьютер. */
const watch = (seed: number) => {
  const s = game('PRU', seed);
  s.regions.hej = { owner: 'PRU', troops: 0 };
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

describe('карта 1618 года', () => {
  it('каждая земля лежит ровно в одном государстве, столицы на месте', () => {
    expect(Object.values(THIRTY.states).flatMap(({ parts }) => parts).sort()).toEqual([...REGION_IDS].sort());
    const s = watch(1);
    for (const f of PLAYABLE.thirty) expect(sideOf(s, CAPITALS[f]!), f).toBe(f);
  });

  it('границы того времени: чешские сословия, Испания с Португалией и Фландрией, Прибалтика и Сконе', () => {
    const s = watch(1);
    const holds = (f: Side, ...ids: RegionId[]) => { for (const id of ids) expect(sideOf(s, id), id).toBe(f); };
    holds('CZE', 'prg', 'boh', 'mor', 'sil', 'luz');
    holds('PLZ', 'pfz', 'obp');
    holds('AUT', 'aut', 'als', 'fbg');
    holds('ESP', 'spa', 'por', 'blg', 'art', 'nbr', 'frc', 'ita', 'nap', 'rou');
    holds('NLD', 'ned', 'fri');
    holds('SWE', 'est', 'hel', 'vyb', 'ing');
    holds('POL', 'ost', 'drp', 'smo', 'ukr', 'lev', 'wpr');
    holds('DNK', 'skn', 'gtl', 'jmt', 'nor', 'hol');
    holds('BRA', 'pru', 'epr', 'klv');
    holds('OTT', 'hun', 'azv', 'mes');
    expect(PLAYABLE.thirty).not.toContain('POR');
  });

  it('ход — три месяца: с мая 1618-го по май 1660-го', () => {
    const s = watch(1);
    expect([year(s), turnsLeft(s), month(s)]).toEqual([1618, LAST_TURN, expect.stringContaining('Май')]);
    const last = { ...s, turn: LAST_TURN };
    expect([year(last), month(last)]).toEqual([1660, expect.stringContaining('Май')]);
  });
});

describe('Тридцатилетняя война: расписание', () => {
  it('земли и стороны настоящие, сроки идут по порядку, у каждой державы есть цель', () => {
    const sides = new Set<Side>([...THIRTY.powers, 'NEU', ...Object.keys(THIRTY.states), ...Object.keys(THIRTY.later ?? {})]);
    for (const [id, steps] of Object.entries(H.course)) {
      expect(REGION_IDS, id).toContain(id);
      for (const [i, x] of steps.entries()) {
        for (const side of [x.who, ...(x.by ? [x.by] : [])]) expect(sides.has(side), `${id} ${side}`).toBe(true);
        expect(x.turn >= 1 && x.turn <= LAST_TURN, id).toBe(true);
        if (i) expect(x.turn, id).toBeGreaterThan(steps[i - 1].turn);
        if (x.story) expect(THIRTY.stories, x.story).toHaveProperty(x.story);
      }
    }
    for (const [a, b, from, to] of [...H.wars, ...H.allies, ...H.passages]) expect([sides.has(a), sides.has(b), from < to], `${a} ${b}`).toEqual([true, true, true]);
    for (const p of H.posts) expect([REGION_IDS.includes(p.id), p.from <= p.to], p.id).toEqual([true, true]);
    for (const f of PLAYABLE.thirty) expect([H.aims[f], THIRTY.fate[f]], f).toEqual([expect.anything(), expect.any(String)]);
  });

  it('никто не воюет со своим союзником', () => {
    const now = (list: [Side, Side, number, number][], t: number) => list.filter(([, , from, to]) => t >= from && t < to).map(([a, b]) => [a, b].sort().join());
    for (let t = 1; t <= LAST_TURN; t++) {
      const friends = now(H.allies, t);
      expect(now(H.wars, t).filter((x) => friends.includes(x)), `ход ${t}`).toEqual([]);
    }
  });
});

describe('Тридцатилетняя война: компьютер ведёт её как в истории', () => {
  it('Белая гора, Рига, Лев с Севера, Вестфалия, Потоп и Олива случаются в свой срок', () => {
    const who = (s: GameState, ...ids: RegionId[]) => ids.map((id) => sideOf(s, id));
    let s = until(watch(1), at(1621, 5));
    expect(who(s, 'prg', 'boh', 'mor')).toEqual(['AUT', 'AUT', 'AUT']);
    s = until(s, at(1622, 5));
    expect(who(s, 'ost')).toEqual(['SWE']);
    s = until(s, at(1628, 5));
    expect(who(s, 'hol', 'jut', 'mec')).toEqual(['AUT', 'AUT', 'AUT']);
    s = until(s, at(1630, 5));
    expect(who(s, 'hol', 'jut')).toEqual(['DNK', 'DNK']);
    s = until(s, at(1632, 11));
    expect(who(s, 'pom', 'spo', 'aug')).toEqual(['SWE', 'SWE', 'SWE']);
    s = until(s, at(1636, 5));
    expect(who(s, 'aug', 'frk', 'smo')).toEqual(['SWA', 'FRK', 'POL']);
    expect([atWar(s, 'BOU', 'ESP'), atWar(s, 'SWE', 'SXN')]).toEqual([true, true]);
    s = until(s, at(1642, 5));
    expect(who(s, 'por', 'cat', 'fbg', 'mes')).toEqual(['POR', 'BOU', 'BOU', 'OTT']);
    s = until(s, at(1649, 5));
    expect(who(s, 'prg', 'boh', 'als', 'spo', 'brm', 'jmt', 'gtl', 'nbr')).toEqual(['AUT', 'AUT', 'BOU', 'SWE', 'SWE', 'SWE', 'SWE', 'NLD']);
    expect([atWar(s, 'SWE', 'AUT'), atWar(s, 'BOU', 'ESP'), atWar(s, 'ESP', 'NLD')]).toEqual([false, true, false]);
    s = until(s, at(1656, 2));
    expect(who(s, 'ppl', 'apo', 'poz', 'smo', 'lit')).toEqual(['SWE', 'SWE', 'SWE', 'MOS', 'MOS']);
    s = until(s, at(1658, 5));
    expect(who(s, 'ppl', 'apo', 'skn')).toEqual(['POL', 'POL', 'SWE']);
    s = until(s, LAST_TURN + 1);
    expect(s).toMatchObject({ over: true, turn: LAST_TURN, dialog: 'treaty' });
    expect(s.astray).toBeUndefined();
    expect(who(s, 'skn', 'ost', 'jut', 'art', 'rou', 'cat', 'smo', 'ukr', 'epr')).toEqual(['SWE', 'SWE', 'DNK', 'BOU', 'BOU', 'ESP', 'MOS', 'MOS', 'BRA']);
  });

  it.each(PLAYABLE.thirty)('человек (%s) держится истории: она не сбивается, и цель к миру выполнена', (f) => {
    // битвы компьютера друг с другом решает и удача: берём первую партию, где она не вмешалась
    let s: GameState | undefined;
    const why: string[] = [];
    for (let seed = 1; seed <= 4 && !s; seed++) {
      const x = until(game(f, seed), LAST_TURN + 1, follow(f));
      if (x.astray) why.push(x.astray);
      else s = x;
    }
    expect(s, why.join('; ')).toMatchObject({ over: true, dialog: 'victory', winners: [f] });
    expect(aimMet(s!, f)).toBe(true);
  }, 60_000);
});

describe('Тридцатилетняя война: история сворачивает', () => {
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

  it('Швеция под началом человека не высадилась в Померании: история пошла иначе', () => {
    const s = until(game('SWE'), at(1633, 5));
    expect(s.astray).toBeTruthy();
  });

  it('после поворота партия идёт дальше без сбоев', () => {
    let s = play(game('POL', 2), { type: 'declare', side: 'BRA' });
    expect(s.astray).toBeTruthy();
    s = until(s, 60);
    for (const id of REGION_IDS) expect(s.regions[id].troops, id).toBeGreaterThanOrEqual(0);
  });
});

it('у каждой земли 1618 года есть законный хозяин', () => {
  const s = game('SWE');
  for (const id of REGION_IDS) expect(sideOf(s, id), `${id} ${STATE_IN.thirty[id]}`).toBe(lawful(s, id));
});
