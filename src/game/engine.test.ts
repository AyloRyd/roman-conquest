import { men, menShort, people } from './men';
import { describe, expect, it } from 'vitest';
import { MAP } from '../assets/map';
import { BALANCE, CAPITALS, NEIGHBORS, occupied, POPULATION, REGION_IDS, REGIONS, SCENARIOS, STATES, UNIONS } from './data';
import { setRelation, troopsOf } from './diplomacy';
import { canMarch, draftCap, draftRoom, fleetLost, goalsTaken, income, join, joinBar, marchSize, me, migrate, month, neighbors, ownedBy, reduce, united, year, levies } from './engine';
import { newGame } from './testing';
import type { Action, GameState, RegionId } from './types';

/** Какая доля рекрутов приходит за месяц. */
const PACE = SCENARIOS.europe.pace;
const play = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s);
const tap = (region: RegionId): Action => ({ type: 'tap', region });
const recruit = (region: RegionId): Action => ({ type: 'recruit', region });

describe('правила', () => {
  it('начинается с французских земель и Пьемонта', () => {
    const s = newGame(1);
    expect(ownedBy(s, 'R').sort()).toEqual([...STATES.FRA.parts, 'ita', 'mtu', 'bgm', 'prm', 'bol'].sort());
    expect(s.reserve).toBe(Math.floor(income(s)));
  });

  it('неполный отряд рекрутов не пропадает: он ждёт следующего хода', () => {
    let s = newGame(1);
    const part = income(s) % 1;
    expect(part).toBeGreaterThan(0);
    expect(s.carry?.R).toBe(part);
    s = play(s, { type: 'endTurn' });
    expect(s.reserve).toBe(Math.floor(income(s) + part));
    expect(s.carry?.R).toBe((income(s) + part) % 1);
  });

  it('не меняет старое состояние и воспроизводится по зерну', () => {
    const s = newGame(7);
    const before = structuredClone(s);
    const a = play(s, { type: 'endTurn' }, { type: 'endTurn' });
    expect(s).toEqual(before);
    expect(play(s, { type: 'endTurn' }, { type: 'endTurn' })).toEqual(a);
  });

  it('рекруты ставятся только на свои земли', () => {
    const s = newGame(1);
    expect(play(s, recruit('spa')).reserve).toBe(s.reserve);
    // нажатие на карту только выбирает землю, второе снимает выбор
    const chosen = play(s, tap('fra'));
    expect([chosen.viewed, chosen.reserve, chosen.regions]).toEqual(['fra', s.reserve, s.regions]);
    expect(play(chosen, tap('fra')).viewed).toBeNull();
    expect(play(s, { type: 'mode', mode: 'march' }, recruit('fra')).regions).toEqual(s.regions);
    const after = play(chosen, recruit('fra'));
    expect(after.reserve).toBe(s.reserve - 1);
    expect(after.regions.fra.troops).toBe(s.regions.fra.troops + 1);
  });

  it('армия ходит только к соседям, а пришедшие войска дальше не идут', () => {
    const s = play(newGame(1), { type: 'mode', mode: 'march' }, tap('fra'));
    expect(play(s, tap('rus')).selected).toBe('fra');
    const after = play(s, tap('nmd'));
    expect(canMarch(after, 'fra')).toBe(false);
  });

  it('из захваченной земли в том же ходу дальше не пойти', () => {
    const s = newGame(1);
    s.regions.gsc.troops = 90;
    s.regions.nav.troops = 1;
    setRelation(s, 'R', 'ESP', 'war');
    const after = play(s, { type: 'mode', mode: 'march' }, tap('gsc'), tap('nav'));
    expect(after.regions.nav.owner).toBe('R');
    expect(canMarch(after, 'nav')).toBe(false);
    expect(play(after, tap('nav'), tap('ocs')).regions.ocs.owner).toBe('ESP');
  });

  it('из одной земли можно пойти в две, но дважды одни и те же войска не ходят', () => {
    let s = newGame(1);
    s.regions.fra.troops = 10;
    s.regions.nmd.troops = 1;
    s = play(s, { type: 'mode', mode: 'march' }, { type: 'cycleAmount' }, tap('fra'), tap('nmd'));
    expect([s.regions.fra.troops, s.regions.nmd.troops]).toEqual([5, 6]);
    expect(canMarch(s, 'fra')).toBe(true);
    // из Нормандии может уйти один отряд, который там стоял, и новые рекруты, а пятеро пришедших отдыхают
    s = play(s, { type: 'cycleAmount' });
    expect(marchSize(s, 'nmd')).toBe(1);
    s.regions.nmd.troops += 5;
    expect(marchSize(s, 'nmd')).toBe(6);
    const left = play(s, tap('nmd'), tap('pic'));
    expect([left.regions.nmd.troops, canMarch(left, 'nmd')]).toEqual([5, false]);
    s = play(s, tap('fra'), tap('pic'));
    expect(s.regions.fra.troops).toBe(0);
    expect(marchSize(s, 'pic')).toBe(newGame(1).regions.pic.troops); // гарнизон, но не пришедшие
    // на следующий ход все снова свободны
    expect(marchSize(play(s, { type: 'endTurn' }), 'nmd')).toBeGreaterThan(1);
  });

  it('из земли можно увести всех: она остаётся своей, но враг займёт её без боя', () => {
    let s = newGame(1);
    s.regions.als.troops = 9;
    s = play(s, { type: 'mode', mode: 'march' }, tap('als'), tap('frc'));
    expect(s.regions.als).toEqual({ owner: 'R', troops: 0 });
    expect(play(s, tap('als')).notice?.text).toContain('нет войск');
    // а пустая вражеская земля достаётся без потерь
    const t = newGame(1);
    t.regions.ven.troops = 0;
    t.regions.mtu.troops = 4;
    expect(play(t, { type: 'mode', mode: 'march' }, tap('mtu'), tap('ven')).regions.ven).toEqual({ owner: 'R', troops: 4 });
  });

  it('на старте войска стоят на границах и в столицах, а силы держав прежние', () => {
    const s = newGame(1);
    expect(REGION_IDS.filter((id) => !s.regions[id].troops).length).toBeGreaterThan(80);
    for (const f of ['R', 'GBR', 'AUT', 'PRU', 'RUS', 'ESP', 'OTT', 'SWE', 'POR'] as const) expect(s.regions[CAPITALS[f]!].troops, f).toBeGreaterThan(2);
    expect((['R', 'GBR', 'AUT', 'PRU', 'RUS', 'ESP', 'OTT', 'SWE', 'POR'] as const).map((f) => troopsOf(s, f))).toEqual([37, 21, 33, 19, 62, 16, 58, 9, 5]);
  });

  it('ползунок: ставит и отправляет ровно столько, сколько выбрано', () => {
    let s = play(newGame(1), { type: 'amount', amount: 3 }, recruit('pie'));
    expect(s.regions.pie.troops).toBe(newGame(1).regions.pie.troops + 3);
    s = play(s, { type: 'mode', mode: 'march' }, tap('pic'), { type: 'amount', amount: 4 });
    expect(marchSize(s, 'pic')).toBe(4);
    const sent = play(s, tap('nmd'));
    expect([sent.regions.pic.troops, sent.regions.nmd.troops]).toEqual([2, 5]);
    // другая армия — снова все
    expect(marchSize(play(sent, tap('als')), 'als')).toBe(5);
  });

  it('ползунок для нескольких армий делит число по их размеру', () => {
    let s = newGame(1);
    s.regions.svy.troops = 12;
    s.regions.pie.troops = 6;
    s = play(s, { type: 'mode', mode: 'march' }, { type: 'party' }, tap('svy'), tap('pie'), { type: 'amount', amount: 9 });
    expect([marchSize(s, 'svy'), marchSize(s, 'pie')]).toEqual([6, 3]);
    setRelation(s, 'R', 'SWI', 'war');
    s.regions.swi.troops = 0; // боя нет: видно, сколько вышло из каждой земли
    const after = play(s, tap('swi'));
    expect((['svy', 'pie', 'swi'] as const).map((id) => after.regions[id].troops)).toEqual([6, 3, 9]);
  });

  it('за ход провинция даёт рекрутов по населению', () => {
    let s = newGame(1);
    s.reserve = 60;
    s = play(s, { type: 'amount', amount: 'all' }, recruit('als'));
    // в Эльзасе 700 тысяч жителей: 70 тысяч рекрутов, а не 600
    expect([s.regions.als.troops, s.reserve]).toEqual([5 + 7, 53]);
    s = play(s, recruit('als'));
    expect([s.reserve, s.notice?.text]).toEqual([53, expect.stringContaining('больше 70 тыс.')]);
    s = play(s, recruit('fra'));
    expect(s.reserve).toBe(53 - draftCap('fra'));
    expect(draftRoom(play(s, { type: 'endTurn' }), 'als')).toBe(7);
  });

  it('пустыни у Нила рекрутов не дают, но пройти через них можно', () => {
    const s = newGame(1, 'egypt', ['OTT']);
    s.reserve = 9;
    for (const id of ['lib', 'sin'] as RegionId[]) {
      expect(REGIONS[id].income).toBe(0);
      const after = play(s, recruit(id));
      expect([after.reserve, after.regions[id].troops, after.notice?.text]).toEqual([9, 0, expect.stringContaining('набирать некого')]);
    }
    expect(play(s, { type: 'mode', mode: 'march' }, tap('egy'), tap('sin')).regions.sin.troops).toBe(15);
  });

  it('первая потеря Франции — Эльба, вторая — поражение', () => {
    const doomed = (s: GameState) => {
      s.regions.fra.troops = 0;
      s.reserve = 0;
      s.regions.gbr.troops = s.regions.ita.troops = s.regions.spa.troops = s.regions.pru.troops = 60;
      return s;
    };
    const until = (s: GameState, dialog: string) => {
      for (let i = 0; i < 20 && s.dialog !== dialog; i++) s = play(doomed(structuredClone(s)), { type: 'endTurn' });
      return s;
    };
    const elba = until(newGame(3), 'elba');
    expect(elba).toMatchObject({ dialog: 'elba', over: false });
    expect(elba.regions.fra.owner).toBe('R');
    expect(until(elba, 'defeat')).toMatchObject({ dialog: 'defeat', over: true });
  });

  it('союз провозглашается, когда взяты все его земли, и даёт рекрутов', () => {
    const s = newGame(1);
    for (const id of UNIONS.warsaw.parts) s.regions[id] = { owner: 'R', troops: 40 };
    s.regions.bia = { owner: 'PRU', troops: 1 };
    setRelation(s, 'R', 'PRU', 'war');
    const before = income(s);
    const after = play(s, { type: 'mode', mode: 'march' }, tap('plo'), tap('bia'));
    expect(after.regions.bia.owner).toBe('R');
    expect(after.unions).toEqual(['warsaw']);
    expect(income(after)).toBeCloseTo(before + (REGIONS.bia.income + UNIONS.warsaw.bonus) * PACE, 0);
    // австрийская Польша не обязательна, но занятая входит в союз
    expect(united(after, 'ppl')).toBe(true);
    expect(united(after, 'apo')).toBe(false);
    after.regions.apo = { owner: 'R', troops: 1 };
    expect(united(after, 'apo')).toBe(true);
  });

  it('Королевство Италия складывается из шести земель, союзники не в счёт', () => {
    const s = newGame(1);
    for (const id of UNIONS.italy.parts) s.regions[id] = { owner: 'R', troops: 40 };
    s.regions.anc = { owner: 'NEU', troops: 1 };
    setRelation(s, 'R', 'PAP', 'war');
    const after = play(s, { type: 'mode', mode: 'march' }, tap('rom'), tap('anc'));
    expect(after.unions).toEqual(['italy']);
  });

  /** Всё, кроме Саксонии, у Романа или у его союзников: Баварии, Вюртемберга и Бадена. */
  const almostRhine = () => {
    const s = newGame(1);
    for (const id of UNIONS.rhine.parts) if (!['bav', 'wur', 'bad'].includes(id)) s.regions[id] = { owner: 'R', troops: 5 };
    s.regions.lpz.troops = 90;
    s.regions.sax = { owner: 'NEU', troops: 1 };
    setRelation(s, 'R', 'SAX', 'war');
    return s;
  };

  it('в Рейнский союз входят и земли союзников; разрыв союза его распускает', () => {
    const s = play(almostRhine(), { type: 'mode', mode: 'march' }, tap('lpz'), tap('sax'));
    expect(s.unions).toEqual(['rhine']);
    // анклавы и Шведская Померания чужие — союз есть и без них, а занятые входят в него
    for (const id of ['enk', 'spo'] as const) {
      expect(s.regions[id].owner).not.toBe('R');
      expect(united(s, id)).toBe(false);
      const taken = structuredClone(s);
      taken.regions[id].owner = 'R';
      expect(united(taken, id)).toBe(true);
    }
    expect(s.regions.bav.owner).toBe('NEU');
    const broken = play(s, { type: 'break', side: 'BAV' });
    expect(broken.unions).toEqual([]);
    // вместе с союзом пропадают и рекруты с земель малых союзников
    expect(income(broken)).toBeCloseTo(income(s) - (UNIONS.rhine.bonus + levies(s, 'R').reduce((sum, id) => sum + REGIONS[id].income, 0)) * PACE, 0);
  });

  it('в землях малых союзников по Рейнскому союзу набирают войска, и рекруты с них идут Роману', () => {
    const before = play(almostRhine(), { type: 'mode', mode: 'march' });
    // союза ещё нет: в Баварии набирать нельзя
    const early = play(almostRhine(), tap('bav'), { type: 'recruit', region: 'bav' });
    expect(early.guests.bav).toBeUndefined();
    const s = play(before, tap('lpz'), tap('sax'));
    expect(levies(s, 'R').sort()).toEqual(['bad', 'bav', 'wur']);
    const alone = income({ ...s, relations: {} });
    const gain = levies(s, 'R').reduce((sum, id) => sum + REGIONS[id].income, 0);
    expect(income(s) - alone).toBeCloseTo(gain * PACE, 0);
    s.reserve = 5;
    const after = play(s, { type: 'mode', mode: 'deploy' }, { type: 'amount', amount: 1 }, tap('bav'), { type: 'recruit', region: 'bav' });
    expect(after.guests.bav).toEqual({ R: 1 });
    expect(after.regions.bav).toEqual(s.regions.bav);
    expect(after.reserve).toBe(4);
    // союза больше нет — нет ни набора, ни рекрутов
    const broken = play(after, { type: 'break', side: 'BAD' }, { type: 'recruit', region: 'bav' });
    expect(broken.guests.bav).toEqual({ R: 1 });
    expect(levies(broken, 'R')).toEqual([]);
  });

  it('новый союзник сам завершает Рейнский союз, а нейтральная земля не в счёт', () => {
    const s = almostRhine();
    setRelation(s, 'R', 'SAX', 'peace');
    expect(play(s, { type: 'mode', mode: 'march' }).unions).toEqual([]);
    setRelation(s, 'R', 'SAX', 'ally');
    expect(play(s, { type: 'mode', mode: 'march' }).unions).toEqual(['rhine']);
  });

  it('Варшавскому герцогству земли союзника не подходят', () => {
    const s = newGame(1);
    s.regions.apo = { owner: 'R', troops: 5 };
    setRelation(s, 'R', 'PRU', 'ally');
    expect(play(s, { type: 'mode', mode: 'march' }).unions).toEqual([]);
  });

  it('союз распадается, если земля потеряна', () => {
    const s = newGame(1);
    for (const id of UNIONS.rhine.parts) s.regions[id] = { owner: 'R', troops: 1 };
    s.unions = ['rhine'];
    s.regions.han.troops = 1;
    s.regions.gbr.troops = 200;
    s.regions.pru.troops = s.regions.aut.troops = 200;
    let after = s;
    for (let i = 0; i < 10 && after.unions.length; i++) after = play(after, { type: 'endTurn' });
    expect(after.unions).toEqual([]);
    expect(after.log.some((e) => e.text.includes('распалось'))).toBe(true);
  });

  it('у каждой земли есть контур на карте и соседи', () => {
    for (const id of REGION_IDS) {
      expect(MAP.reg[id]?.d, id).toBeTruthy();
      expect(NEIGHBORS[id].length, id).toBeGreaterThan(0);
    }
  });

  it('последняя захваченная земля приносит победу', () => {
    const s = newGame(1);
    for (const id of REGION_IDS) s.regions[id] = { owner: 'R', troops: 5 };
    s.regions.nav = { owner: 'ESP', troops: 1 };
    s.regions.gsc.troops = 90;
    setRelation(s, 'R', 'ESP', 'war');
    expect(play(s, { type: 'mode', mode: 'march' }, tap('gsc'), tap('nav'))).toMatchObject({ over: true, dialog: 'victory' });
  });
});

