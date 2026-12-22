import { useCallback, useEffect, useReducer, useState } from 'react';
import { newGame, reduce } from '../game/engine';
import { loadBest, loadGame, saveBest, saveGame } from '../game/storage';

export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

/** Партия + автосохранение, рекорд и вибрация. */
export function useGame() {
  const [saved] = useState(loadGame);
  const [state, dispatch] = useReducer(reduce, saved, (s) => s ?? newGame(randomSeed()));
  const [started, setStarted] = useState(false);
  const [best, setBest] = useState(loadBest);

  useEffect(() => {
    if (started) saveGame(state);
  }, [state, started]);

  const won = state.over && state.dialog === 'victory';
  useEffect(() => {
    if (won && (best === null || state.turn < best)) {
      saveBest(state.turn);
      setBest(state.turn);
    }
  }, [won, best, state.turn]);

  const { notice } = state;
  useEffect(() => {
    if (notice?.vibrate) navigator.vibrate?.(notice.vibrate);
  }, [notice]);

  const restart = useCallback(() => {
    dispatch({ type: 'new', seed: randomSeed() });
    setStarted(true);
  }, []);
  const resume = useCallback(() => setStarted(true), []);

  return { state, dispatch, started, hasSave: saved !== null, best, restart, resume };
}
