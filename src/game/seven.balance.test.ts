import { expect, it } from 'vitest';
import { newGame, reduce } from './engine';

const GAMES = 100;

/** Турция под началом человека только наблюдает: всю войну в Европе ведёт компьютер. */
it(`Семилетняя война без игрока кончается как в истории в 80–95% из ${GAMES} партий`, () => {
  let historic = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    let s = newGame(seed, 'seven', ['OTT']);
    while (!s.over) s = reduce(s, { type: 'endTurn' });
    if (!s.astray) historic++;
  }
  console.log(`как в истории: ${historic} из ${GAMES}`);
  expect(historic / GAMES).toBeGreaterThanOrEqual(0.8);
  expect(historic / GAMES).toBeLessThanOrEqual(0.95);
}, 1_200_000);
