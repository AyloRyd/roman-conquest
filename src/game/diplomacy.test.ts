import { describe, expect, it } from 'vitest';
import { BALANCE, REGION_IDS, STATES } from './data';
import { allied, allyAnswer, atWar, defence, europeWon, forbidden, landsOf, livingSides, passageAnswer, peaceAnswer, relation, setRelation, sideOf, truceLeft, warCamps } from './diplomacy';
import { assault, marchSize, me, migrate, newGame, ownedBy, reduce, routes } from './engine';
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
    expect(march(s, 'gui', 'nav').regions.nav.owner).toBe('ESP');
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
    give(lands, 'R', ['boh', 'mor', 'hun', 'zad', 'zat', 'ban', 'svk', 'ven', 'tir'], 1);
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
    for (let seed = 1; seed <= 10; seed++) {
      let s = clear(newGame(seed));
      setRelation(s, 'R', 'AUT', 'war');
      give(s, 'AUT', ['sil'], 1);
      s.regions.fra.troops = 300;
      s.regions.ppl.troops = 90;
      s = play(s, { type: 'ally', side: 'PRU' });
      expect(atWar(s, 'PRU', 'AUT')).toBe(true);
      for (let i = 0; i < 12; i++) s = play(s, { type: 'endTurn' });
      // какую австрийскую землю бить, Пруссия выбирает сама
      expect(texts(s), `партия ${seed}`).toMatch(/Пруссия: .*(Австрия|«Австрия»)|освобождена \(Пруссия\)/);
    }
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
    give(s, 'AUT', ['bav', 'aug', 'obp', 'frk'], 1);
    give(s, 'R', ['wur'], 60);
    expect(landsOf(s, 'BAV')).toEqual([]);
    const after = march(s, 'wur', 'aug');
    expect(after.regions.aug).toEqual({ owner: 'NEU', troops: 1 });
    expect(sideOf(after, 'aug')).toBe('BAV');
    expect(after.regions.wur.troops).toBeGreaterThan(50);
    // вернувшиеся больше не ходят: свободен только отряд, который и не выходил
    expect(marchSize(after, 'wur')).toBe(1);
    expect(texts(after)).toContain('«Аугсбург» освобождена');
  });

  it('без союза с законным хозяином землю получает победитель', () => {
    const s = newGame(1);
    give(s, 'AUT', ['aug'], 1);
    give(s, 'R', ['wur'], 60);
    setRelation(s, 'R', 'BAV', 'peace');
    expect(march(s, 'wur', 'aug').regions.aug.owner).toBe('R');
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
    expect(texts(s)).toContain('освобождена (Россия)');
  });

  it('выбывший игрок возвращается в игру, когда союзник освободил его землю', () => {
    let s = newGame(1, 'europe', ['R', 'AUT', 'ESP']);
    for (const id of STATES.ESP.parts) s.regions[id] = { owner: 'AUT', troops: 1 };
    s.out = ['ESP'];
    s.regions.gui.troops = 60;
    s = march(s, 'gui', 'nav');
    expect(s.regions.nav).toEqual({ owner: 'ESP', troops: 1 });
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
    give(s, 'R', ['mid'], 90);
    setRelation(s, 'R', 'GBR', 'war');
    expect(march(s, 'mid', 'gbr').over).toBe(false);
    setRelation(s, 'R', 'ESP', 'ally');
    expect(march(s, 'mid', 'gbr')).toMatchObject({ over: true, dialog: 'victory', winners: ['R'] });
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
    for (const id of REGION_IDS.slice(0, REGION_IDS.length / 2)) if (id !== 'pru') s.regions[id] = { owner: 'ESP', troops: 1 };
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
    s = march(s, 'gui', 'nav');
    expect(s.regions.nav.owner).toBe('R');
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

describe('право прохода', () => {
  it('союзник пропускает сам: из Гиени через Испанию в Португалию', () => {
    const s = newGame(1);
    setRelation(s, 'R', 'POR', 'war');
    s.regions.gui.troops = 90;
    expect(routes(s, 'gui').get('opo')).toHaveLength(3);
    expect(march(s, 'gui', 'opo').regions.opo.owner).toBe('R');
    expect(march(s, 'gui', 'nav').regions.nav.owner).toBe('ESP');
    // мирная земля за союзником — не цель
    setRelation(s, 'R', 'POR', 'peace');
    expect(routes(s, 'gui').has('opo')).toBe(false);
  });

  it('дальше положенного числа чужих провинций не пройти', () => {
    const s = newGame(1);
    for (const id of REGION_IDS) for (const path of routes(s, id).values()) expect(path.length).toBeLessThanOrEqual(BALANCE.passageSteps);
  });

  it('у нейтральной страны проход просят отдельно, союза и войн он не создаёт', () => {
    let s = newGame(1);
    s.regions.lyo.troops = 90;
    s.regions.tir.troops = 1;
    expect(routes(s, 'lyo').has('tir')).toBe(false);
    s = play(s, { type: 'passage', side: 'SWI' });
    expect(relation(s, 'R', 'SWI')).toBe('peace');
    expect(atWar(s, 'SWI', 'AUT')).toBe(false);
    expect(routes(s, 'lyo').get('tir')).toEqual(['swi']);
    // право одностороннее
    expect(routes(s, 'tir').has('lyo')).toBe(false);
    s = march(s, 'lyo', 'tir');
    expect([s.regions.tir.owner, s.regions.swi.owner]).toEqual(['R', 'NEU']);
    // война закрывает проход, мир его не возвращает
    s = play(s, { type: 'declare', side: 'SWI' });
    expect(s.passages).toEqual([]);
  });

  it('отказывает друг врага, обиженный и тот, кто сильнее', () => {
    const s = newGame(1);
    expect(passageAnswer(s, 'SWI', 'R').yes).toBe(true);
    s.regions.swi.troops = 500;
    expect(passageAnswer(s, 'SWI', 'R').why).toContain('слабее');
    setRelation(s, 'DEN', 'GBR', 'ally');
    expect(passageAnswer(s, 'DEN', 'R').why).toContain('Британия');
    s.regions.rom.owner = 'R';
    s.regions.ppl.owner = 'R';
    expect(passageAnswer(s, 'PRU', 'R').why).toContain('наши земли');
    const no = play(s, { type: 'passage', side: 'DEN' });
    expect(no.passages).toEqual([]);
    expect(forbidden(no, 'passage', 'R', 'DEN')).toContain('Отказ (проход)');
  });

  it('живой игрок сам решает, пускать ли, и может закрыть проход', () => {
    let s = newGame(5, 'europe', ['R', 'PRU']);
    s = play(s, { type: 'passage', side: 'PRU' });
    s = play(s, { type: 'answer', offer: s.offers[0].id, accept: true });
    expect(s.passages).toEqual(['R>PRU']);
    s = play(s, { type: 'endTurn' }, { type: 'close', side: 'R' });
    expect([s.passages, relation(s, 'R', 'PRU')]).toEqual([[], 'peace']);
  });

  it('компьютер бьёт врага через земли союзника', () => {
    let s = clear(newGame(1));
    setRelation(s, 'RUS', 'AUT', 'ally');
    setRelation(s, 'RUS', 'R', 'war');
    give(s, 'R', ['hun'], 1);
    s.regions.ukr.troops = 90;
    for (let i = 0; i < 8 && s.regions.hun.owner === 'R'; i++) s = play(s, { type: 'endTurn' });
    expect(s.regions.hun.owner).toBe('AUT');
  });

  it('сохранение первых дней дипломатии, без проходов, загружается', () => {
    const s = structuredClone(newGame(1)) as Partial<GameState>;
    delete s.passages;
    delete s.aside;
    const after = migrate(s as GameState);
    expect(after).toMatchObject({ passages: [], aside: [] });
    expect(atWar(after, 'R', 'GBR') && !after.classic).toBe(true);
  });
});

describe('общая атака', () => {
  const ready = () => {
    const s = newGame(1);
    for (const id of ['lyo', 'als', 'frc', 'pie'] as RegionId[]) s.regions[id].troops = 11;
    s.regions.ita.troops = 1;
    s.regions.swi.troops = 20;
    s.regions.pfz.troops = 1; // достала бы через союзный Баден
    setRelation(s, 'R', 'SWI', 'war');
    return play(s, { type: 'mode', mode: 'march' }, tap('swi'));
  };

  it('вместе берут землю, которую по одному не взять', () => {
    const s = ready();
    expect(assault(s)?.from.sort()).toEqual(['als', 'frc', 'lyo', 'pie']);
    expect(march(ready(), 'lyo', 'swi').regions.swi.owner).toBe('NEU');
    const after = play(s, { type: 'assault' });
    expect(after.regions.swi.owner).toBe('R');
    expect(after.regions.swi.troops).toBeLessThanOrEqual(40);
    for (const id of ['lyo', 'als', 'frc', 'pie'] as RegionId[]) expect(after.regions[id].troops).toBe(1);
    expect(marchSize(after, 'swi')).toBe(0);
  });

  it('землю можно оставить в стороне, выбор сбрасывается для новой цели', () => {
    let s = play(ready(), { type: 'aside', region: 'pie' });
    expect(assault(s)?.from).not.toContain('pie');
    expect(play(s, { type: 'assault' }).regions.pie.troops).toBe(11);
    expect(assault(play(s, tap('swi')))?.from).toContain('pie');
    for (const region of ['lyo', 'als', 'frc'] as RegionId[]) s = play(s, { type: 'aside', region });
    expect(play(s, { type: 'assault' }).regions).toEqual(s.regions);
  });

  it('после поражения уцелевшие расходятся по домам и отдыхают', () => {
    const s = ready();
    s.regions.swi.troops = 500;
    const after = play(s, { type: 'assault' });
    const home = (['lyo', 'als', 'frc', 'pie'] as RegionId[]).map((id) => after.regions[id].troops - 1);
    expect(home).toEqual([2, 2, 2, 2]);
    expect(marchSize(after, 'lyo')).toBe(1);
  });

  it('без войны и в «Наборе» общей атаки нет', () => {
    const s = play(newGame(1), { type: 'mode', mode: 'march' }, tap('swi'));
    expect(assault(s)).toBeNull();
    expect(play(s, { type: 'assault' }).regions).toEqual(s.regions);
    expect(assault(play(ready(), { type: 'mode', mode: 'deploy' }, tap('swi')))).toBeNull();
  });
});

describe('армия в земле союзника', () => {
  /** Роман ставит в Баварию 40 отрядов, рядом Австрия. */
  const helped = () => {
    const s = newGame(1);
    s.regions.pfz.troops = 41;
    s.regions.bav.troops = 10;
    return march(s, 'pfz', 'bav');
  };

  it('встаёт в гости: хозяин прежний, войска складываются в обороне', () => {
    const s = helped();
    expect([s.regions.bav, s.guests.bav, s.regions.pfz.troops]).toEqual([{ owner: 'NEU', troops: 10 }, { R: 40 }, 1]);
    expect(defence(s, 'bav', 'AUT')).toBe(50);
    expect(marchSize(s, 'bav')).toBe(0); // только пришли
  });

  it('к нейтральной стране с правом прохода встать нельзя', () => {
    const s = play(newGame(1), { type: 'passage', side: 'SWI' });
    s.regions.lyo.troops = 20;
    expect(march(s, 'lyo', 'swi').guests).toEqual({});
  });

  it('вместе отбивают атаку, которую хозяин один не выдержал бы; потери делятся', () => {
    const duel = (withHelp: boolean) => {
      let s = newGame(1, 'europe', ['R', 'AUT']);
      s.regions.bav.troops = 10;
      s.regions.aut.troops = 31;
      if (withHelp) s.guests = { bav: { R: 40 } };
      s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('aut'), tap('bav'));
      return s;
    };
    expect(duel(false).regions.bav.owner).toBe('AUT');
    const s = duel(true);
    expect(sideOf(s, 'bav')).toBe('BAV');
    expect(s.regions.bav.troops).toBeLessThan(10);
    expect(s.guests.bav!.R).toBeLessThan(40);
    expect(s.guests.bav!.R! / s.regions.bav.troops).toBeCloseTo(4, 0);
  });

  it('земля пала — гости разбиты вместе с хозяином', () => {
    let s = newGame(1, 'europe', ['R', 'AUT']);
    s.guests = { bav: { R: 5 } };
    s.regions.aut.troops = 200;
    s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('aut'), tap('bav'));
    expect([s.regions.bav.owner, s.guests]).toEqual(['AUT', {}]);
  });

  it('из гостей можно атаковать всеми, вернуться домой и ударить вместе', () => {
    let s = helped();
    s.arrived = [];
    s.regions.boh = { owner: 'AUT', troops: 1 };
    const won = march(s, 'bav', 'boh');
    expect([won.regions.boh.owner, won.regions.bav.troops, won.guests]).toEqual(['R', 10, {}]);
    const back = march(s, 'bav', 'pfz');
    expect([back.guests, back.regions.pfz.troops]).toEqual([{}, s.regions.pfz.troops + 40]);
    s = play(s, { type: 'mode', mode: 'march' }, tap('boh'));
    expect(assault(s)?.from).toContain('bav');
  });

  it('союз разорван — армия уходит домой, ничего не теряется', () => {
    const s = helped();
    const after = play(s, { type: 'break', side: 'BAV' });
    expect(after.guests).toEqual({});
    expect(after.regions.fra.troops).toBe(s.regions.fra.troops + 40);
  });

  it('гость, который с нападающим в мире, не бьётся, а уходит', () => {
    let s = newGame(1, 'europe', ['R', 'AUT']);
    s.guests = { bav: { R: 40 } };
    setRelation(s, 'R', 'AUT', 'peace');
    s.regions.aut.troops = 60;
    s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('aut'), tap('bav'));
    expect(s.regions.bav.owner).toBe('AUT');
    expect(s.guests).toEqual({});
    expect(s.regions.fra.troops).toBeGreaterThanOrEqual(46);
  });

  it('компьютерный союзник сам приходит на помощь', () => {
    let s = clear(newGame(1));
    setRelation(s, 'RUS', 'AUT', 'ally');
    setRelation(s, 'AUT', 'R', 'war');
    setRelation(s, 'RUS', 'R', 'war');
    give(s, 'R', ['tir'], 20);
    s = play(s, { type: 'endTurn' }, { type: 'endTurn' }, { type: 'endTurn' });
    expect(Object.values(s.guests).some((g) => g.RUS)).toBe(true);
  });

  it('войска нигде не пропадают и не уходят в минус за долгую партию', () => {
    let s = newGame(9);
    for (let i = 0; i < 40 && !s.over; i++) {
      s = play(s, { type: 'closeDialog' }, { type: 'endTurn' });
      for (const id of REGION_IDS) {
        expect(s.regions[id].troops, id).toBeGreaterThan(0);
        for (const [f, n] of Object.entries(s.guests[id] ?? {})) {
          expect(n).toBeGreaterThan(0);
          expect(allied(s, f, sideOf(s, id))).toBe(true);
        }
      }
    }
  });
});