describe('Египетский поход', () => {
  const march = (s: GameState, from: RegionId, to: RegionId) => play(s, { type: 'mode', mode: 'march' }, tap(from), tap(to));

  it('начинается в Тулоне с флотом и тремя целями', () => {
    const s = newGame(1, 'egypt');
    expect(ownedBy(s, 'R')).toEqual(['prv']);
    expect(neighbors(s, 'prv')).toEqual(['egy']);
    expect(income(s)).toBeCloseTo((BALANCE.egyptBase + BALANCE.egyptConvoy) * SCENARIOS.egypt.pace, 0);
    expect(s.dialog).toBe('intro');
  });

  it('Пирамиды, а через ход Абукир: флота и подкреплений больше нет', () => {
    let s = newGame(1, 'egypt');
    s.regions.prv.troops = 60;
    s = march(s, 'prv', 'egy');
    expect(s.regions.egy.owner).toBe('OTT'); // флот ещё в море
    s = play(s, { type: 'endTurn' });
    s = play(s, { type: 'land', landing: s.landings![0].id });
    expect(s.regions.egy.owner).toBe('R');
    expect(s.flags).toContain('pyramids');
    expect(s.dialog).toBe('intro'); // сцена ждёт в очереди за вступлением
    s = play(s, { type: 'closeDialog' });
    expect(s.stories[0].title).toBe('Битва у Пирамид');
    s = play(s, { type: 'closeDialog' }, { type: 'endTurn' });
    expect(fleetLost(s)).toBe(true);
    expect(neighbors(s, 'prv')).toEqual([]);
    expect(income(s)).toBeCloseTo((BALANCE.egyptBase + REGIONS.egy.income) * SCENARIOS.egypt.pace, 0);
  });

  it('Тулон взят до высадки — поход сорвался, а не ссылка на Эльбу; с землями на Востоке поход идёт дальше', () => {
    const s = newGame(1, 'egypt');
    s.regions.prv = { owner: 'OTT', troops: 5 };
    expect(play(s, { type: 'endTurn' })).toMatchObject({ over: true, dialog: 'defeat', ending: 'toulon', elbaUsed: false });
    const east = newGame(1, 'egypt');
    east.regions.prv = { owner: 'OTT', troops: 5 };
    east.regions.pal = { owner: 'R', troops: 90 };
    east.reserve = 4;
    const after = play(east, { type: 'endTurn' });
    expect(after).toMatchObject({ over: false, elbaUsed: false });
    // рекруты не достаются врагу в Тулоне
    expect(after.regions.prv.owner).toBe('OTT');
    expect(after.regions.pal.owner).toBe('R');
    expect(after.log.some((l) => l.text.includes('ушли в «Палестина»'))).toBe(true);
  });

  it('неудачный штурм Акры открывает сцену про осаду', () => {
    const s = newGame(1, 'egypt');
    s.regions.pal = { owner: 'R', troops: 3 };
    s.regions.syr.troops = 40;
    expect(march(s, 'pal', 'syr').flags).toContain('acre');
  });

  it('победа — Египет, Палестина и Сирия', () => {
    const s = newGame(1, 'egypt');
    s.regions.egy = { owner: 'R', troops: 3 };
    s.regions.pal = { owner: 'R', troops: 90 };
    s.regions.syr.troops = 1;
    const after = march(s, 'pal', 'syr');
    expect(goalsTaken(after)).toBe(3);
    expect(after).toMatchObject({ over: true, dialog: 'victory' });
  });

  it('не успел за отведённые ходы — 18 брюмера', () => {
    let s = newGame(1, 'egypt');
    for (let i = 0; i < 30 && !s.over; i++) s = play(s, { type: 'endTurn' });
    expect(s).toMatchObject({ over: true, dialog: 'defeat', ending: 'brumaire', turn: SCENARIOS.egypt.turns });
  });
});

