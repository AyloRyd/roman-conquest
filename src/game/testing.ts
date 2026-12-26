import { free, newGame as start } from './engine';
import type { FactionId, GameState, ScenarioId } from './types';

/**
 * Только для проверок: Европа 1803 года, где история уже свернула и сразу собралась Третья коалиция.
 * На ней проверяют бой, дипломатию и всё, что от расписания не зависит.
 */
export const newGame = (seed: number, id: ScenarioId = 'europe', players: FactionId[] = ['R']): GameState => (id === 'europe' ? free(seed, players) : start(seed, id, players));
