import { describe, expect, it } from 'vitest';
import { MAP } from '../assets/map';
import { CAPITALS, PLAYABLE, REGION_IDS, SCENARIO_NEIGHBORS, STATES_1756 } from './data';
import { atWar, lawful, sideOf, troopsOf } from './diplomacy';
import { month, newGame, ownedBy, reduce, year } from './engine';
import { deviation, onCourse, tasksOf, warsAhead } from './history';
import { AIMS, at, COURSE, LAST_TURN, SEVEN_POWERS } from './seven';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const end: Action = { type: 'endTurn' };
const game = (f: FactionId = 'OTT', seed = 3) => newGame(seed, 'seven', [f]);
const until = (s: GameState, turn: number, before: (s: GameState) => GameState = (x) => x) => {
  while (s.turn < turn && !s.over) s = play(before(structuredClone(s)), end);
  return s;
};

describe('карта 1756 года', () => {
  it('каждая земля лежит ровно в одном государстве, у государства есть контур', () => {
    expect(Object.values(STATES_1756).flatMap(({ parts }) => parts).sort()).toEqual([...REGION_IDS].sort());
    expect(Object.keys(MAP.states7).sort()).toEqual(Object.keys(STATES_1756).sort());
    for (const f of SEVEN_POWERS) expect(STATES_1756[f].parts).toContain(CAPITALS[f]);
  });

  it('границы того времени: Польша до разделов, Восточная Пруссия отдельно, Ганновер у Британии', () => {
    const s = game();
    const owner = (id: RegionId) => sideOf(s, id);
    for (const id of ['wpr', 'poz', 'erm', 'ltg', 'vit', 'bel', 'vln', 'pod', 'bct', 'chk', 'ega'] as RegionId[]) expect(owner(id), id).toBe('POL');
    expect(ownedBy(s, 'PRU')).toEqual(expect.arrayContaining(['epr', 'sil', 'klv', 'pom']));
    // из Берлина в Кёнигсберг по своей земле не пройти
    const seen = new Set<RegionId>(['pru']);
    for (const id of seen) for (const n of SCENARIO_NEIGHBORS.seven[id]) if (owner(n) === 'PRU') seen.add(n);
    expect(seen.has('epr')).toBe(false);
    expect([owner('han'), owner('nan'), owner('blg'), owner('mnr'), owner('kry'), owner('svy'), owner('spo')]).toEqual(['GBR', 'LOR', 'AUT', 'GBR', 'KRI', 'SAR', 'SWE']);
  });

  it('ход — месяц: с мая 1756-го по февраль 1763-го', () => {
    const s = game();
    expect([month(s), year(s)]).toEqual(['🌸 Май', 1756]);
    expect([month({ ...s, turn: LAST_TURN }), year({ ...s, turn: LAST_TURN })]).toEqual(['❄️ Февраль', 1763]);
  });
});

