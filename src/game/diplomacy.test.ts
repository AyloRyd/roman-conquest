import { describe, expect, it } from 'vitest';
import { BALANCE, REGION_IDS, STATES } from './data';
import { allied, allyAnswer, atWar, europeWon, forbidden, landsOf, livingSides, peaceAnswer, relation, setRelation, sideOf, truceLeft, warCamps } from './diplomacy';
import { marchSize, me, migrate, newGame, ownedBy, reduce } from './engine';
import type { Action, FactionId, GameState, RegionId } from './types';

const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const tap = (region: RegionId): Action => ({ type: 'tap', region });
const march = (s: GameState, from: RegionId, to: RegionId) => play(s, { type: 'mode', mode: 'march' }, tap(from), tap(to));
const clear = (s: GameState) => {
  s.relations = {};
  return s;
};
const give = (s: GameState, owner: FactionId, ids: RegionId[], troops = 3) => {
  for (const id of ids) s.regions[id] = { owner, troops };
};
const texts = (s: GameState) => s.log.map((l) => l.text).join('\n');

describe('старт 1805 года', () => {
  it('Роман воюет с коалицией, дружит с Испанией и югом Германии, с остальными мир', () => {
    const s = newGame(1);
    for (const x of ['GBR', 'AUT', 'RUS', 'SWE', 'NAP']) expect(relation(s, 'R', x), x).toBe('war');
    for (const x of ['ESP', 'BAV', 'WUR', 'BAD']) expect(relation(s, 'R', x), x).toBe('ally');
    for (const x of ['PRU', 'OTT', 'POR', 'DEN', 'SWI', 'SAX', 'PAP']) expect(relation(s, 'R', x), x).toBe('peace');
    expect(allied(s, 'AUT', 'NAP')).toBe(true);
    expect(atWar(s, 'BAV', 'RUS') && atWar(s, 'ESP', 'GBR')).toBe(true);
    expect(relation(s, 'RUS', 'GBR')).toBe(relation(s, 'GBR', 'RUS'));
  });

  it('у каждой нейтральной земли своя сторона — её государство', () => {
    const s = newGame(1);
    expect(sideOf(s, 'swi')).toBe('SWI');
    expect(sideOf(s, 'frk')).toBe('BAV');
    expect(sideOf(s, 'ita')).toBe('R');
    // ничья австрийская земля — не сама Австрия
    s.regions.ven.owner = 'NEU';
    expect(sideOf(s, 'ven')).not.toBe('AUT');
  });
});

