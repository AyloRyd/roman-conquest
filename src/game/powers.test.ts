import { describe, expect, it } from 'vitest';
import { BALANCE, CAPITALS, PLAYABLE, REGION_IDS, SEATS, STATES } from './data';
import { lendBar, relation, setRelation, termsAnswer, validDemand } from './diplomacy';
import { capitalLost, coalitionTarget, income, marchSize, migrate, ownedBy, recruitsOf, reduce } from './engine';
import { newGame } from './testing';
import { DIALOGS } from './texts';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const tap = (region: RegionId): Action => ({ type: 'tap', region });
const give = (s: GameState, owner: FactionId, ids: RegionId[], troops = 3) => {
  for (const id of ids) s.regions[id] = { owner, troops };
};
const texts = (s: GameState) => s.log.map((l) => l.text).join('\n');
const solo = (f: FactionId, seed = 1) => newGame(seed, 'europe', [f]);

describe('одиночная игра за любую державу', () => {
  it('каждая держава начинает со своими землями и своей завязкой', () => {
    for (const f of PLAYABLE.europe) {
      const s = solo(f);
      expect(ownedBy(s, f).length, f).toBeGreaterThan(0);
      expect(s.reserve, f).toBeGreaterThan(0);
      expect(DIALOGS.intro(s).text.length, f).toBeGreaterThan(50);
    }
    expect(DIALOGS.intro(solo('RUS')).text).toMatch(/Враги: .*Роман/);
  });

  it('Романом правит компьютер: он воюет и набирает войска', () => {
    let s = solo('OTT');
    const before = REGION_IDS.map((id) => s.regions[id].owner + s.regions[id].troops).join();
    for (let i = 0; i < 8 && !s.over; i++) s = play(s, { type: 'endTurn' });
    expect(REGION_IDS.map((id) => s.regions[id].owner + s.regions[id].troops).join()).not.toBe(before);
    expect(texts(s)).toMatch(/Империя Романа/);
  });

  it('земель не осталось — поражение, но не Эльба', () => {
    let s = solo('POR');
    give(s, 'ESP', ['por', 'opo', 'ale'], 5);
    s = play(s, { type: 'endTurn' });
    expect(s).toMatchObject({ over: true, dialog: 'defeat', ending: 'fallen' });
    expect(DIALOGS.defeat(s).text).toContain('Португалия');
  });

  it('коалиция собирается против лидера, а не против слабого', () => {
    const s = solo('PRU');
    expect(coalitionTarget(s)).toBeNull();
    give(s, 'PRU', REGION_IDS.slice(0, 60));
    expect(coalitionTarget(s)).toBe('PRU');
    expect(coalitionTarget(newGame(1))).toBe('R');
  });
});

describe('столицы', () => {
  it('у каждого государства одна столица с флагом', () => {
    expect(new Set(Object.values(SEATS)).size).toBe(Object.keys(STATES).length);
  });

  it('взял столицу — армия врага разбегается и рекрутов вдвое меньше, вернул — всё как было', () => {
    let s = solo('AUT');
    setRelation(s, 'AUT', 'PRU', 'war');
    s.regions.boh.troops = 200;
    s.regions.wpr.troops = 101;
    const full = income(s, 'PRU');
    s = play(s, { type: 'mode', mode: 'march' }, tap('boh'), tap('glz'));
    expect(s.regions.glz.owner).toBe('AUT');
    expect(s.regions.wpr.troops).toBe(101);
    s.regions.brb = { owner: 'AUT', troops: 150 };
    s.tired = {};
    s.arrived = [];
    s = play(s, tap('brb'), tap('pru'));
    expect(s.regions.pru.owner).toBe('AUT');
    expect(s.regions.wpr.troops).toBe(101 - Math.floor(101 * BALANCE.capitalPanic));
    expect(capitalLost(s, 'PRU')).toBe(true);
    expect(income(s, 'PRU')).toBeLessThan(full * 0.6);
    s.regions.pru.owner = 'PRU';
    expect(capitalLost(s, 'PRU')).toBe(false);
  });

  it('в Египте и в старых партиях последствий нет', () => {
    const egypt = newGame(1, 'egypt');
    egypt.regions.fra.owner = 'GBR';
    expect(capitalLost(egypt, 'R')).toBe(false);
    const old = { ...newGame(1), classic: true };
    old.regions.gbr.owner = 'R';
    expect(capitalLost(old, 'GBR')).toBe(false);
  });
});