describe('история', () => {
  it('у каждой державы есть цель, шаги идут по порядку и до конца войны', () => {
    expect(PLAYABLE.seven.filter((f) => !AIMS[f])).toEqual([]);
    for (const [id, steps] of Object.entries(COURSE)) {
      const turns = steps.map((x) => x.turn);
      expect(turns, id).toEqual([...turns].sort((a, b) => a - b));
      expect(turns.every((t) => t > 0 && t < LAST_TURN), id).toBe(true);
    }
  });

  it('без вмешательства всё как в учебнике: Саксония, Лейтен, Кёнигсберг, чудо Бранденбургского дома, прежние границы', () => {
    let s = game();
    const holds = (id: RegionId, f: string) => expect(sideOf(s, id), `${id}, ход ${s.turn}`).toBe(f);
    s = until(s, at(1757, 1));
    holds('sax', 'PRU');
    expect(atWar(s, 'PRU', 'AUT') && !atWar(s, 'PRU', 'RUS')).toBe(true);
    s = until(s, at(1757, 12));
    holds('sil', 'AUT');
    s = until(s, at(1758, 5));
    holds('sil', 'PRU');
    holds('epr', 'RUS');
    holds('han', 'GBR');
    s = until(s, at(1762, 6));
    holds('epr', 'PRU');
    expect(atWar(s, 'PRU', 'RUS') || atWar(s, 'PRU', 'SWE')).toBe(false);
    s = until(s, LAST_TURN + 1);
    expect(s).toMatchObject({ over: true, turn: LAST_TURN, dialog: 'treaty' });
    expect(s.astray).toBeUndefined();
    for (const id of REGION_IDS) expect(sideOf(s, id), id).toBe(lawful(s, id));
  });

  it('человек, который держится истории, её не сбивает, и цель Пруссии выполнена', () => {
    const follow = (s: GameState) => {
      for (const [, foe] of warsAhead(s, 'PRU', 0)) s = play(s, { type: 'declare', side: foe });
      // берёт в срок свои земли; сами битвы здесь не важны
      for (const { id, step } of tasksOf(s, 'PRU', 0)) if (step.turn <= s.turn) s.regions[id] = { owner: 'PRU', troops: 2 };
      for (const { id, accept } of s.offers.map((o) => ({ id: o.id, accept: true }))) s = play(s, { type: 'answer', offer: id, accept });
      s.reserve = 0;
      return s;
    };
    let s = until(game('PRU', 1), at(1758, 2), follow);
    expect(s.astray).toBeUndefined();
    expect(sideOf(s, 'epr')).toBe('RUS');
    s = until(s, LAST_TURN + 1, follow);
    expect(s.astray).toBeUndefined();
    expect(s).toMatchObject({ over: true, dialog: 'victory', winners: ['PRU'] });
  });

  it('мир с Россией человеку предлагают: согласился — Кёнигсберг вернулся', () => {
    const s = structuredClone(game('PRU'));
    s.turn = at(1762, 4);
    s.relations['PRU|RUS'] = 'war';
    s.regions.epr = { owner: 'RUS', troops: 3 };
    const next = play(s, end);
    const offer = next.offers.find((o) => o.from === 'RUS')!;
    expect(offer).toMatchObject({ kind: 'peace', to: 'PRU', give: ['epr'] });
    const after = play(next, { type: 'answer', offer: offer.id, accept: true });
    expect([after.regions.epr.owner, atWar(after, 'PRU', 'RUS')]).toEqual(['PRU', false]);
  });
});

describe('отклонение от истории', () => {
  it('лишняя война, чужая земля или разрыв союза — и компьютер воюет сам', () => {
    const war = play(game('AUT'), { type: 'declare', side: 'POL' });
    expect(war.astray).toMatch(/войну, которой не было/);
    const grab = structuredClone(game('BOU'));
    grab.regions.blg.owner = 'BOU';
    expect(deviation(grab)).toMatch(/Нидерланды|Бельгия|под властью/);
    expect(play(grab, end).astray).toBeTruthy();
    const apart = play(game('GBR'), { type: 'break', side: 'PRU' });
    expect(deviation(apart)).toMatch(/больше не союзники/);
  });

  it('дела в стороне от войны истории не мешают', () => {
    const s = play(game('OTT'), { type: 'declare', side: 'GEO' });
    expect(atWar(s, 'OTT', 'GEO')).toBe(true);
    expect(onCourse(play(s, end))).toBe(true);
  });

  it('своевременную войну союзники не подхватывают раньше срока', () => {
    const s = until(game('PRU'), at(1756, 9));
    const next = play(s, { type: 'declare', side: 'AUT' });
    expect(next.astray).toBeUndefined();
    expect([atWar(next, 'PRU', 'AUT'), atWar(next, 'PRU', 'RUS'), atWar(next, 'GBR', 'AUT')]).toEqual([true, false, false]);
  });

  it('Пруссия под началом человека бездействует — Австрия начинает сама, дальше все нападают', () => {
    const s = until(game('PRU'), at(1758, 6));
    expect(s.astray).toBeTruthy();
    expect(atWar(s, 'AUT', 'PRU')).toBe(true);
    expect(ownedBy(s, 'PRU').length).toBeLessThan(STATES_1756.PRU.parts.length);
  });

  it('война по обстановке кончается миром при своих, а Пётр III мирится в любой истории', () => {
    const s = until(play(game('POL', 2), { type: 'declare', side: 'SWE' }), LAST_TURN + 1);
    expect(s.astray).toBeTruthy();
    expect(s.over).toBe(true);
    // мириться уже не с кем, если Пруссию успели разделить
    expect(ownedBy(s, 'PRU').length && atWar(s, 'PRU', 'RUS')).toBeFalsy();
  });
});

it('армии остаются целыми и неотрицательными, лишних не появляется', () => {
  let s = game('OTT', 4);
  for (let i = 0; i < 40; i++) {
    const was = troopsOf(s, 'AUT');
    s = play(s, end);
    expect(troopsOf(s, 'AUT')).toBeLessThanOrEqual(was + 8);
    for (const id of REGION_IDS) expect(Number.isInteger(s.regions[id].troops) && s.regions[id].troops >= 0, id).toBe(true);
  }
});