describe('война', () => {
  it('без войны армия не идёт, а карточка показывает землю; после объявления — в тот же ход', () => {
    let s = newGame(1);
    s.regions.lyo.troops = 90;
    s = march(s, 'lyo', 'swi');
    expect(s.regions.swi.owner).toBe('NEU');
    expect(s.regions.lyo.troops).toBe(90);
    expect([s.selected, s.viewed]).toEqual(['lyo', 'swi']);
    expect(s.notice?.text).toContain('объяви войну');
    s = play(s, { type: 'declare', side: 'SWI' });
    expect(atWar(s, 'R', 'SWI')).toBe(true);
    expect(relation(s, 'R', 'DEN')).toBe('peace');
    expect(play(s, tap('swi')).regions.swi.owner).toBe('R');
  });

  it('на союзника не напасть и войну не объявить, пока союз не разорван', () => {
    let s = newGame(1);
    s.regions.gui.troops = 90;
    expect(march(s, 'gui', 'ocs').regions.ocs.owner).toBe('ESP');
    expect(relation(play(s, { type: 'declare', side: 'ESP' }), 'R', 'ESP')).toBe('ally');
    s = play(s, { type: 'break', side: 'ESP' });
    expect(relation(s, 'R', 'ESP')).toBe('peace');
    expect(relation(play(s, { type: 'declare', side: 'ESP' }), 'R', 'ESP')).toBe('war');
  });

  it('союзники вступают с обеих сторон, союзник обоих остаётся в мире', () => {
    const s = clear(newGame(1));
    setRelation(s, 'PRU', 'RUS', 'ally');
    setRelation(s, 'R', 'ESP', 'ally');
    setRelation(s, 'R', 'OTT', 'ally');
    setRelation(s, 'PRU', 'OTT', 'ally');
    const after = play(s, { type: 'declare', side: 'PRU' });
    expect(atWar(after, 'R', 'RUS') && atWar(after, 'ESP', 'PRU') && atWar(after, 'ESP', 'RUS')).toBe(true);
    expect(livingSides(after).some((x) => atWar(after, 'OTT', x))).toBe(false);
    expect(allied(after, 'OTT', 'R') && allied(after, 'OTT', 'PRU')).toBe(true);
  });

  it('кольцо союзов не зацикливается, каждая сторона вступает один раз и никто не воюет с союзником', () => {
    const s = clear(newGame(1));
    const ring = ['PRU', 'RUS', 'AUT', 'OTT', 'SWE', 'POR'];
    ring.forEach((x, i) => setRelation(s, x, ring[(i + 1) % ring.length], 'ally'));
    const { attackers, defenders } = warCamps(s, 'R', 'PRU');
    expect(attackers).toEqual(['R']);
    expect([...defenders].sort()).toEqual([...ring].sort());
    // обе стороны в одном кольце
    const after = play({ ...s, relations: { ...s.relations, 'ESP|R': 'ally', 'ESP|OTT': 'ally' } }, { type: 'declare', side: 'PRU' });
    const sides = livingSides(after);
    for (const a of sides) for (const b of sides) if (a !== b && allied(s, a, b)) expect(atWar(after, a, b), a + b).toBe(false);
  });

  it('союзник, связанный перемирием с нападающим, не вступает', () => {
    const s = clear(newGame(1));
    setRelation(s, 'PRU', 'RUS', 'ally');
    s.truces['R|RUS'] = s.turn + 3;
    expect(relation(play(s, { type: 'declare', side: 'PRU' }), 'R', 'RUS')).toBe('peace');
  });

  it('несуществующей стороне войну не объявить', () => {
    const s = newGame(1);
    for (const side of ['XXX', 'R', '__proto__', 'NEU']) expect(play(s, { type: 'declare', side }).relations).toEqual(s.relations);
  });
});

describe('мир и перемирие', () => {
  it('сильный враг отказывает с причиной, повторить можно со следующего хода', () => {
    const s = newGame(1);
    let after = play(s, { type: 'peace', side: 'AUT' });
    expect(atWar(after, 'R', 'AUT')).toBe(true);
    expect(texts(after)).toContain('мы ещё не проигрываем');
    expect(forbidden(after, 'peace', 'R', 'AUT')).toContain('Отказ');
    after = { ...after, turn: after.turn + 1 };
    expect(forbidden(after, 'peace', 'R', 'AUT')).toBeNull();
  });

  it('соглашается, если потерял столицу, много земель или враг намного сильнее', () => {
    const capital = newGame(1);
    capital.regions.aut.owner = 'R';
    expect(peaceAnswer(capital, 'AUT', 'R').yes).toBe(true);
    const lands = newGame(1);
    give(lands, 'R', ['boh', 'mor', 'hun', 'svk', 'ven'], 1);
    expect(peaceAnswer(lands, 'AUT', 'R').yes).toBe(true);
    const weak = newGame(1);
    weak.regions.fra.troops = 900;
    expect(peaceAnswer(weak, 'AUT', 'R').yes).toBe(true);
  });

  it('каждый оставляет занятое, перемирие держится ровно положенные ходы', () => {
    let s = newGame(1);
    give(s, 'R', ['aut'], 90);
    s = play(s, { type: 'peace', side: 'AUT' });
    expect(relation(s, 'R', 'AUT')).toBe('peace');
    expect(s.regions.aut.owner).toBe('R');
    expect(truceLeft(s, 'R', 'AUT')).toBe(BALANCE.truceTurns);
    expect(forbidden(s, 'declare', 'R', 'AUT')).toContain('перемирие');
    // малая Бавария мирится вместе с Романом, Неаполь воюет дальше: за ним Британия
    expect([relation(s, 'BAV', 'AUT'), relation(s, 'R', 'NAP')]).toEqual(['peace', 'war']);
    expect(forbidden({ ...s, turn: s.turn + BALANCE.truceTurns - 1 }, 'declare', 'R', 'AUT')).not.toBeNull();
    expect(forbidden({ ...s, turn: s.turn + BALANCE.truceTurns }, 'declare', 'R', 'AUT')).toBeNull();
  });

  it('компьютер не нападает на того, с кем мир', () => {
    let s = clear(newGame(1));
    for (const id of ownedBy(s, 'AUT')) s.regions[id].troops = 60;
    for (let i = 0; i < 4; i++) s = play(s, { type: 'endTurn' });
    expect(REGION_IDS.every((id) => s.regions[id].owner === newGame(1).regions[id].owner)).toBe(true);
  });
});

