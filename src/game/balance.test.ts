import { expect, it } from 'vitest';
import { NEIGHBORS, WINTER_LANDS } from './data';
import { atWar, defence, forbidden, sideOf, troopsOf } from './diplomacy';
import { assault, canMarch, crossing, marchSize, newGame, ownedBy, reduce, routes } from './engine';
import type { Action, RegionId } from './types';

// отдельным файлом: 200 партий идут около минуты, vitest гоняет файлы параллельно
const tap = (region: RegionId): Action => ({ type: 'tap', region });

/**
 * Простой бот: прикрывает Францию, остальное шлёт на слабейшего соседа, тылы подводит к границе.
 * Когда рядом не осталось врагов, объявляет войну самому слабому соседу; если вокруг одни союзники — рвёт союз.
 */
function botGame(seed: number) {
  let s = newGame(seed);
  const act = (a: Action) => (s = reduce(s, a));
  /** Сколько уже плывёт к этому берегу: второй десант туда не нужен. */
  const sailing = (id: RegionId) => (s.landings ?? []).reduce((sum, l) => sum + (l.owner === 'R' && l.to === id ? l.troops : 0), 0);
  /** Пока враг рядом на суше, армию в море не отправляем: берег останется пустым на целый круг. */
  const landFoe = (id: RegionId) => [...routes(s, id).keys()].some((n) => atWar(s, 'R', sideOf(s, n)) && !crossing(s, id, n));
  const foes = (id: RegionId) =>
    [...routes(s, id).keys()].filter((n) => atWar(s, 'R', sideOf(s, n)) && !sailing(n) && (!crossing(s, id, n) || !landFoe(id))).sort((a, b) => defence(s, a, 'R') - defence(s, b, 'R'));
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
  for (let turn = 0; turn < 140 && !s.over; turn++) {
    findWar();
    // берег укрепили — десант домой, остальные высаживаются
    for (const l of (s.landings ?? []).filter((x) => x.owner === 'R')) if (!s.over) act({ type: l.troops > defence(s, l.to, 'R') * 1.1 + 1 ? 'land' : 'recall', landing: l.id });
    // угроза Парижу: враги рядом с ним и рядом с его соседями (Париж теперь окружён своими провинциями)
    const near = [...new Set((['fra', ...NEIGHBORS.fra] as RegionId[]).flatMap((id) => foes(id)))];
    const threat = Math.max(0, ...near.map((id) => s.regions[id].troops));
    while (s.step !== 1) act({ type: 'cycleAmount' });
    while (s.reserve > 0 && s.regions.fra.troops < threat + 3) act(tap('fra'));
    if (s.reserve > 0) {
      act({ type: 'cycleAmount' });
      act({ type: 'cycleAmount' });
      const front = ownedBy(s, 'R')
        .filter((id) => id !== 'fra' && foes(id).length)
        .sort((a, b) => s.regions[b].troops - s.regions[a].troops);
      act(tap(front[0] ?? 'fra'));
    }
    act({ type: 'mode', mode: 'march' });
    for (const id of ownedBy(s, 'R')) {
      if (s.over || !canMarch(s, id)) continue;
      // из одной земли — в несколько сторон: половиной, если её хватает, иначе всеми (Париж — только половиной)
      for (let tries = 0; tries < 6 && !s.over && canMarch(s, id); tries++) {
        const target = foes(id).find((n) => !WINTER_LANDS.includes(n) || s.turn % 4 !== 0);
        if (!target) break;
        const enough = () => marchSize(s, id) > defence(s, target, 'R') * 1.1 + 1;
        if (s.share !== 'half') act({ type: 'cycleAmount' });
        if (!enough() && id !== 'fra') act({ type: 'cycleAmount' });
        if (!enough()) break;
        act(tap(id));
        act(tap(target));
      }
    }
    // кого не взять из одной земли — общим ударом из нескольких (Париж остаётся в стороне)
    const hard = [...new Set(ownedBy(s, 'R').flatMap(foes))].filter((n) => !WINTER_LANDS.includes(n) || s.turn % 4 !== 0);
    for (const target of hard) {
      if (s.over || s.regions[target].owner === 'R') continue;
      if (s.share !== 'all') act({ type: 'cycleAmount' });
      act(tap(target));
      for (const id of assault(s)?.from ?? []) if (id === 'fra' || (crossing(s, id, target) && landFoe(id))) act({ type: 'aside', region: id });
      const from = assault(s)?.from ?? [];
      if (from.length > 1 && from.reduce((sum, id) => sum + marchSize(s, id), 0) > defence(s, target, 'R') * 1.1 + 1) act({ type: 'assault' });
      else act({ type: 'deselect' });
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

it('баланс: бот выигрывает не всегда, но регулярно', () => {
  const games = Array.from({ length: 200 }, (_, i) => botGame(i * 7919 + 1));
  const rate = games.filter((g) => g.dialog === 'victory').length / games.length;
  console.log(`доля побед бота: ${Math.round(rate * 100)}%`);
  expect(rate).toBeGreaterThan(0.2);
  expect(rate).toBeLessThan(0.7);
}, 240_000);