/** Бот для Египта: держит армию вместе и бьёт слабейшего соседа. */
function egyptBot(seed: number) {
  let s = newGame(seed, 'egypt');
  const act = (a: Action) => (s = reduce(s, a));
  const foes = (id: RegionId) =>
    neighbors(s, id).filter((n) => s.regions[n].owner !== 'R').sort((a, b) => s.regions[a].troops - s.regions[b].troops);
  for (let turn = 0; turn < 40 && !s.over; turn++) {
    while (s.dialog && !s.over) act({ type: 'closeDialog' });
    while (s.step !== 'all') act({ type: 'cycleAmount' });
    const front = ownedBy(s, 'R')
      .filter((id) => foes(id).length)
      .sort((a, b) => s.regions[b].troops - s.regions[a].troops);
    if (s.reserve > 0 && front[0]) act(recruit(front[0]));
    act({ type: 'mode', mode: 'march' });
    act({ type: 'deselect' });
    for (const id of ownedBy(s, 'R')) {
      if (s.over || !canMarch(s, id)) continue;
      const goal = foes(id).find((n) => SCENARIOS.egypt.goals.includes(n));
      if (!goal || marchSize(s, id) <= s.regions[goal].troops * (goal === 'syr' ? 2 : goal === 'pal' ? 1.6 : 1.1) + 1) continue;
      act(tap(id));
      act(tap(goal));
    }
    if (!s.over) act({ type: 'endTurn' });
  }
  return s;
}