describe('союзы', () => {
  it('нужен общий враг, и Роман должен быть не слабее его', () => {
    const s = clear(newGame(1));
    expect(allyAnswer(s, 'PRU', 'R')).toMatchObject({ yes: false, why: 'у нас нет общего врага' });
    setRelation(s, 'R', 'AUT', 'war');
    setRelation(s, 'PRU', 'AUT', 'war');
    s.regions.aut.troops = 200;
    expect(allyAnswer(s, 'PRU', 'R').why).toContain('слабее');
    s.regions.fra.troops = 300;
    const after = play(s, { type: 'ally', side: 'PRU' });
    expect(allied(after, 'R', 'PRU')).toBe(true);
  });

  it('с союзником врага союза не заключить', () => {
    const s = clear(newGame(1));
    setRelation(s, 'R', 'AUT', 'war');
    setRelation(s, 'PRU', 'AUT', 'ally');
    expect(forbidden(s, 'ally', 'R', 'PRU')).toContain('Австрия');
  });

  it('новый компьютерный союзник сам бьёт общего врага', () => {
    let s = clear(newGame(1));
    setRelation(s, 'R', 'AUT', 'war');
    give(s, 'AUT', ['sil'], 1);
    s.regions.fra.troops = 300;
    s.regions.ppl.troops = 90;
    s = play(s, { type: 'ally', side: 'PRU' });
    expect(atWar(s, 'PRU', 'AUT')).toBe(true);
    for (let i = 0; i < 5; i++) s = play(s, { type: 'endTurn' });
    expect(s.regions.sil.owner).toBe('PRU');
  });
});

describe('коалиция', () => {
  const sixth = (seed: number) => {
    const s = newGame(seed);
    s.turn = BALANCE.coalitionEvery;
    s.regions.fra.troops = 300;
    return s;
  };
  it('державы в мире вступают, становятся союзниками, об этом есть запись; союзники Романа — нет', () => {
    const games = Array.from({ length: 12 }, (_, i) => play(sixth(i + 1), { type: 'endTurn' }));
    const joined = games.filter((s) => atWar(s, 'R', 'PRU'));
    expect(joined.length).toBeGreaterThan(0);
    for (const s of joined) {
      expect(allied(s, 'PRU', 'AUT') && allied(s, 'PRU', 'GBR')).toBe(true);
      expect(texts(s)).toMatch(/коалиция против Романа! Вступили: .*Пруссия/);
      expect(s.notice?.news?.some((n) => n.to.includes('R') && n.text.includes('Пруссия'))).toBe(true);
    }
    expect(games.every((s) => allied(s, 'R', 'ESP'))).toBe(true);
  });

  it('перемирие удерживает от коалиции', () => {
    for (let seed = 1; seed < 13; seed++) {
      const s = sixth(seed);
      for (const x of ['PRU', 'OTT', 'POR']) s.truces[x < 'R' ? `${x}|R` : `R|${x}`] = s.turn + 2;
      const after = play(s, { type: 'endTurn' });
      expect(['PRU', 'OTT', 'POR'].some((x) => atWar(after, 'R', x))).toBe(false);
    }
  });
});

