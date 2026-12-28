import { describe, expect, it } from 'vitest';
import { BALANCE, CAPITALS, REGION_IDS, SCENARIOS } from './data';
import { atWar, claims, heir, landsOf, lawful, relation, setRelation, sideOf, termsAnswer, validGive } from './diplomacy';
import { designsOf, SINCE_1789 } from './designs';
import { reduce } from './engine';
import { newGame } from './testing';
import type { Action, FactionId, GameState, RegionId, ScenarioId, Side } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
/** Две державы воюют один на один, силы равны. */
function duel(era: ScenarioId, ai: FactionId, man: FactionId, own = 40) {
  const s = newGame(1, era, [man]);
  s.astray ??= 'проверка';
  s.relations = {};
  s.truces = {};
  s.offers = [];
  setRelation(s, ai, man, 'war');
  for (const f of [ai, man]) for (const id of landsOf(s, f)) s.regions[id].troops = 0;
  for (const f of [ai, man]) s.regions[CAPITALS[f]!].troops = own;
  return s;
}
const wants = (era: ScenarioId, ai: FactionId, man: FactionId) => claims(duel(era, ai, man), ai, man).lands;

describe('чего держава требует при мире', () => {
  it.each([
    ['europe', 'AUT', 'PRU', ['sil', 'usl', 'glz']],
    ['europe', 'PRU', 'AUT', ['boh', 'prg', 'mor']],
    ['seven', 'AUT', 'PRU', ['sil', 'usl', 'glz']],
    ['europe', 'OTT', 'AUT', ['hun', 'ban', 'zad']],
    ['north', 'OTT', 'AUT', ['hun', 'zad']],
    ['thirty', 'AUT', 'OTT', ['hun']],
    ['north', 'SWE', 'DNK', ['skn', 'jmt', 'nor'].slice(2)],
    ['north', 'MOS', 'SWE', ['ing', 'spb', 'vyb']],
    ['seven', 'RUS', 'PRU', ['epr', 'gum', 'obl']],
    ['europe', 'RUS', 'OTT', ['mol', 'bes']],
  ] as [ScenarioId, FactionId, FactionId, RegionId[]][])('%s: %s от %s', (era, ai, man, lands) => {
    expect(wants(era, ai, man).slice(0, lands.length)).toEqual(lands);
  });

  it('от Франции просят границ 1789 года: Бельгию, Рейн, Савойю, а не Нормандию', () => {
    for (const ai of ['AUT', 'PRU', 'GBR', 'RUS'] as FactionId[]) {
      const s = duel('europe', ai, 'R');
      const taken = landsOf(s, 'R').filter((id) => lawful(s, id) !== 'R');
      const { lands, need } = claims(s, ai, 'R');
      // сначала — всё, что Роман держит чужого, потом завоевания революции
      expect(lands, ai).toEqual(expect.arrayContaining([...taken, 'blg', 'lie']));
      for (const id of lands) expect(taken.includes(id) || id in SINCE_1789, `${ai}: ${id}`).toBe(true);
      expect(need).toBeLessThan(lands.length);
      expect(termsAnswer(s, ai, 'R', [], lands.slice(0, need)).yes).toBe(true);
      expect(termsAnswer(s, ai, 'R', [], lands.slice(0, need - 1)).yes).toBe(false);
    }
  });

  it('занятое у третьих стран просят вернуть, и оно возвращается хозяину, а не тому, кто просил', () => {
    const s = duel('europe', 'PRU', 'AUT');
    s.regions.bav = { owner: 'AUT', troops: 1 };
    expect(claims(s, 'PRU', 'AUT').lands[0]).toBe('bav');
    expect(heir(s, 'PRU', 'bav')).toBe('BAV');
    const after = play(s, { type: 'peace', side: 'PRU', give: claims(s, 'PRU', 'AUT').lands });
    expect([sideOf(after, 'bav'), sideOf(after, 'boh'), relation(after, 'PRU', 'AUT')]).toEqual(['BAV', 'PRU', 'peace']);
    // хозяин сам воюет с тем, кто просит: ему не отдадут
    setRelation(s, 'PRU', 'BAV', 'war');
    expect(heir(s, 'PRU', 'bav')).toBe('PRU');
  });

  it('Савойя и Генуя возвращаются Сардинии, Бельгия — Австрии, если она за столом', () => {
    const s = duel('europe', 'GBR', 'R');
    expect([heir(s, 'GBR', 'svy'), heir(s, 'GBR', 'blg'), heir(s, ['GBR', 'AUT'], 'blg')]).toEqual(['SAR', 'NED', 'AUT']);
    const after = play(s, { type: 'peace', side: 'GBR', give: claims(s, 'GBR', 'R').lands.concat('svy').filter((id, i, all) => all.indexOf(id) === i) });
    expect(sideOf(after, 'svy')).toBe('SAR');
  });

  it('просить исторически нечего — просят богатые земли у границы', () => {
    const s = duel('europe', 'POR', 'ESP');
    for (const id of designsOf('europe', 'POR')) s.regions[id].owner = 'POR';
    const { lands } = claims(s, 'POR', 'ESP');
    expect(lands.length).toBeGreaterThanOrEqual(BALANCE.claimLeast);
    for (const id of lands) expect(validGive(s, 'ESP', 'POR', [id]), id).toBe(true);
  });

  it('в таблице только настоящие земли и без повторов', () => {
    for (const era of Object.keys(SCENARIOS) as ScenarioId[])
      for (const f of Object.keys(CAPITALS) as Side[]) for (const id of designsOf(era, f)) expect(REGION_IDS, `${f} ${id}`).toContain(id);
  });
});