it('баланс Египта: бот выигрывает не всегда, но регулярно', () => {
  const games = Array.from({ length: 200 }, (_, i) => egyptBot(i * 7919 + 3));
  const rate = games.filter((g) => g.dialog === 'victory').length / games.length;
  console.log(`доля побед бота в Египте: ${Math.round(rate * 100)}%`);
  expect(rate).toBeGreaterThan(0.2);
  expect(rate).toBeLessThan(0.8);
}, 60_000);

describe('игра на нескольких', () => {
  const duel = () => newGame(5, 'europe', ['R', 'GBR']);

  it('игроки ходят по очереди, компьютер — после последнего', () => {
    const s = duel();
    expect(me(s)).toBe('R');
    const gbr = play(s, { type: 'endTurn' });
    expect(gbr).toMatchObject({ turn: 1, current: 1 });
    expect(me(gbr)).toBe('GBR');
    expect(gbr.reserve).toBe(income(gbr, 'GBR'));
    const next = play(gbr, { type: 'endTurn' });
    expect(next).toMatchObject({ turn: 2, current: 0 });
  });

  it('ходящий распоряжается только своими землями', () => {
    const gbr = play(duel(), { type: 'endTurn' });
    expect(play(gbr, recruit('fra')).regions.fra.troops).toBe(gbr.regions.fra.troops);
    expect(play(gbr, recruit('gbr')).regions.gbr.troops).toBe(gbr.regions.gbr.troops + 1);
  });

  it('компьютер не ходит за державу игрока', () => {
    let s = duel();
    s.regions.gbr.troops = 90;
    s.regions.irl.troops = 90;
    for (let i = 0; i < 12; i++) s = play(s, { type: 'endTurn' });
    expect(s.regions.fra.owner).toBe('R');
    expect(ownedBy(s, 'GBR')).toEqual(expect.arrayContaining(['gbr', 'irl']));
  });

  it('держава без земель выбывает, последняя оставшаяся побеждает', () => {
    let s = play(duel(), { type: 'endTurn' });
    s.regions.gbr.troops = 1;
    for (const id of STATES.GBR.parts) if (id !== 'gbr') s.regions[id] = { owner: 'R', troops: 5 };
    s.regions.blg.troops = 80;
    s = play(s, { type: 'endTurn' });
    s = play(s, { type: 'mode', mode: 'march' }, tap('blg'), tap('gbr'), { type: 'endTurn' }, { type: 'endTurn' });
    s = play(s, { type: 'land', landing: s.landings![0].id });
    expect(s.regions.gbr.owner).toBe('R');
    expect(s).toMatchObject({ over: true, winner: 'R', out: ['GBR'] });
  });

  it('в Египте султан побеждает, если Роман не успел', () => {
    let s = newGame(2, 'egypt', ['R', 'OTT']);
    for (let i = 0; i < 40 && !s.over; i++) s = play(s, { type: 'endTurn' });
    expect(s).toMatchObject({ over: true, winner: 'OTT' });
  });
});

