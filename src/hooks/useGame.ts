import { useCallback, useEffect, useReducer, useState } from 'react';
import { newGame, reduce } from '../game/engine';
import { loadBest, loadGame, saveBest, saveGame } from '../game/storage';
import type { ScenarioId } from '../game/types';

export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

const loadBests = () => ({ europe: loadBest('europe'), egypt: loadBest('egypt') });

/** Партия + автосохранение, рекорды и вибрация. */
export function useGame() {
  const [saved] = useState(loadGame);
  const [state, dispatch] = useReducer(reduce, saved, (s) => s ?? newGame(randomSeed()));
  const [started, setStarted] = useState(false);
  const [bests, setBests] = useState(loadBests);
  const best = bests[state.scenario];

  useEffect(() => {
    if (started) saveGame(state);
  }, [state, started]);

  const won = state.over && state.dialog === 'victory';
  useEffect(() => {
    if (won && (best === null || state.turn < best)) {
      saveBest(state.scenario, state.turn);
      setBests((b) => ({ ...b, [state.scenario]: state.turn }));
    }
  }, [won, best, state.turn, state.scenario]);

  const { notice } = state;
  useEffect(() => {
    if (notice?.vibrate) navigator.vibrate?.(notice.vibrate);
  }, [notice]);

  const restart = useCallback(
    (scenario: ScenarioId = state.scenario) => {
      dispatch({ type: 'new', seed: randomSeed(), scenario });
      setStarted(true);
    },
    [state.scenario],
  );
  const resume = useCallback(() => setStarted(true), []);

  return { state, dispatch, started, hasSave: saved !== null, best, bests, restart, resume };
}
