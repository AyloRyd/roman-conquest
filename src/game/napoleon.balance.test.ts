import { expect, it } from 'vitest';
import { apply, newGame } from './engine';

const GAMES = 60;

/** Наблюдателю достаётся далёкая Мекка: ни в одну войну он не вступает, всё решает компьютер. */
it(`Наполеоновские войны без игрока кончаются как в истории в 80–95% из ${GAMES} партий`, () => {
  let historic = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const s = newGame(seed, 'europe', ['POL']);
    s.regions.hej = { owner: 'POL', troops: 0 };
    while (!s.over && !s.astray) apply(s, { type: 'endTurn' });
    if (!s.astray) historic++;
  }
  console.log(`как в истории: ${historic} из ${GAMES}`);
  expect(historic / GAMES).toBeGreaterThanOrEqual(0.8);
  expect(historic / GAMES).toBeLessThanOrEqual(0.95);
}, 1_200_000);