describe('мелочи интерфейса', () => {
  it('нажатие на пустое место снимает выбор армии и просмотр земли', () => {
    const s = play(newGame(1), { type: 'mode', mode: 'march' }, tap('fra'));
    expect(s.selected).toBe('fra');
    const after = play(s, { type: 'deselect' });
    expect([after.selected, after.viewed]).toEqual([null, null]);
  });

  it('ход — месяц, год сменяется в январе', () => {
    expect(year(newGame(1))).toBe(1803);
    expect(month(newGame(1))).toBe('🌸 Март');
    const at = (turn: number) => ({ ...newGame(1), turn });
    expect([year(at(10)), month(at(10)), year(at(11)), month(at(11))]).toEqual([1803, '❄️ Декабрь', 1804, '❄️ Январь']);
    expect(year(newGame(1, 'egypt'))).toBe(1798);
  });
});

describe('провинции и государства', () => {
  it('старая партия на 30 землях продолжается на новой карте', () => {
    const s = newGame(1);
    const old = structuredClone(s) as unknown as { regions: Record<string, { owner: string; troops: number }> };
    for (const id of ['blg', 'rhl', 'als', 'bur', 'nmd', 'bre', 'gui', 'pie', 'ven', 'flo', 'rom', 'boh', 'hun', 'ill', 'buk', 'gre', 'bul', 'ser', 'bos', 'alb', 'wal', 'mol', 'mes', 'and', 'cat', 'ara', 'gal', 'nor', 'ice', 'fin', 'wes', 'thu', 'bad', 'wur', 'mec', 'frk'])
      delete old.regions[id];
    old.regions.bal = { owner: 'R', troops: 9 };
    old.regions.rhe = { owner: 'NEU', troops: 6 };
    const after = migrate(old as unknown as GameState);
    expect(REGION_IDS.every((id) => after.regions[id])).toBe(true);
    expect(after.regions.gre.owner).toBe('R');
    expect(after.regions.bul).toEqual({ owner: 'R', troops: 9 });
    expect(after.regions.wes).toEqual({ owner: 'NEU', troops: 6 });
    expect('bal' in after.regions).toBe(false);
  });

  it('партия на 116 землях: новые провинции достаются хозяину старой земли, десант в море доплывает', () => {
    const old = structuredClone(newGame(1));
    const split: Partial<Record<RegionId, RegionId[]>> = { rus: ['smo', 'yar', 'krs', 'tam'], ppl: ['poz', 'bia'], hun: ['zad', 'zat', 'ban'], egy: ['meg', 'ueg', 'lib', 'sin'], ocs: ['leo', 'nav'], ned: ['fri'], mid: ['ean'], ill: ['cro', 'slv'], rhl: ['pfz'], wes: ['hes'], wur: ['osw'], han: ['brm'], bav: ['aug', 'obp'], gui: ['gsc'], lan: ['tls', 'rou', 'rge'], brb: ['enk'], sax: ['luz'], ita: ['bol'], boh: ['prg'], jut: ['sch'] };
    for (const [parent, parts] of Object.entries(split) as [RegionId, RegionId[]][]) {
      old.regions[parent] = { owner: 'R', troops: 7 };
      for (const id of parts) delete (old.regions as Partial<GameState['regions']>)[id];
    }
    old.regions.ned = { owner: 'GBR', troops: 2 };
    // такого морского пути на новой карте уже нет
    old.landings = [{ id: 1, owner: 'R', from: 'mid', to: 'ned', sea: ['mid', 'ned'], troops: 5, turn: old.turn - 1 }] as unknown as GameState['landings'];
    const after = migrate(old);
    for (const [parent, parts] of Object.entries(split) as [RegionId, RegionId[]][]) {
      expect(after.regions[parent]).toEqual(old.regions[parent]);
      expect(parts.map((id) => after.regions[id].owner)).toEqual(parts.map(() => old.regions[parent].owner));
    }
    expect(() => play(after, { type: 'endTurn' }, { type: 'endTurn' })).not.toThrow();
  });

  it('партия, где Ровно, Елисаветград и Бахмут были отдельными: войска и приказы переходят в объединённую землю', () => {
    const old = structuredClone(newGame(1));
    const regions = old.regions as Record<string, GameState['regions'][RegionId]>;
    for (const id of ['lub', 'sof', 'thr', 'ing']) delete regions[id];
    regions.apo.owner = 'R';
    const troops = { ...old.regions };
    regions.riv = { owner: 'RUS', troops: 5 };
    // Бахмут занят, а Донбасс нет: армия возвращается домой
    regions.dnc = { owner: 'R', troops: 7 };
    regions.kir = { owner: 'RUS', troops: 0 };
    Object.assign(old, { arrived: ['riv', 'vln'], aside: ['kir'], guests: { riv: { AUT: 3 } }, stand: { dnc: 'R' }, tired: { riv: 2 } });
    const after = migrate(old);
    expect(Object.keys(after.regions).sort()).toEqual([...REGION_IDS].sort());
    expect(after.regions.vln).toEqual({ owner: 'RUS', troops: troops.vln.troops + 5 });
    expect(after.guests).toEqual({ vln: { AUT: 3 } });
    expect(after.regions.fra.troops).toBe(troops.fra.troops + 7);
    expect(after.regions.stb).toEqual(troops.stb);
    expect([after.arrived, after.aside, after.stand, after.tired]).toEqual([['vln'], ['chk'], {}, {}]);
    expect((['lub', 'sof', 'ing'] as const).map((id) => after.regions[id].owner)).toEqual(['R', 'OTT', 'RUS']);
    expect(() => play(after, { type: 'endTurn' }, { type: 'endTurn' })).not.toThrow();
  });

  it('очень старая партия: Моравия наследует Богемии, а та — Австрии', () => {
    const old = structuredClone(newGame(1));
    old.regions.aut = { owner: 'R', troops: 9 };
    for (const id of ['boh', 'mor'] as RegionId[]) delete (old.regions as Partial<GameState['regions']>)[id];
    const after = migrate(old);
    expect([after.regions.boh.owner, after.regions.mor.owner]).toEqual(['R', 'R']);
  });

  it('старая партия: Португалия и Швеция получают свои земли, завоёванное остаётся', () => {
    const old = structuredClone(newGame(1));
    delete old.rev;
    for (const id of ['por', 'opo', 'ale'] as RegionId[]) old.regions[id].owner = 'GBR';
    old.regions.swe.owner = 'NEU';
    old.regions.fin.owner = 'R';
    const after = migrate(old);
    expect((['por', 'opo', 'ale', 'swe', 'fin'] as RegionId[]).map((id) => after.regions[id].owner)).toEqual(['POR', 'POR', 'POR', 'SWE', 'R']);
  });

  it('старая партия: провинции Пруссии и России достаются хозяину старой земли, пришедшие войска отдыхают', () => {
    const old = structuredClone(newGame(1)) as unknown as { regions: Record<string, unknown>; arrived: unknown; tired?: unknown };
    old.regions.pru = { owner: 'R', troops: 9 };
    for (const id of ['pom', 'sil', 'wpr', 'epr', 'spb', 'arh']) delete old.regions[id];
    old.arrived = { pru: 4 };
    delete old.tired;
    const after = migrate(old as unknown as GameState);
    expect((['pom', 'sil', 'wpr', 'epr', 'spb', 'arh'] as RegionId[]).map((id) => after.regions[id].owner)).toEqual(['R', 'R', 'R', 'R', 'RUS', 'RUS']);
    expect(canMarch(after, 'pru')).toBe(false);
  });

  it('из Англии можно высадиться на побережье Франции', () => {
    expect(NEIGHBORS.wsx).toEqual(expect.arrayContaining(['nmd', 'bre', 'pic']));
    expect(NEIGHBORS.gbr).toContain('blg');
    expect(NEIGHBORS.gbr).not.toContain('fra');
  });

  it('сохранение тех времён, когда ход был сезоном: дата прежняя, в Египте прежний остаток ходов', () => {
    const old = (s: GameState, turn: number): GameState => ({ ...s, turn, rev: 1, truces: { 'AUT|R': turn + 2 }, landings: [] });
    const europe = migrate(old(newGame(1), 6)); // лето 1804-го
    expect([year(europe), month(europe), europe.truces['AUT|R']]).toEqual([1804, '☀️ Июнь', 22]);
    expect(migrate(europe).turn).toBe(europe.turn);
    expect(SCENARIOS.egypt.turns! - migrate(old(newGame(1, 'egypt'), 5)).turn).toBe(14 - 5);
  });

  it('Британия одной землёй из старой партии делится на четыре', () => {
    const old = structuredClone(newGame(1));
    old.regions.gbr = { owner: 'R', troops: 20 };
    for (const id of ['wls', 'sco', 'irl'] as RegionId[]) delete (old.regions as Partial<GameState['regions']>)[id];
    const after = migrate(old);
    expect(after.regions.gbr).toEqual({ owner: 'R', troops: 20 });
    expect((['wls', 'sco', 'irl'] as RegionId[]).map((id) => after.regions[id].owner)).toEqual(['R', 'R', 'R']);
  });

  it('целое чужое государство даёт рекрутов за каждую провинцию', () => {
    const s = newGame(1);
    const before = income(s);
    const { parts } = STATES.ESP;
    for (const id of parts) s.regions[id] = { owner: 'R', troops: 1 };
    const lands = parts.reduce((sum, id) => sum + REGIONS[id].income, 0);
    expect(income(s)).toBeCloseTo(before + (lands + parts.length * BALANCE.stateBonus) * PACE, 0);
  });

  it('занятая земля — у неё другой законный хозяин', () => {
    const s = newGame(1);
    expect(occupied('ita', s.regions.ita.owner)).toBe(true); // Милан — Итальянская республика под французами
    expect(occupied('ven', s.regions.ven.owner)).toBe(false); // Венеция — Австрия
    expect(occupied('pie', s.regions.pie.owner)).toBe(false); // Пьемонт присоединён к Франции в 1802 году
    expect(s.regions.sar.owner).toBe('NEU'); // Сардиния осталась у короля
    expect(s.regions.flo.owner).toBe('NEU');
  });
});

