import { describe, expect, it } from 'vitest';
import { BALANCE, NEIGHBORS, PLAYABLE, REGION_IDS, STATES } from './data';
import { allied, allyAnswer, atWar, bloc, canPass, claims, defence, europeWon, forbidden, heir, landsOf, livingSides, occupied, passageAnswer, peaceAnswer, relation, setRelation, sideOf, termsAnswer, troopsOf, truceLeft, validGive, welcome, warCamps } from './diplomacy';
import { assault, draftCap, fallback, marchSize, me, migrate, ownedBy, party, recruitsOf, reduce, routes, stands } from './engine';
import { newGame } from './testing';
import { noticeText, warsOn } from '../components/Toast';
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

describe('старт 1803 года', () => {
  it('Аугсбург у Линдау отделяет Австрию от Бадена и Швабии и выходит к Швейцарии', () => {
    expect(NEIGHBORS.aug).toEqual(expect.arrayContaining(['zur', 'fbg', 'osw', 'tir']));
    for (const id of NEIGHBORS.bad.concat(NEIGHBORS.osw)) expect(sideOf(newGame(1), id), id).not.toBe('AUT');
  });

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
  it('кому объявили войну, тот получает письмо, а сам нападающий — нет', () => {
    let s = newGame(1, 'europe', ['R', 'PRU']);
    s = play(s, { type: 'endTurn' });
    expect(me(s)).toBe('PRU');
    s = play(s, { type: 'declare', side: 'R' });
    const [war] = warsOn(s.notice, 'R');
    expect(war).toMatchObject({ attacked: true });
    expect(war.foes).toContain('PRU');
    expect(war.text).toContain('Объявлена война');
    // союзника Романа втянуло вместе с ним, а сам нападающий всё знает и так
    expect(warsOn(s.notice, 'ESP')[0]?.foes).toContain('PRU');
    expect(warsOn(s.notice, 'PRU')).toEqual([]);
    expect(warsOn(s.notice, 'OTT')).toEqual([]);
    // в строке уведомлений эта новость не повторяется
    expect(noticeText(s.notice, 'R')).toBeNull();
    expect(noticeText(s.notice, 'PRU')).toContain('Объявлена война');
  });

  it('о коалиции против игрока тоже приходит письмо', () => {
    let s = newGame(3);
    let letters = 0;
    for (let turn = 0; turn < 30 && !s.over && !letters; turn++) {
      const before = s.coalitions;
      s = play(s, { type: 'endTurn' });
      if (s.coalitions > before) letters = warsOn(s.notice, 'R').filter((w) => w.attacked && w.text.includes('коалиция')).length;
    }
    expect(letters).toBe(1);
  });

  it('без войны армия не идёт, а карточка показывает землю; после объявления — в тот же ход', () => {
    let s = newGame(1);
    s.regions.frc.troops = 90;
    s = march(s, 'frc', 'swi');
    expect(s.regions.swi.owner).toBe('NEU');
    expect(s.regions.frc.troops).toBe(90);
    expect([s.selected, s.viewed]).toEqual(['frc', 'swi']);
    expect(s.notice?.text).toContain('объяви войну');
    s = play(s, { type: 'declare', side: 'SWI' });
    expect(atWar(s, 'R', 'SWI')).toBe(true);
    expect(relation(s, 'R', 'DEN')).toBe('peace');
    expect(play(s, tap('swi')).regions.swi.owner).toBe('R');
  });

  it('на союзника не напасть и войну не объявить, пока союз не разорван', () => {
    let s = newGame(1);
    s.regions.gsc.troops = 90;
    expect(march(s, 'gsc', 'nav').regions.nav.owner).toBe('ESP');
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
    give(lands, 'R', ['boh', 'mor', 'hun', 'zad', 'zat', 'uzh', 'suc', 'ban', 'svk', 'ven', 'ist', 'tir', 'apo'], 1);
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

  it('компьютер набирает в провинции за ход не больше, чем даёт население', () => {
    const s = clear(newGame(1));
    // у России с врагом одна граница, в Орлеане, и все рекруты хотят туда; дорога домой — через союзную Австрию
    const home = ownedBy(s, 'RUS');
    for (const id of REGION_IDS) if (!home.includes(id)) s.regions[id] = { owner: 'AUT', troops: 9 };
    s.regions.fra = { owner: 'R', troops: 900 };
    s.regions.orl = { owner: 'RUS', troops: 0 };
    setRelation(s, 'RUS', 'AUT', 'ally');
    setRelation(s, 'R', 'RUS', 'war');
    s.carry = { RUS: 20 }; // людей больше, чем даст одна земля
    expect(recruitsOf(s, 'RUS') + 20).toBeGreaterThan(draftCap('orl'));
    expect(play(s, { type: 'endTurn' }).regions.orl.troops).toBe(draftCap('orl'));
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
    // примерно в одной партии из ста он за год так и не решается
    for (let seed = 11; seed <= 20; seed++) {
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
  it('Роман возвращает Баварии её землю: своих войск у хозяина нет, а вся армия осталась там в гостях', () => {
    const s = newGame(1);
    give(s, 'AUT', ['bav', 'aug', 'obp', 'frk'], 1);
    give(s, 'R', ['wur'], 60);
    expect(landsOf(s, 'BAV')).toEqual([]);
    const after = march(s, 'wur', 'aug');
    expect(after.regions.aug).toEqual({ owner: 'NEU', troops: 0 });
    expect(sideOf(after, 'aug')).toBe('BAV');
    expect(after.guests.aug!.R).toBeGreaterThan(50);
    expect(after.regions.wur.troops).toBe(0);
    expect(marchSize(after, 'aug')).toBe(0); // только пришли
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
    s.regions.gsc.troops = 60;
    s = march(s, 'gsc', 'nav');
    expect(s.regions.nav).toEqual({ owner: 'ESP', troops: 0 });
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

  it('встречное предложение о том же — согласие обоих, но не когда есть требования', () => {
    const s = play(duel(), { type: 'peace', side: 'RUS' }, { type: 'endTurn' });
    expect(me(s)).toBe('RUS');
    const both = play(s, { type: 'peace', side: 'R' });
    expect([relation(both, 'R', 'RUS'), both.offers.length]).toEqual(['peace', 0]);
    const asks = play(s, { type: 'peace', side: 'R', demand: ['rhl'] });
    expect([relation(asks, 'R', 'RUS'), asks.offers.length, asks.regions.rhl.owner]).toEqual(['war', 2, 'R']);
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
    s.regions.gsc.troops = 90;
    s = march(s, 'gsc', 'nav');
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
  /** Проходы, которые касаются Романа: немецкие земли с начала партии открыты Пруссии и Австрии. */
  const mine = (s: GameState) => s.passages.filter((p) => p.split('>').includes('R'));

  it('союзник пускает к себе, а напасть на Порту можно уже из его земли, следующим ходом', () => {
    const s = newGame(1);
    setRelation(s, 'R', 'POR', 'war');
    s.regions.gsc.troops = 90;
    give(s, 'R', ['ocs'], 90);
    expect(routes(s, 'ocs').has('opo')).toBe(false);
    const there = march(s, 'ocs', 'leo');
    expect([there.regions.leo.owner, there.guests.leo]).toEqual(['ESP', { R: 90 }]);
    expect(march({ ...there, tired: {} }, 'leo', 'opo').regions.opo.owner).toBe('R');
    expect(march(s, 'gsc', 'nav').regions.nav.owner).toBe('ESP');
    // мирная земля рядом с армией — не цель
    setRelation(there, 'R', 'POR', 'peace');
    expect(march({ ...there, tired: {} }, 'leo', 'opo').regions.opo.owner).toBe('POR');
  });

  it('насквозь армия проходит только одну провинцию, и только свою', () => {
    const s = newGame(1);
    for (const id of REGION_IDS) for (const path of routes(s, id).values()) expect(path.length).toBeLessThanOrEqual(BALANCE.passageSteps);
    expect(BALANCE.passageSteps).toBe(1);
    for (const id of REGION_IDS) for (const [through] of routes(s, id).values()) if (through) expect(s.regions[through].owner).toBe(s.regions[id].owner);
    // из Тироля в Верхний Пфальц — через свой Линц, а не через союзную Баварию
    setRelation(s, 'AUT', 'BAV', 'ally');
    expect([routes(s, 'slz').get('bav'), routes(s, 'slz').get('obp')]).toEqual([[], ['oen']]);
    // за союзным Аугсбургом — Вюртемберг: туда за ход не дойти, а через занятый в войне можно
    setRelation(s, 'AUT', 'WUR', 'ally');
    expect(routes(s, 'tir').has('wur')).toBe(false);
    const taken = structuredClone(s);
    taken.regions.aug.owner = 'AUT';
    expect(routes(taken, 'tir').get('wur')).toEqual(['aug']);
    expect(routes(s, 'slz').get('boh')).toEqual(['oen']); // только через свою Австрию
    expect(routes(s, 'als').has('aut')).toBe(false);
    // по своим землям — к себе через одну, но не в атаку
    expect([...routes(s, 'fra')].some(([id, path]) => path.length === 1 && s.regions[id].owner === 'R')).toBe(true);
    setRelation(s, 'R', 'BAD', 'war');
    expect([routes(s, 'als').has('bad'), routes(s, 'shm').has('bad')]).toEqual([true, false]);
  });

  it('через занятую землю проскочить можно, только если она граничит со своей незанятой', () => {
    const s = newGame(1);
    give(s, 'R', ['ven', 'slv', 'bol']);
    // Парма граничит с Генуей: из Генуи через неё — в Мантую, а в Венецию уже не успеть
    expect(routes(s, 'gen').get('mtu')).toEqual(['prm']);
    expect(routes(s, 'gen').has('ven')).toBe(false);
    // Венеция от своей земли уже далеко: из Мантуи через неё в Крайну не пройти, только по одной
    expect(routes(s, 'mtu').get('ven')).toEqual([]);
    expect(routes(s, 'mtu').has('slv')).toBe(false);
    expect(routes(s, 'ven').get('slv')).toEqual([]);
  });

  it('у нейтральной страны проход просят отдельно, союза и войн он не создаёт', () => {
    let s = newGame(1);
    s.regions.frc.troops = 90;
    s.regions.tir.troops = 1;
    expect(march(s, 'frc', 'swi').guests).toEqual({});
    s = play(s, { type: 'passage', side: 'SWI' });
    expect(relation(s, 'R', 'SWI')).toBe('peace');
    expect(atWar(s, 'SWI', 'AUT')).toBe(false);
    // за один ход — только в саму Швейцарию, дальше по одной земле за ход — до самого Тироля
    expect(routes(s, 'frc').has('tir')).toBe(false);
    s = march(s, 'frc', 'swi');
    expect([s.regions.swi.owner, s.guests.swi]).toEqual(['NEU', { R: 90 }]);
    s = march({ ...s, tired: {} }, 'swi', 'zur');
    s = march({ ...s, tired: {} }, 'zur', 'tir');
    expect([s.regions.tir.owner, s.regions.swi.owner]).toEqual(['R', 'NEU']);
    // война закрывает проход, мир его не возвращает
    s = play(s, { type: 'declare', side: 'SWI' });
    expect(mine(s)).toEqual([]);
  });

  it('немецкие земли вне союза с Францией с начала партии пропускают Пруссию и Австрию', () => {
    const s = newGame(1);
    for (const guest of ['PRU', 'AUT']) {
      for (const host of ['HAN', 'MEC', 'WES', 'THU', 'SAX']) expect(canPass(s, guest, host), `${guest} ${host}`).toBe(true);
      for (const host of ['BAV', 'WUR', 'BAD', 'SWI']) expect(canPass(s, guest, host), `${guest} ${host}`).toBe(false);
    }
    expect(canPass(s, 'R', 'SAX')).toBe(false);
    setRelation(s, 'PRU', 'SAX', 'war');
    expect([canPass(s, 'PRU', 'SAX'), canPass(s, 'AUT', 'SAX')]).toEqual([false, true]);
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
    expect(mine(no)).toEqual([]);
    expect(forbidden(no, 'passage', 'R', 'DEN')).toContain('Отказ (проход)');
  });

  it('живой игрок сам решает, пускать ли, и может закрыть проход', () => {
    let s = newGame(5, 'europe', ['R', 'PRU']);
    s = play(s, { type: 'passage', side: 'PRU' });
    s = play(s, { type: 'answer', offer: s.offers[0].id, accept: true });
    expect(mine(s)).toEqual(['R>PRU']);
    s = play(s, { type: 'endTurn' }, { type: 'close', side: 'R' });
    expect([mine(s), relation(s, 'R', 'PRU')]).toEqual([[], 'peace']);
  });

  it('компьютер бьёт врага через земли союзника', () => {
    let s = clear(newGame(5));
    setRelation(s, 'RUS', 'AUT', 'ally');
    setRelation(s, 'RUS', 'R', 'war');
    give(s, 'R', ['zat'], 1);
    s.regions.pod.troops = 90;
    for (let i = 0; i < 16 && s.regions.zat.owner === 'R'; i++) s = play(s, { type: 'endTurn' });
    expect(s.regions.zat.owner).toBe('AUT');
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
    for (const id of ['gva', 'svy', 'frc', 'pie'] as RegionId[]) s.regions[id] = { owner: 'R', troops: 11 };
    s.regions.swi.troops = 20;
    s.regions.pfz.troops = 0; // достала бы через союзный Баден
    setRelation(s, 'R', 'SWI', 'war');
    return play(s, { type: 'mode', mode: 'march' }, tap('swi'));
  };

  it('вместе берут землю, которую по одному не взять', () => {
    const s = ready();
    expect(assault(s)?.from.sort()).toEqual(['frc', 'gva', 'pie', 'svy']);
    expect(march(ready(), 'gva', 'swi').regions.swi.owner).toBe('NEU');
    const after = play(s, { type: 'assault' });
    expect(after.regions.swi.owner).toBe('R');
    expect(after.regions.swi.troops).toBeLessThanOrEqual(40);
    for (const id of ['gva', 'svy', 'frc', 'pie'] as RegionId[]) expect(after.regions[id].troops).toBe(0);
    expect(marchSize(after, 'swi')).toBe(0);
  });

  it('землю можно оставить в стороне, выбор сбрасывается для новой цели', () => {
    let s = play(ready(), { type: 'aside', region: 'pie' });
    expect(assault(s)?.from).not.toContain('pie');
    expect(play(s, { type: 'assault' }).regions.pie.troops).toBe(11);
    expect(assault(play(s, tap('swi')))?.from).toContain('pie');
    for (const region of ['gva', 'svy', 'frc'] as RegionId[]) s = play(s, { type: 'aside', region });
    expect(play(s, { type: 'assault' }).regions).toEqual(s.regions);
  });

  it('подкрепление к армии у союзника отдыхает, а те, кто там уже стоял, идут дальше', () => {
    const start = newGame(1);
    start.guests = { frk: { R: 11 } };
    give(start, 'R', ['hes'], 5);
    const s = march(start, 'hes', 'frk');
    expect([s.guests.frk, marchSize(s, 'frk')]).toEqual([{ R: 16 }, 11]);
    const moved = play(s, tap('frk'), tap('wur'));
    expect([moved.guests.frk, moved.guests.wur]).toEqual([{ R: 5 }, { R: 11 }]);
    // остались только пришедшие: до следующего хода они стоят, и игра говорит почему
    const stuck = play(moved, tap('frk'));
    expect([stuck.selected, stuck.viewed]).toEqual([null, 'frk']);
    expect(stuck.notice?.text).toMatch(/на следующем/);
    expect(marchSize(play(moved, { type: 'endTurn' }), 'frk')).toBeGreaterThan(0);
  });

  it('после поражения уцелевшие расходятся по домам и отдыхают', () => {
    const s = ready();
    s.regions.swi.troops = 500;
    const after = play(s, { type: 'assault' });
    const home = (['gva', 'svy', 'frc', 'pie'] as RegionId[]).map((id) => after.regions[id].troops);
    // отошли: из 44 отрядов уцелела половина
    expect(home.reduce((a, b) => a + b)).toBe(44 * BALANCE.attackSaved);
    expect(Math.max(...home) - Math.min(...home)).toBeLessThanOrEqual(1);
    expect(marchSize(after, 'gva')).toBe(0);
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
    give(s, 'R', ['tir'], 40);
    s.regions.bav.troops = 10;
    return march(s, 'tir', 'bav');
  };

  it('встаёт в гости: хозяин прежний, войска складываются в обороне', () => {
    const s = helped();
    expect([s.regions.bav, s.guests.bav, s.regions.tir.troops]).toEqual([{ owner: 'NEU', troops: 10 }, { R: 40 }, 0]);
    expect(defence(s, 'bav', 'AUT')).toBe(50);
    expect(marchSize(s, 'bav')).toBe(0); // только пришли
    expect(troopsOf(s, 'R')).toBe(troopsOf(newGame(1), 'R') + 40); // гости остаются в счёте своей державы
  });

  it('с правом прохода армия стоит в нейтральной земле, а с войной уходит домой', () => {
    let s = play(newGame(1), { type: 'passage', side: 'SWI' });
    s.regions.ita.troops = 20;
    s = march(s, 'ita', 'swi');
    expect(s.guests.swi).toEqual({ R: 20 });
    // хозяина с Австрией война не связывает, но мои войска от неё отобьются
    expect(defence(s, 'swi', 'AUT')).toBe(s.regions.swi.troops + 20);
    const all = troopsOf(s, 'R');
    s = play(s, { type: 'declare', side: 'SWI' });
    expect([s.guests, troopsOf(s, 'R')]).toEqual([{}, all]);
  });

  it('вместе отбивают атаку, которую хозяин один не выдержал бы; потери делятся', () => {
    const duel = (withHelp: boolean) => {
      let s = newGame(1, 'europe', ['R', 'AUT']);
      s.regions.bav.troops = 10;
      // на конце линии от Парижа гости бьются слабее: против 31 им везёт девять раз из десяти
      s.regions.inn.troops = 27;
      if (withHelp) s.guests = { bav: { R: 40 } };
      s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('inn'), tap('bav'));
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
    const fight = (guests: GameState['guests']) => {
      const s = newGame(1, 'europe', ['R', 'AUT']);
      s.guests = guests;
      s.regions.inn.troops = 200;
      return play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('inn'), tap('bav'));
    };
    const s = fight({ bav: { R: 5 } });
    expect([s.regions.bav.owner, s.guests]).toEqual(['AUT', {}]);
    // от разбитых гостей домой доходит та же доля, что и от хозяев
    expect(troopsOf(s, 'R')).toBe(troopsOf(fight({}), 'R') + Math.floor(5 * BALANCE.withdrawShare));
  });

  it('из гостей можно атаковать всеми, вернуться домой и ударить вместе', () => {
    let s = helped();
    Object.assign(s, { arrived: [], tired: {} }); // как в начале следующего хода
    s.regions.inn = { owner: 'AUT', troops: 1 };
    const won = march(s, 'bav', 'inn');
    expect([won.regions.inn.owner, won.regions.bav.troops, won.guests]).toEqual(['R', 10, {}]);
    const back = march(s, 'bav', 'tir');
    expect([back.guests, back.regions.tir.troops]).toEqual([{}, s.regions.tir.troops + 40]);
    s = play(s, { type: 'mode', mode: 'march' }, tap('inn'));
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
    s.regions.inn.troops = 60;
    s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('inn'), tap('bav'));
    expect(s.regions.bav.owner).toBe('AUT');
    expect(s.guests).toEqual({});
    expect(s.regions.fra.troops).toBeGreaterThanOrEqual(46);
  });

  it('компьютерный союзник сам приходит на помощь', () => {
    let s = clear(newGame(1));
    setRelation(s, 'RUS', 'AUT', 'ally');
    setRelation(s, 'AUT', 'R', 'war');
    setRelation(s, 'RUS', 'R', 'war');
    give(s, 'R', ['hun'], 20);
    for (let i = 0; i < 3; i++) {
      const next = play(s, { type: 'endTurn' });
      // армия переходит, а не удваивается: прибавились только рекруты, их доли копятся до целого отряда
      expect(troopsOf(next, 'RUS')).toBeLessThanOrEqual(troopsOf(s, 'RUS') + Math.ceil(recruitsOf(s, 'RUS')));
      s = next;
    }
    expect(Object.values(s.guests).some((g) => g.RUS)).toBe(true);
  });

  it('войска не берутся из ниоткуда и не уходят в минус за долгую партию', () => {
    let s = newGame(9);
    for (let i = 0; i < 40 && !s.over; i++) {
      const was = s;
      s = play(s, { type: 'closeDialog' }, { type: 'endTurn' });
      for (const f of PLAYABLE.europe) {
        if (f === 'R') continue;
        // земли за ход могли добавиться, а коалиция раз в несколько ходов даёт подкрепления
        const extra = was.turn % BALANCE.coalitionEvery ? 0 : 3 * BALANCE.coalitionTroops;
        expect(troopsOf(s, f), `${f}, ход ${was.turn}`).toBeLessThanOrEqual(troopsOf(was, f) + Math.ceil(Math.max(recruitsOf(was, f), recruitsOf(s, f))) + extra);
      }
      for (const id of REGION_IDS) {
        expect(s.regions[id].troops, id).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(s.regions[id].troops), id).toBe(true);
        for (const [f, n] of Object.entries(s.guests[id] ?? {})) {
          expect(n).toBeGreaterThan(0);
          // в гостях у союзника или у освобождённой страны, которая пускает
          expect(welcome(s, f as FactionId, sideOf(s, id))).toBe(true);
        }
      }
    }
  });
});

describe('приказ атаке: отойти или биться до конца', () => {
  /** Роман бьёт из Тироля по Зальцбургу, где стоит гарнизон; случай один и тот же. */
  const strike = (press: boolean, mine: number, garrison: number, stand = false) => {
    let s = clear(newGame(7, 'europe', ['R', 'AUT']));
    setRelation(s, 'AUT', 'R', 'war');
    give(s, 'R', ['tir'], mine);
    s.regions.slz.troops = garrison;
    if (stand) s.stand = { slz: 'AUT' };
    if (press) s = play(s, { type: 'press' });
    return march(s, 'tir', 'slz');
  };

  it('не взяли: отошедшие сохранили половину, бившиеся до конца погибли, но убили больше', () => {
    const [back, all] = [strike(false, 20, 60), strike(true, 20, 60)];
    expect([back.regions.slz.owner, all.regions.slz.owner]).toEqual(['AUT', 'AUT']);
    expect([back.regions.tir.troops, all.regions.tir.troops]).toEqual([20 * BALANCE.attackSaved, 0]);
    expect(all.regions.slz.troops).toBeLessThan(back.regions.slz.troops);
  });

  it('оборона с приказом отступать дрогнет перед натиском, а стоящих насмерть так не сломить', () => {
    // подбираем гарнизон, который обычную атаку ещё держит
    let garrison = 20;
    while (strike(false, 40, garrison).regions.slz.owner === 'R') garrison++;
    expect(strike(true, 40, garrison).regions.slz.owner).toBe('R');
    expect(strike(true, 40, garrison, true).regions.slz.owner).toBe('AUT');
  });

  it('приказ действует до конца хода, а в партиях до дипломатии его нет', () => {
    const s = play(newGame(1), { type: 'press' });
    expect(s.press).toBe(true);
    expect(play(s, { type: 'press' }).press).toBeUndefined();
    expect(play(s, { type: 'endTurn' }).press).toBeUndefined();
    expect(play({ ...newGame(1), classic: true }, { type: 'press' }).press).toBeUndefined();
  });
});

describe('мир с возвратом занятого', () => {
  it('занятые земли можно вернуть: солдаты уходят домой, а компьютер мирится охотнее', () => {
    const s = clear(newGame(1));
    setRelation(s, 'R', 'BAV', 'war');
    give(s, 'R', ['aug', 'tir'], 7);
    expect(occupied(s, 'R', 'BAV')).toEqual(['aug']);
    const all = troopsOf(s, 'R');
    expect(validGive(s, 'R', 'BAV', ['tir'])).toBe(false);
    s.regions.bav.troops = 1;
    const after = play(s, { type: 'peace', side: 'BAV', give: ['aug'] });
    expect(relation(after, 'R', 'BAV')).toBe('peace');
    expect(sideOf(after, 'aug')).toBe('BAV');
    expect(after.regions.tir.owner).toBe('R');
    expect(troopsOf(after, 'R')).toBe(all);
    expect(texts(after)).toContain('возвращает: Аугсбург');
  });

  it('возврат снижает нужный перевес сил, но слабого всё равно не послушают', () => {
    const s = clear(newGame(1));
    s.relations = {};
    setRelation(s, 'R', 'AUT', 'war');
    give(s, 'R', ['tir'], 1);
    const need = troopsOf(s, 'AUT') * BALANCE.peaceStrength;
    s.regions.fra.troops += Math.ceil(need * 0.95) - troopsOf(s, 'R');
    expect([termsAnswer(s, 'AUT', 'R', []).yes, termsAnswer(s, 'AUT', 'R', [], ['tir']).yes]).toEqual([false, true]);
    s.regions.fra.troops = 1;
    expect(termsAnswer(s, 'AUT', 'R', [], ['tir']).yes).toBe(false);
  });
});

describe('поход из нескольких провинций', () => {
  const ready = () => {
    const s = newGame(1);
    for (const id of ['gva', 'svy', 'frc', 'pie'] as RegionId[]) s.regions[id] = { owner: 'R', troops: 11 };
    s.regions.swi.troops = 20;
    setRelation(s, 'R', 'SWI', 'war');
    return play(s, { type: 'mode', mode: 'march' }, { type: 'party' });
  };

  it('отмечаешь свои земли, нажимаешь вражескую — бьют только отмеченные, вместе', () => {
    const s = play(ready(), tap('gva'), tap('svy'), tap('pie'), tap('frc'), tap('pie'));
    expect(party(s).from).toEqual(['gva', 'svy', 'frc']);
    expect(party(s).goals).toContain('swi');
    const after = play(s, tap('swi'));
    expect(after.regions.swi.owner).toBe('R');
    expect(['gva', 'svy', 'frc', 'pie'].map((id) => after.regions[id as RegionId].troops)).toEqual([0, 0, 0, 11]);
    expect(after.party).toEqual([]);
  });

  it('кто-то не достаёт — никто не выступает, игра говорит кто', () => {
    const s = play(ready(), tap('gva'), tap('fra'), tap('swi'));
    expect(s.regions.swi).toEqual({ owner: 'NEU', troops: 20 });
    expect(party(s).from).toEqual(['gva', 'fra']);
    expect(s.notice?.text).toContain('Париж');
  });

  it('переключатель берёт уже выбранную армию и выключается сам в новом ходу', () => {
    const s = play(ready(), { type: 'party' }, tap('gva'), { type: 'party' });
    expect([s.party, s.selected]).toEqual([['gva'], null]);
    expect(play(s, { type: 'mode', mode: 'deploy' }).party).toBeUndefined();
    expect(play(s, { type: 'endTurn' }).party).toBeUndefined();
  });
});

describe('отступить или стоять насмерть', () => {
  /** Австрия выбивает Романа из Тироля; рядом у него только Милан. */
  const fight = (stand: boolean) => {
    let s = clear(newGame(1, 'europe', ['R', 'AUT']));
    setRelation(s, 'AUT', 'R', 'war');
    give(s, 'R', ['tir'], 21);
    give(s, 'R', ['ita'], 1);
    s.regions.slz.troops = 200;
    if (stand) s = play(s, { type: 'stand', region: 'tir' });
    s = play(s, { type: 'endTurn' }, { type: 'mode', mode: 'march' }, tap('slz'), tap('tir'));
    expect(s.regions.tir.owner).toBe('AUT');
    return s;
  };

  it('по умолчанию половина разбитой армии уходит к соседям, а по приказу гибнет вся и бьётся дороже', () => {
    const [away, firm] = [fight(false), fight(true)];
    expect(away.regions.ita.troops).toBe(1 + Math.floor(21 * BALANCE.withdrawShare));
    expect(firm.regions.ita.troops).toBe(1);
    expect(firm.regions.tir.troops).toBeLessThan(away.regions.tir.troops);
    expect(firm.stand).toEqual({});
  });

  it('из окружения не уйти: переключатель не работает, стоят насмерть', () => {
    const s = clear(newGame(1));
    give(s, 'R', ['prg'], 9);
    expect([fallback(s, 'prg'), stands(s, 'prg')]).toEqual([null, true]);
    expect(play(s, { type: 'stand', region: 'prg' }).stand?.prg).toBeUndefined();
    give(s, 'R', ['boh'], 1);
    expect([fallback(s, 'prg'), stands(s, 'prg')]).toEqual(['boh', false]);
  });

  it('приказ меняют сколько угодно раз, но только своей земле; своих рядом нет — отходят к союзнику', () => {
    let s = clear(newGame(1));
    s = play(s, { type: 'stand', region: 'lyo' });
    expect(stands(s, 'lyo')).toBe(true);
    s = play(s, { type: 'stand', region: 'lyo' });
    expect(stands(s, 'lyo')).toBe(false);
    expect(play(s, { type: 'stand', region: 'boh' }).stand?.boh).toBeUndefined();
    give(s, 'R', ['prg'], 9);
    setRelation(s, 'R', 'AUT', 'ally');
    expect(fallback(s, 'prg')).toBe('boh');
  });

  it('враг отступает из провинций, а столицу держит до последнего', () => {
    const s = clear(newGame(1));
    expect([stands(s, 'boh'), stands(s, 'aut')]).toEqual([false, true]);
  });
});

it('из Исландии плывут в Гренландию, и больше к ней пути нет', () => {
  const s = newGame(1);
  expect([...routes(s, 'grl').keys()]).toEqual(['ice']);
  give(s, 'R', ['ice'], 20);
  setRelation(s, 'R', 'DEN', 'war');
  expect(march(s, 'ice', 'grl').landings).toMatchObject([{ owner: 'R', from: 'ice', to: 'grl' }]);
});

describe('восстановление нейтральной страны', () => {
  /** Роман захватил Швейцарию целиком, а Австрия её отбивает. */
  const taken = () => {
    const s = clear(newGame(1, 'europe', ['AUT', 'R']));
    s.current = s.players.indexOf('AUT');
    setRelation(s, 'AUT', 'R', 'war');
    setRelation(s, 'R', 'SWI', 'war');
    for (const id of landsOf(s, 'SWI')) s.regions[id] = { owner: 'R', troops: 1 };
    s.regions.tir.troops = 90;
    return s;
  };
  it('отбита меньше чем половина — земля под оккупацией освободителя, половина — страна возвращается и пускает его', () => {
    const s = taken();
    const swiss = ['swi', 'gva', 'bsl', 'zur', 'grb'] as RegionId[];
    expect(landsOf(s, 'SWI')).toEqual([]);
    let after = march(s, 'tir', 'zur');
    expect([after.regions.zur.owner, canPass(after, 'AUT', 'SWI')]).toEqual(['AUT', false]);
    after.regions.tir.troops = 40;
    after = march(after, 'tir', 'grb');
    expect(after.regions.grb.owner).toBe('AUT');
    expect(texts(after)).not.toContain('снова на карте');
    // третья из пяти: половина набрана
    const army = troopsOf(after, 'AUT');
    after = march({ ...after, tired: {}, arrived: [] }, 'zur', 'bsl');
    expect(landsOf(after, 'SWI').sort()).toEqual(['bsl', 'grb', 'zur']);
    expect(swiss.filter((id) => after.regions[id].owner === 'R').sort()).toEqual(['gva', 'swi']);
    expect([canPass(after, 'AUT', 'SWI'), relation(after, 'AUT', 'SWI'), atWar(after, 'R', 'SWI')]).toEqual([true, 'peace', true]);
    expect(after.guests.bsl!.AUT).toBeGreaterThan(0);
    expect(troopsOf(after, 'AUT')).toBeGreaterThan(army - 10);
    expect(texts(after)).toContain('страна снова на карте');
    // захватчику есть что терять: армия освободителя обороняет страну вместе с ней
    expect(defence(after, 'bsl', 'R')).toBe(after.guests.bsl!.AUT);
  });

  it('с кем страна сама воюет, тому она земли не вернёт; свой захват освобождением не считается', () => {
    const s = taken();
    setRelation(s, 'AUT', 'SWI', 'war');
    for (const id of ['grb', 'bsl'] as RegionId[]) Object.assign(s, { freed: { ...s.freed, [id]: 'AUT' } }).regions[id] = { owner: 'AUT', troops: 5 };
    expect(march(s, 'tir', 'zur').regions.zur.owner).toBe('AUT');
    // Базель и Граубюнден Австрия взяла не у захватчика — в счёт не идут
    const own = taken();
    for (const id of ['grb', 'bsl'] as RegionId[]) own.regions[id] = { owner: 'AUT', troops: 5 };
    expect(march(own, 'tir', 'zur').regions.zur.owner).toBe('AUT');
  });

  it('Итальянская республика занята Романом с начала партии, но с ним в мире: её земли достаются победителю', () => {
    const s = newGame(1, 'europe', ['AUT', 'R']);
    s.current = s.players.indexOf('AUT');
    expect([sideOf(s, 'mtu'), relation(s, 'R', 'CIS')]).toEqual(['R', 'peace']);
    s.regions.mtu.troops = 1;
    s.regions.ven.troops = 90;
    expect(march(s, 'ven', 'mtu').regions.mtu.owner).toBe('AUT');
  });
});

describe('мир со всем альянсом', () => {
  const foes = ['GBR', 'AUT', 'RUS', 'SWE', 'NAP'];
  it('альянс — все союзники врага, которые воюют с тобой', () => {
    const s = newGame(1);
    expect([...bloc(s, 'R', 'AUT')].sort()).toEqual([...foes].sort());
    expect(bloc(s, 'R', 'AUT')[0]).toBe('AUT');
    setRelation(s, 'R', 'SAX', 'war');
    expect(bloc(s, 'R', 'SAX')).toEqual(['SAX']);
    expect(bloc(s, 'R', 'AUT')).not.toContain('SAX');
  });

  it('кто не проигрывает, требует земли; хватит части требований, а без них откажет', () => {
    const s = newGame(1);
    const camp = bloc(s, 'R', 'AUT');
    const { lands, need } = claims(s, camp, 'R');
    expect(lands).toContain('blg');
    expect(need).toBe(lands.length - BALANCE.claimSpare);
    expect(lands).not.toContain('fra');
    for (const id of lands) expect(s.regions[id].owner).toBe('R');
    expect(termsAnswer(s, camp, 'R', [], lands.slice(0, need)).yes).toBe(true);
    expect(termsAnswer(s, camp, 'R', [], lands.slice(0, need - 1))).toMatchObject({ yes: false, why: expect.stringContaining('мы ещё не проигрываем') });
    // чего не просили, в счёт не идёт
    expect(termsAnswer(s, camp, 'R', [], (['lyo', 'orl', 'bur', 'loi'] as RegionId[]).filter((id) => !lands.includes(id))).yes).toBe(false);
    expect(termsAnswer(s, camp, 'R', ['tir'], lands).yes).toBe(false);
  });

  it('согласились — мир сразу со всеми, земли уходят тому, кому положено, солдаты не пропадают', () => {
    const s = newGame(1);
    const camp = bloc(s, 'R', 'AUT');
    const { lands } = claims(s, camp, 'R');
    const heirs = lands.map((id) => heir(s, camp, id));
    const army = troopsOf(s, 'R');
    const after = play(s, { type: 'peace', side: 'AUT', all: true, give: lands });
    for (const x of foes) expect([relation(after, 'R', x), truceLeft(after, 'R', x)], x).toEqual(['peace', BALANCE.truceTurns]);
    expect(lands.map((id) => sideOf(after, id))).toEqual(heirs);
    expect(troopsOf(after, 'R')).toBe(army);
    expect(texts(after)).toContain('Роман');
  });

  it('войска из отданных земель уходят в ближайшую свою, а не в столицу, и игрок об этом узнаёт', () => {
    const s = clear(newGame(1));
    setRelation(s, 'R', 'RUS', 'war');
    give(s, 'RUS', [...landsOf(s, 'R')].filter((id) => id !== 'fra'), 1);
    // Роман занял Литву, Вильну и Варшаву: первые две отдаёт
    give(s, 'R', ['lit', 'vln'], 7);
    give(s, 'R', ['ppl'], 2);
    s.regions.fra.troops = 5000;
    const after = play(s, { type: 'peace', side: 'RUS', give: ['lit', 'vln'] });
    expect(relation(after, 'R', 'RUS')).toBe('peace');
    expect([after.regions.lit.owner, after.regions.vln.owner]).toEqual(['RUS', 'RUS']);
    expect([after.regions.ppl.troops, after.regions.fra.troops]).toEqual([16, 5000]);
    expect(texts(after)).toContain('войска ушли из отданных земель');
    expect(JSON.stringify(after.notice?.news)).toContain('войска ушли из отданных земель');
  });

  it('своя земля только за морем или через чужие страны — армия всё равно дойдёт', () => {
    const s = clear(newGame(1));
    setRelation(s, 'R', 'RUS', 'war');
    give(s, 'RUS', [...landsOf(s, 'R')].filter((id) => id !== 'fra'), 1);
    give(s, 'R', ['lit'], 7);
    s.regions.fra.troops = 5000;
    const after = play(s, { type: 'peace', side: 'RUS', give: ['lit'] });
    expect([after.regions.lit.owner, after.regions.fra.troops]).toEqual(['RUS', 5007]);
  });

  it('альянс отказал — воюют все по-прежнему, а отдельно с одной страной говорить можно', () => {
    const s = play(newGame(1), { type: 'peace', side: 'AUT', all: true });
    for (const x of foes) expect(atWar(s, 'R', x), x).toBe(true);
    expect(texts(s)).toContain('Отказ (мир)');
    expect(forbidden(s, 'peace', 'R', 'AUT')).toBeNull();
  });

  it('разбитый альянс уступает земли разных стран, но не последнюю и не столицу', () => {
    const s = newGame(1);
    s.regions.fra.troops = 4000;
    const camp = bloc(s, 'R', 'AUT');
    expect(claims(s, camp, 'R')).toEqual({ lands: [], need: 0 });
    expect(termsAnswer(s, camp, 'R', ['tir', 'ven']).yes).toBe(true);
    expect(termsAnswer(s, camp, 'R', ['aut'])).toMatchObject({ yes: false, why: 'столицу мы не отдадим' });
    const after = play(s, { type: 'peace', side: 'RUS', all: true, demand: ['ven', 'tir'] });
    expect([after.regions.ven.owner, after.regions.tir.owner, relation(after, 'R', 'GBR')]).toEqual(['R', 'R', 'peace']);
  });

  it('столицу, чужую землю и последнюю свою отдать нельзя', () => {
    const s = newGame(1);
    expect(validGive(s, 'R', ['AUT', 'GBR'], ['blg'])).toBe(true);
    for (const id of ['fra', 'tir', 'ita'] as RegionId[]) expect(validGive(s, 'R', ['AUT', 'GBR'], [id]), id).toBe(id === 'ita' && validGive(s, 'R', 'AUT', ['ita']));
    // малому государству чужая земля не достаётся
    expect(validGive(s, 'R', 'NAP', ['blg'])).toBe(false);
  });

  it('в альянсе живые игроки: мир наступит, когда согласятся все, один отказ отменяет', () => {
    const three = newGame(5, 'europe', ['R', 'GBR', 'RUS']);
    three.regions.fra.troops = 4000; // компьютерные члены альянса согласны
    const s = play(three, { type: 'peace', side: 'RUS', all: true, demand: ['ven'] });
    expect(s.offers.map((o) => o.to).sort()).toEqual(['GBR', 'RUS']);
    const [a, b] = s.offers;
    const half = play(s, { type: 'answer', offer: a.id, accept: true });
    expect([atWar(half, 'R', a.to), half.offers.find((o) => o.id === a.id)?.agreed]).toEqual([true, true]);
    const done = play(half, { type: 'answer', offer: b.id, accept: true });
    expect([...['GBR', 'RUS', 'AUT'].map((x) => relation(done, 'R', x)), done.regions.ven.owner, done.offers.length]).toEqual(['peace', 'peace', 'peace', 'R', 0]);
    const no = play(half, { type: 'answer', offer: b.id, accept: false });
    expect([atWar(no, 'R', a.to), no.offers.length]).toEqual([true, 0]);
  });
});

describe('встречные условия мира', () => {
  it('игрок снимает требование и отвечает своими условиями; первый соглашается', () => {
    const s = play(newGame(5, 'europe', ['R', 'RUS']), { type: 'peace', side: 'RUS', demand: ['lit', 'vln'] });
    const back = play(s, { type: 'answer', offer: s.offers[0].id, accept: false, counter: { demand: ['blg'], give: ['lit'] } });
    expect(back.offers).toMatchObject([{ kind: 'peace', from: 'RUS', to: 'R', demand: ['blg'], give: ['lit'], counter: true }]);
    expect(atWar(back, 'R', 'RUS')).toBe(true);
    const done = play(back, { type: 'answer', offer: back.offers[0].id, accept: true });
    expect([relation(done, 'R', 'RUS'), done.regions.lit.owner, done.regions.vln.owner, done.regions.blg.owner, done.offers.length]).toEqual(['peace', 'R', 'RUS', 'RUS', 0]);
    // на встречные условия тоже можно ответить своими
    const again = play(back, { type: 'answer', offer: back.offers[0].id, accept: false, counter: { demand: ['lit'], give: [] } });
    expect(again.offers).toMatchObject([{ from: 'R', to: 'RUS', demand: ['lit'] }]);
    expect(again.offers[0].counter).toBeUndefined();
  });

  it('чужое, столицу и выдуманное во встречных условиях не примут', () => {
    const s = play(newGame(5, 'europe', ['R', 'RUS']), { type: 'peace', side: 'RUS' });
    for (const counter of [{ demand: ['fra'], give: [] }, { demand: ['swi'], give: [] }, { demand: [], give: ['blg'] }] as { demand: RegionId[]; give: RegionId[] }[]) {
      const after = play(s, { type: 'answer', offer: s.offers[0].id, accept: false, counter });
      expect([after.offers.length, atWar(after, 'R', 'RUS')]).toEqual([0, true]);
    }
  });
});
