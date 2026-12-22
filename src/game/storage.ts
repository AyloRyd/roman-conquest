import { REGION_IDS } from './data';
import type { GameState } from './types';

// v2: 26 земель и союзы — старые сохранения и рекорды с 20 землями не подходят
const SAVE_KEY = 'roman_save_v2';
const BEST_KEY = 'roman_best_v2';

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
    return s && REGION_IDS.every((id) => s.regions[id]) && Array.isArray(s.unions) && !s.over ? { ...s, notice: null } : null;
  }, null);

export const loadBest = () => attempt(() => Number(localStorage.getItem(BEST_KEY)) || null, null);
export const saveBest = (turn: number) => attempt(() => localStorage.setItem(BEST_KEY, String(turn)), undefined);