describe('солдаты и население', () => {
  it('единицы показываются настоящими числами', () => {
    expect(men(6)).toBe('60 тыс.');
    expect(men(130)).toBe('1,3 млн');
    expect(men(-2)).toBe('−20 тыс.');
    expect(menShort(16)).toBe('160к');
    expect(menShort(125)).toBe('1,3м');
    expect(people(2200)).toBe('2,2 млн');
    expect(people(450)).toBe('450 тыс.');
  });

  it('у каждой провинции есть население', () => {
    expect(REGION_IDS.every((id) => POPULATION[id] > 0)).toBe(true);
  });
});

describe('вход посреди партии', () => {
  it('человек садится за державу компьютера, а очередь хода не сбивается', () => {
    let s = newGame(3, 'europe', ['R', 'RUS']);
    s = play(s, { type: 'endTurn' });
    expect(me(s)).toBe('RUS');
    const before = structuredClone(s);
    const next = join(s, 'GBR');
    expect(s).toEqual(before);
    expect(me(next)).toBe('RUS');
    expect(next.reserve).toBe(s.reserve);
    expect(next.relations).toEqual(s.relations);
    // Британия стоит в очереди раньше России: её ход будет в следующем круге
    const round = play(next, { type: 'endTurn' });
    expect([me(round), round.turn]).toEqual(['R', 2]);
    expect(me(play(round, { type: 'endTurn' }))).toBe('GBR');
  });

  it('нельзя за занятую, исчезнувшую и чужую для похода державу', () => {
    const s = newGame(3, 'europe', ['R', 'RUS']);
    expect(joinBar(s, 'RUS')).toBe('За эту державу уже играет человек');
    for (const id of ownedBy(s, 'POR')) s.regions[id].owner = 'ESP';
    expect(joinBar(s, 'POR')).toBe('У этой державы не осталось земель');
    expect(join(s, 'POR')).toBe(s);
    expect(joinBar(newGame(1, 'egypt', ['R', 'OTT']), 'RUS')).toBe('За эту державу играть нельзя');
  });
});
