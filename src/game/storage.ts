import { REGION_IDS } from './data';
import type { GameState, ScenarioId } from './types';

// v2: 29 земель, союзы и Египетский поход — старые сохранения не подходят
const SAVE_KEY = 'roman_save_v2';
const BEST_KEY: Record<ScenarioId, string> = { europe: 'roman_best_v2', egypt: 'roman_best_egypt' };

// Хранилище бывает недоступно (приватный режим, песочница) — тогда играем без сохранений.
const attempt = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const saveGame = (s: GameState) =>
  attempt(() => (s.over ? localStorage.removeItem(SAVE_KEY) : localStorage.setItem(SAVE_KEY, JSON.stringify(s))), undefined);

export const loadGame = (): GameState | null =>
  attempt(() => {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as GameState | null;
    const valid = s && REGION_IDS.every((id) => s.regions[id]) && Array.isArray(s.unions) && Array.isArray(s.stories) && s.scenario;
    // сохранения до игры на нескольких: один игрок, Роман
    const solo: Partial<GameState> = { players: ['R'], current: 0, out: [], winner: null };
    return valid && !s.over ? { ...solo, ...s, notice: null } : null;
  }, null);

export const loadBest = (scenario: ScenarioId) => attempt(() => Number(localStorage.getItem(BEST_KEY[scenario])) || null, null);
export const saveBest = (scenario: ScenarioId, turn: number) =>
  attempt(() => localStorage.setItem(BEST_KEY[scenario], String(turn)), undefined);