describe('мир с требованиями', () => {
  /** Пруссия побеждает Романа: Германия её, Париж цел. */
  const winning = () => {
    const s = solo('PRU');
    setRelation(s, 'PRU', 'R', 'war');
    give(s, 'PRU', ['wes', 'thu', 'bad', 'wur', 'han', 'frk', 'bav', 'ned'], 60);
    return s;
  };

  it('уступит немного пограничных земель, но не всё, не дальние и не столицу', () => {
    const s = winning();
    const ask = (...ids: RegionId[]) => termsAnswer(s, 'R', 'PRU', ids).yes;
    expect(ask()).toBe(true);
    expect(ask('rhl')).toBe(true);
    expect(ask('rhl', 'blg')).toBe(true);
    expect(ask('fra')).toBe(false);
    expect(ask('gui')).toBe(false);
    expect(ask('rhl', 'blg', 'als', 'pic', 'bur')).toBe(false);
  });

  it('пока силы равны, требования отвергают', () => {
    const s = solo('PRU');
    setRelation(s, 'PRU', 'R', 'war');
    expect(termsAnswer(s, 'R', 'PRU', ['rhl']).yes).toBe(false);
  });

  it('согласились — земли переходят сразу, гарнизон не пропадает', () => {
    let s = winning();
    const army = ownedBy(s, 'R').reduce((sum, id) => sum + s.regions[id].troops, 0);
    s = play(s, { type: 'peace', side: 'R', demand: ['rhl', 'blg'] });
    expect([s.regions.rhl.owner, s.regions.blg.owner, relation(s, 'PRU', 'R')]).toEqual(['PRU', 'PRU', 'peace']);
    expect(ownedBy(s, 'R').reduce((sum, id) => sum + s.regions[id].troops, 0)).toBe(army);
  });

  it('свои законные земли возвращают сверх обычной уступки', () => {
    const s = winning();
    const mine = ['sil', 'pom', 'wpr', 'epr', 'ppl'] as RegionId[];
    give(s, 'R', mine);
    expect(termsAnswer(s, 'R', 'PRU', mine)).toMatchObject({ yes: true });
    expect(termsAnswer(s, 'R', 'PRU', ['rhl', 'blg', 'als', 'pic', 'bur']).yes).toBe(false);
  });

  it('чужое, повторы и последнюю землю потребовать нельзя', () => {
    const s = winning();
    expect(validDemand(s, 'R', ['rhl', 'rhl'])).toBe(false);
    expect(validDemand(s, 'R', ['sil'])).toBe(false);
    expect(validDemand(s, 'SWI', ['swi', 'grb', 'gva', 'bsl', 'zur'])).toBe(false);
  });
});

describe('земля союзнику на время', () => {
  const lent = () => {
    const s = newGame(1);
    s.regions.lyo.troops = 10;
    return play(s, { type: 'lend', region: 'lyo', to: 'ESP' });
  };

  it('рекруты идут союзнику, моя армия остаётся в гостях, землю можно вернуть', () => {
    const before = newGame(1);
    let s = lent();
    expect(s.regions.lyo).toEqual({ owner: 'ESP', troops: 0 });
    expect(s.guests.lyo?.R).toBe(10);
    expect(income(s, 'ESP')).toBeGreaterThan(income(before, 'ESP'));
    expect(income(s, 'R')).toBeLessThan(income(before, 'R'));
    s = play(s, { type: 'reclaim', region: 'lyo' });
    expect(s.regions.lyo.owner).toBe('R');
    expect(s.lent).toEqual({});
  });

  it('союз кончился — земля возвращается сама', () => {
    let s = play(lent(), { type: 'break', side: 'ESP' });
    s = play(s, { type: 'endTurn' });
    expect(s.regions.lyo.owner).toBe('R');
  });

  it('столицу, чужое и не союзнику отдать нельзя', () => {
    const s = newGame(1);
    expect(lendBar(s, 'R', 'fra', 'ESP')).toBeTruthy();
    expect(lendBar(s, 'R', 'spa', 'ESP')).toBeTruthy();
    expect(lendBar(s, 'R', 'lyo', 'PRU')).toBeTruthy();
    expect(lendBar(s, 'R', 'lyo', 'BAV')).toBeTruthy();
  });
});

it('в поход идёт треть, половина или все', () => {
  const s = newGame(1);
  s.regions.lyo.troops = 30;
  expect((['third', 'half', 'all'] as const).map((share) => marchSize(play(s, { type: 'mode', mode: 'march' }, { type: 'share', share }), 'lyo'))).toEqual([10, 15, 30]);
});

it('старая партия без Тироля, Зальцбурга и Мальты открывается: их держит хозяин соседней земли', () => {
  const old = structuredClone(newGame(1));
  for (const id of ['tir', 'slz', 'mlt'] as RegionId[]) delete (old.regions as Partial<GameState['regions']>)[id];
  old.regions.aut.owner = 'R';
  const s = migrate(old)!;
  expect([s.regions.tir.owner, s.regions.slz.owner, s.regions.mlt.owner]).toEqual(['R', 'R', 'GBR']);
  expect(() => play(s, { type: 'endTurn' })).not.toThrow();
});

describe('рекруты страны в карточке дипломатии', () => {
  it('у человека — его набор, у компьютера — свой, а без столицы меньше', () => {
    const s = newGame(1, 'europe', ['R']);
    expect(recruitsOf(s, 'R')).toBe(income(s, 'R'));
    const before = recruitsOf(s, 'PRU');
    expect(before).toBeGreaterThan(0);
    const fallen = { ...s, regions: { ...s.regions, [CAPITALS.PRU!]: { ...s.regions[CAPITALS.PRU!], owner: 'R' as const } } };
    expect(recruitsOf(fallen, 'PRU')).toBeLessThan(before);
  });
});
