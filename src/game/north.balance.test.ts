import { expect, it } from 'vitest';
import { apply, newGame } from './engine';

const GAMES = 60;

/** Наблюдателю достаётся далёкий Дагестан: ни в одну войну он не вступает, всё решает компьютер. */
it(`Северная война и испанское наследство без игрока кончается как в истории в 80–95% из ${GAMES} партий`, () => {
  let historic = 0;
  const why: Record<string, number> = {};
  for (let seed = 1; seed <= GAMES; seed++) {
    const s = newGame(seed, 'north', ['PRU']);
    s.regions.dag = { owner: 'PRU', troops: 0 };
    while (!s.over && !s.astray) apply(s, { type: 'endTurn' });
    if (!s.astray) historic++;
    else why[`${s.turn}: ${s.astray}`] = (why[`${s.turn}: ${s.astray}`] ?? 0) + 1;
  }
  console.log(`как в истории: ${historic} из ${GAMES}`, why);
  expect(historic / GAMES).toBeGreaterThanOrEqual(0.8);
  expect(historic / GAMES).toBeLessThanOrEqual(0.95);
}, 1_200_000);