describe('послы компьютера', () => {
  /** Ждём, пока приедет посол. */
  function envoy(s: GameState) {
    for (let i = 0; i <= BALANCE.envoyEvery * 2; i++) {
      for (const id of REGION_IDS) if (s.regions[id].owner === 'AUT' || s.regions[id].owner === 'PRU') s.regions[id].troops = id === CAPITALS[s.regions[id].owner] ? 60 : 1;
      const offer = s.offers.find((o) => o.from === 'AUT');
      if (offer) return { s, offer };
      s = play(s, { type: 'endTurn' });
    }
    throw new Error('посол не приехал');
  }
  it('сами предлагают мир и просят своё; согласился — земли их', () => {
    const { s, offer } = envoy(duel('europe', 'AUT', 'PRU'));
    expect(offer.demand!.length).toBeGreaterThan(0);
    const after = play(s, { type: 'answer', offer: offer.id, accept: true });
    expect(atWar(after, 'AUT', 'PRU')).toBe(false);
    for (const id of offer.demand!) expect(sideOf(after, id), id).not.toBe('PRU');
  });
  it('на встречные условия отвечают сразу: мало — отказ, хватает — мир', () => {
    const { s, offer } = envoy(duel('europe', 'AUT', 'PRU'));
    const { need } = claims(s, 'AUT', 'PRU');
    const counter = (n: number): Action => ({ type: 'answer', offer: offer.id, accept: false, counter: { demand: [], give: offer.demand!.slice(0, n) } });
    expect(atWar(play(s, counter(need - 1)), 'AUT', 'PRU')).toBe(true);
    expect(atWar(play(s, counter(need)), 'AUT', 'PRU')).toBe(false);
  });
  it('пока идёт история, послов вне расписания нет', () => {
    let s = reduce(newGame(1), { type: 'new', seed: 1, scenario: 'europe', players: ['R'] });
    for (let i = 0; i < 10; i++) s = play(s, { type: 'endTurn' });
    expect(s.offers.filter((o) => o.kind === 'peace' && !o.course)).toEqual([]);
  });
});
