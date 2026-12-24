import { useCallback, useEffect, useReducer, useState } from 'react';
import { newGame, reduce } from '../game/engine';
import { loadBest, loadGame, saveBest, saveGame } from '../game/storage';
import type { FactionId, ScenarioId } from '../game/types';

export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);


/** Партия + автосохранение, рекорды и вибрация. */
export function useGame() {
  const [saved] = useState(loadGame);
  const [state, dispatch] = useReducer(reduce, saved, (s) => s ?? newGame(randomSeed()));
  const [started, setStarted] = useState(false);
  /** В этой вкладке уже играли: сохранённая партия — та, что в памяти. */
  const [touched, setTouched] = useState(false);
  const power = state.players[0];
  const best = loadBest(state.scenario, power);
  // рекорд до этой партии: иначе окно победы сравнит её саму с собой
  const [before, setBefore] = useState(best);

  useEffect(() => {
    if (started) saveGame(state);
  }, [state, started]);

  const won = state.over && state.dialog === 'victory';
  useEffect(() => {
    if (won && (before === null || state.turn < before)) saveBest(state.scenario, power, state.turn);
  }, [won, before, power, state.turn, state.scenario]);

  const { notice } = state;
  useEffect(() => {
    if (notice?.vibrate) navigator.vibrate?.(notice.vibrate);
  }, [notice]);

  const restart = useCallback(
    (scenario: ScenarioId = state.scenario, f: FactionId = power) => {
      setBefore(loadBest(scenario, f));
      dispatch({ type: 'new', seed: randomSeed(), scenario, players: [f] });
      setTouched(true);
      setStarted(true);
    },
    [state.scenario, power],
  );
  const resume = useCallback(() => {
    setTouched(true);
    setStarted(true);
  }, []);
  /** В главное меню: партия сохранена, её можно продолжить. */
  const leave = useCallback(() => setStarted(false), []);

  return { state, dispatch, started, hasSave: (saved !== null || touched) && !state.over, best: before, restart, resume, leave };
}
