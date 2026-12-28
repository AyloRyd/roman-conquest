
import { NEIGHBORS, REGION_IDS, WINTER_LANDS } from './data';
import { atWar, defence, forbidden, sideOf, troopsOf } from './diplomacy';
import { pockets, resistance } from './supply';
import { apply, assault, canMarch, crossing, isWinter, draftRoom, marchSize, newGame, ownedBy, routes } from './engine';
import type { Action, GameState, RegionId } from './types';

// только для проверки баланса (balance.test.js), в саму игру не попадает
const tap = (region: RegionId): Action => ({ type: 'tap', region });

/**
 * Простой бот: прикрывает Францию, остальное шлёт на слабейшего соседа, тылы подводит к границе.
 * Когда рядом не осталось врагов, объявляет войну самому слабому соседу; если вокруг одни союзники — рвёт союз.
 */
export function botGame(seed: number) {
  const s = newGame(seed);
  const act = (a: Action) => {
    apply(s, a);
    // переключатели и выбор армии ничего на карте не меняют: найденные враги остаются в силе
    if (['cycleAmount', 'amount', 'mode', 'aside', 'deselect'].includes(a.type) || (a.type === 'tap' && s.selected)) return;
    known.clear();
    // от рекрутов и отбитых атак меняются только силы: до кого достаём, считаем заново, когда сменились хозяева, отношения или десанты
    const now = who();
    if (now === lands) return;
    lands = now;
    inReach.clear();
  };
  /** Сколько уже плывёт к этому берегу: второй десант туда не нужен. */
  const sailing = (id: RegionId) => (s.landings ?? []).reduce((sum, l) => sum + (l.owner === 'R' && l.to === id ? l.troops : 0), 0);
  /** Пока враг рядом на суше, армию в море не отправляем: берег останется пустым на целый круг. */
  const landFoe = (id: RegionId) => [...routes(s, id).keys()].some((n) => atWar(s, 'R', sideOf(s, n)) && !crossing(s, id, n));
  /** Всё, от чего зависит, до каких врагов достаёт армия. */
  const who = () => REGION_IDS.map((x) => s.regions[x].owner).join() + JSON.stringify([s.relations, s.passages, s.landings, s.current]);
  let lands = who();
  const inReach = new Map<RegionId, RegionId[]>();
  const search = (id: RegionId) => {
    let list = inReach.get(id);
    if (!list) inReach.set(id, (list = around(id)));
    return [...list].sort((a, b) => defence(s, a, 'R') - defence(s, b, 'R'));
  };
  const around = (id: RegionId) => {
    const enemy = [...routes(s, id)].filter(([n]) => atWar(s, 'R', sideOf(s, n)));
    const bySea = new Set(enemy.filter(([n, way]) => crossing(s, id, n, 'R', way)).map(([n]) => n));
    return enemy
      .map(([n]) => n)
      .filter((n) => !sailing(n) && (!bySea.has(n) || bySea.size === enemy.length));
  };
  // партия меняется только ходом: до него ответ для каждой земли тот же
  const known = new Map<RegionId, RegionId[]>();
  const foes = (id: RegionId) => {
    let found = known.get(id);
    if (!found) known.set(id, (found = search(id)));
    return found;
  };
  const findWar = () => {
    if (ownedBy(s, 'R').some((id) => foes(id).length)) return;
    const near = [...new Set(ownedBy(s, 'R').flatMap((id) => NEIGHBORS[id].map((n) => sideOf(s, n))))]
      .filter((side) => side !== 'R')
      .sort((a, b) => troopsOf(s, a) - troopsOf(s, b));
    const target = near.find((side) => !forbidden(s, 'declare', 'R', side));
    if (target) return void act({ type: 'declare', side: target });
    const friend = near.find((side) => !forbidden(s, 'break', 'R', side));
    if (!friend) return; // кругом перемирие
    act({ type: 'break', side: friend });
    act({ type: 'declare', side: friend });
  };
  // истории бот не ждёт: сразу идёт на Австрию, и собирается Третья коалиция
  act({ type: 'declare', side: 'AUT' });
  for (let turn = 0; turn < 280 && !s.over; turn++) {
    findWar();
    // берег укрепили — десант домой, остальные высаживаются
    for (const l of (s.landings ?? []).filter((x) => x.owner === 'R')) if (!s.over) act({ type: l.troops > defence(s, l.to, 'R') * 1.1 + 1 ? 'land' : 'recall', landing: l.id });
    // угроза Парижу: враги рядом с ним и рядом с его соседями (Париж теперь окружён своими провинциями)
    const near = [...new Set((['fra', ...NEIGHBORS.fra] as RegionId[]).flatMap((id) => foes(id)))];
    const threat = Math.max(0, ...near.map((id) => s.regions[id].troops));
    const guard = Math.min(s.reserve, threat + 3 - s.regions.fra.troops, draftRoom(s, 'fra'));
    if (guard > 0) {
      act({ type: 'amount', amount: guard });
      act({ type: 'recruit', region: 'fra' });
    }
    if (s.reserve > 0) {
      act({ type: 'amount', amount: 'all' });
      const front = ownedBy(s, 'R')
        .filter((id) => id !== 'fra' && foes(id).length)
        .sort((a, b) => s.regions[b].troops - s.regions[a].troops);
      // сколько людей даст земля, зависит от населения: остаток идёт на следующую
      for (const id of front.length ? front : (['fra'] as RegionId[])) if (s.reserve > 0) act({ type: 'recruit', region: id });
    }
    act({ type: 'mode', mode: 'march' });
    act({ type: 'deselect' }); // открытая земля при смене режима остаётся выбранной
    for (const id of ownedBy(s, 'R')) {
      if (s.over || !canMarch(s, id)) continue;
      // из одной земли — в несколько сторон: половиной, если её хватает, иначе всеми (Париж — только половиной)
      for (let tries = 0; tries < 6 && !s.over && canMarch(s, id); tries++) {
        const target = foes(id).find((n) => !WINTER_LANDS.includes(n) || !isWinter(s));
        if (!target) break;
        const rations = pockets(s);
        // силу своей армии и чужой обороны игрок видит на карте
        const enough = () => marchSize(s, id) * rations('R').power(id) > resistance(s, target, 'R', rations) * 1.1 + 1;
        if (s.share !== 'half') act({ type: 'cycleAmount' });
        if (!enough() && id !== 'fra') act({ type: 'cycleAmount' });
        if (!enough()) break;
        act(tap(id));
        act(tap(target));
      }
    }
    // кого не взять из одной земли — общим ударом из нескольких (Париж остаётся в стороне)
    const hard = [...new Set(ownedBy(s, 'R').flatMap(foes))].filter((n) => !WINTER_LANDS.includes(n) || !isWinter(s));
    for (const target of hard) {
      if (s.over || s.regions[target].owner === 'R') continue;
      // сначала прикидываем, хватит ли сил, и только потом нажимаем
      const plan: GameState = { ...s, share: 'all', selected: null, viewed: target, aside: [] };
      const all = assault(plan)?.from ?? [];
      const out = all.filter((id) => id === 'fra' || (crossing(s, id, target) && landFoe(id)));
      const from = all.filter((id) => !out.includes(id));
      const rations = pockets(s);
      if (from.length < 2 || from.reduce((sum, id) => sum + marchSize(plan, id) * rations('R').power(id), 0) <= resistance(s, target, 'R', rations) * 1.1 + 1) continue;
      if (s.share !== 'all') act({ type: 'cycleAmount' });
      act(tap(target));
      for (const region of out) act({ type: 'aside', region });
      act({ type: 'assault' });
    }
    // тылы подтягиваются: из земли без врагов рядом — на шаг к ближайшей границе, как сделал бы человек
    for (const id of ownedBy(s, 'R')) {
      if (s.over || id === 'fra' || !canMarch(s, id) || foes(id).length) continue;
      const seen = new Set<RegionId>([id]);
      let paths = NEIGHBORS[id].map((n) => [n, n] as [RegionId, RegionId]); // [первый шаг, куда дошли]
      let step: RegionId | undefined;
      while (paths.length && !step) {
        step = paths.find(([, at]) => foes(at).length)?.[0];
        paths = paths.flatMap(([first, at]) => NEIGHBORS[at].filter((n) => !seen.has(n) && seen.add(n)).map((n) => [first, n] as [RegionId, RegionId]));
      }
      if (!step) continue;
      if (s.share !== 'all') act({ type: 'cycleAmount' });
      act(tap(id));
      act(tap(step));
    }
    if (!s.over) act({ type: 'endTurn' });
  }
  return s;
}