describe('освобождение', () => {
  it('Роман возвращает Баварии её землю: там один отряд, армия дома и отдыхает', () => {
    const s = newGame(1);
    give(s, 'AUT', ['bav', 'frk'], 1);
    give(s, 'R', ['wur'], 60);
    expect(landsOf(s, 'BAV')).toEqual([]);
    const after = march(s, 'wur', 'bav');
    expect(after.regions.bav).toEqual({ owner: 'NEU', troops: 1 });
    expect(sideOf(after, 'bav')).toBe('BAV');
    expect(after.regions.wur.troops).toBeGreaterThan(50);
    // вернувшиеся больше не ходят: свободен только отряд, который и не выходил
    expect(marchSize(after, 'wur')).toBe(1);
    expect(texts(after)).toContain('освобождает «Бавария»');
  });

  it('без союза с законным хозяином землю получает победитель', () => {
    const s = newGame(1);
    give(s, 'AUT', ['bav'], 1);
    give(s, 'R', ['wur'], 60);
    setRelation(s, 'R', 'BAV', 'peace');
    expect(march(s, 'wur', 'bav').regions.bav.owner).toBe('R');
  });

  it('Россия освобождает австрийскую землю от Романа', () => {
    let s = newGame(1);
    give(s, 'R', ['ega'], 1);
    for (const id of ownedBy(s, 'AUT')) s.regions[id].troops = 1;
    s.regions.ukr.troops = 90;
    for (let i = 0; i < 8 && s.regions.ega.owner === 'R'; i++) {
      for (const id of ownedBy(s, 'AUT')) s.regions[id].troops = 1;
      s.regions.ega.troops = 1;
      s = play(s, { type: 'endTurn' });
    }
    expect(s.regions.ega.owner).toBe('AUT');
    expect(texts(s)).toContain('Россия освобождает');
  });

  it('выбывший игрок возвращается в игру, когда союзник освободил его землю', () => {
    let s = newGame(1, 'europe', ['R', 'AUT', 'ESP']);
    for (const id of STATES.ESP.parts) s.regions[id] = { owner: 'AUT', troops: 1 };
    s.out = ['ESP'];
    s.regions.gui.troops = 60;
    s = march(s, 'gui', 'ocs');
    expect(s.regions.ocs).toEqual({ owner: 'ESP', troops: 1 });
    expect(s.out).toEqual([]);
    s = play(s, { type: 'endTurn' }, { type: 'endTurn' });
    expect(me(s)).toBe('ESP');
    expect(s.reserve).toBeGreaterThan(0);
  });
});

describe('победа', () => {
  const europe = (players?: FactionId[]) => {
    const s = clear(newGame(1, 'europe', players));
    give(s, 'R', REGION_IDS);
    return s;
  };
  it('вся Европа у Романа и его союзников', () => {
    const s = europe();
    give(s, 'ESP', ['ocs', 'spa']);
    give(s, 'GBR', ['gbr'], 1);
    s.regions.blg.troops = 90;
    setRelation(s, 'R', 'GBR', 'war');
    expect(march(s, 'blg', 'gbr').over).toBe(false);
    setRelation(s, 'R', 'ESP', 'ally');
    expect(march(s, 'blg', 'gbr')).toMatchObject({ over: true, dialog: 'victory', winners: ['R'] });
  });

  it('последний союз компьютер не заключает: победу надо завоевать', () => {
    const s = europe();
    give(s, 'PRU', ['pru'], 1);
    setRelation(s, 'R', 'PRU', 'ally');
    expect(europeWon(s)).toBe(true);
    setRelation(s, 'R', 'PRU', 'peace');
    s.regions.boh = { owner: 'AUT', troops: 1 };
    setRelation(s, 'R', 'AUT', 'war');
    setRelation(s, 'PRU', 'AUT', 'war');
    expect(allyAnswer(s, 'PRU', 'R').yes).toBe(true);
    // половина Европы у союзников — слишком много
    for (const id of REGION_IDS.slice(0, 56)) if (id !== 'pru') s.regions[id] = { owner: 'ESP', troops: 1 };
    s.regions.rus.troops = 90;
    setRelation(s, 'R', 'ESP', 'ally');
    expect(allyAnswer(s, 'PRU', 'R')).toMatchObject({ yes: false, why: expect.stringContaining('слишком велик') });
  });

  it('по сети побеждает союз людей: перечислены все', () => {
    let s = europe(['R', 'GBR', 'RUS']);
    give(s, 'GBR', ['gbr', 'wsx']);
    give(s, 'RUS', ['rus']);
    setRelation(s, 'R', 'GBR', 'ally');
    setRelation(s, 'R', 'RUS', 'ally');
    expect(europeWon(s)).toBe(false); // Британия и Россия между собой не союзники
    s = play(s, { type: 'endTurn' }, { type: 'ally', side: 'RUS' });
    s = play(s, { type: 'answer', offer: s.offers[0].id, accept: true });
    expect(s).toMatchObject({ over: true, winner: 'GBR', winners: ['R', 'GBR', 'RUS'] });
  });
});

