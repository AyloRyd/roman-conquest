import { expect, it } from 'vitest';
import { NEIGHBORS } from './data';
import { canMarch, marchSize, newGame, ownedBy, reduce } from './engine';
import type { Action, RegionId } from './types';

// отдельным файлом: 200 партий идут около минуты, vitest гоняет файлы параллельно
const tap = (region: RegionId): Action => ({ type: 'tap', region });

/** Простой бот: прикрывает Францию, остальное шлёт на слабейшего соседа. */
function botGame(seed: number) {
  let s = newGame(seed);
  const act = (a: Action) => (s = reduce(s, a));
  const foes = (id: RegionId) =>
    NEIGHBORS[id].filter((n) => s.regions[n].owner !== 'R').sort((a, b) => s.regions[a].troops - s.regions[b].troops);
  for (let turn = 0; turn < 140 && !s.over; turn++) {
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
      if (s.share !== (id === 'fra' ? 'half' : 'all')) act({ type: 'cycleAmount' });
      const [target] = foes(id);
      if (!target || marchSize(s, id) <= s.regions[target].troops + 1 || (target === 'rus' && s.turn % 4 === 0)) continue;
      act(tap(id));
      act(tap(target));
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
