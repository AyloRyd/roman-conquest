import { migrate } from './engine';
import type { FactionId, GameState, ScenarioId } from './types';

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
    const valid = s && s.regions && Array.isArray(s.unions) && Array.isArray(s.stories) && s.scenario;
    // сохранения до игры на нескольких: один игрок, Роман
    const solo: Partial<GameState> = { players: ['R'], current: 0, out: [], winner: null };
    // сохранения до раздела на провинции: новые земли достаются хозяевам старых
    return valid && !s.over ? migrate({ ...solo, ...s, notice: null } as GameState) : null;
  }, null);

/** Движется ли снег над Россией: настройка этого устройства, по умолчанию да. */
const SNOW_KEY = 'roman_snow';
export const loadSnow = () => attempt(() => localStorage.getItem(SNOW_KEY) !== 'still', true);
export const saveSnow = (moving: boolean) => attempt(() => localStorage.setItem(SNOW_KEY, moving ? 'moving' : 'still'), undefined);

/** Рекорд у каждой державы свой; у Романа — под прежним ключом. */
const bestKey = (scenario: ScenarioId, f: FactionId) => BEST_KEY[scenario] + (f === 'R' ? '' : `_${f}`);
export const loadBest = (scenario: ScenarioId, f: FactionId = 'R') => attempt(() => Number(localStorage.getItem(bestKey(scenario, f))) || null, null);
export const saveBest = (scenario: ScenarioId, f: FactionId, turn: number) =>
  attempt(() => localStorage.setItem(bestKey(scenario, f), String(turn)), undefined);

/** Какие боковые панели игрок спрятал. */
const SIDES_KEY = 'roman_hidden_sides';
export const loadHidden = (): string[] => attempt(() => (localStorage.getItem(SIDES_KEY) ?? '').split(','), []);
export const saveHidden = (sides: string[]) => attempt(() => localStorage.setItem(SIDES_KEY, sides.join(',')), undefined);