describe('предложения живому игроку', () => {
  const duel = () => newGame(5, 'europe', ['R', 'RUS']);
  it('ждёт ответа и принимается не в свой ход', () => {
    const s = play(duel(), { type: 'peace', side: 'RUS' });
    expect(atWar(s, 'R', 'RUS')).toBe(true);
    expect(s.offers).toMatchObject([{ kind: 'peace', from: 'R', to: 'RUS' }]);
    expect(play(s, { type: 'peace', side: 'RUS' }).offers).toHaveLength(1);
    const yes = play(s, { type: 'answer', offer: s.offers[0].id, accept: true });
    expect([relation(yes, 'R', 'RUS'), yes.offers.length, me(yes)]).toEqual(['peace', 0, 'R']);
    const no = play(s, { type: 'answer', offer: s.offers[0].id, accept: false });
    expect([relation(no, 'R', 'RUS'), no.offers.length]).toEqual(['war', 0]);
    expect(forbidden(no, 'peace', 'R', 'RUS')).toContain('Отказ');
  });

  it('сгорает через полный круг и когда отношения изменились', () => {
    const s = play(duel(), { type: 'peace', side: 'RUS' });
    expect(play(s, { type: 'endTurn' }).offers).toHaveLength(1);
    expect(play(s, { type: 'endTurn' }, { type: 'endTurn' }).offers).toHaveLength(0);
    const changed = structuredClone(s);
    setRelation(changed, 'R', 'RUS', 'peace');
    expect(changed.offers).toHaveLength(0);
  });
});

describe('старые партии и Египет', () => {
  const old = (players?: FactionId[]) => {
    const s = structuredClone(newGame(1, 'europe', players)) as Partial<GameState>;
    for (const key of ['relations', 'truces', 'offers', 'nextOfferId', 'refusals'] as const) delete s[key];
    return JSON.parse(JSON.stringify(s)) as GameState;
  };
  it('сохранение без отношений: Роман воюет со всеми и играет дальше', () => {
    let s = migrate(old());
    expect(livingSides(s).every((x) => x === 'R' || atWar(s, 'R', x))).toBe(true);
    s.regions.gui.troops = 90;
    s = march(s, 'gui', 'ocs');
    expect(s.regions.ocs.owner).toBe('R');
    for (let i = 0; i < 8; i++) s = play(s, { type: 'endTurn' });
    expect(s.turn).toBe(9);
    expect(migrate(s)).toEqual(s);
  });

  it('комната без отношений: люди воюют и друг с другом', () => {
    const s = migrate(old(['R', 'GBR', 'RUS']));
    expect(atWar(s, 'GBR', 'RUS') && atWar(s, 'GBR', 'DEN') && atWar(s, 'R', 'GBR')).toBe(true);
    expect(relation(s, 'AUT', 'PRU')).toBe('peace');
  });

  it('в Египте дипломатии нет', () => {
    const s = newGame(1, 'egypt');
    expect(atWar(s, 'R', 'OTT')).toBe(true);
    for (const type of ['declare', 'peace', 'ally', 'break'] as const) {
      expect(forbidden(s, type, 'R', 'OTT')).toBeTruthy();
      expect(play(s, { type, side: 'OTT' }).relations).toEqual({});
    }
  });
});
