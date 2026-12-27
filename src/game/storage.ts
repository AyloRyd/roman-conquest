import { migrate } from './engine';
import type { FactionId, GameState, ScenarioId } from './types';

// v2: 29 земель, союзы и Египетский поход — старые сохранения не подходят
const SAVE_KEY = 'roman_save_v2';
const BEST_KEY: Record<ScenarioId, string> = { europe: 'roman_best_v3', seven: 'roman_best_seven', egypt: 'roman_best_egypt', north: 'roman_best_north', thirty: 'roman_best_thirty' };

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
/** Рекорды тех времён, когда ход был сезоном, пересчитываются в месяцы. */
const OLD_BEST: Partial<Record<ScenarioId, string>> = { europe: 'roman_best_v2' };
export const loadBest = (scenario: ScenarioId, f: FactionId = 'R') =>
  attempt(() => {
    const old = Number(OLD_BEST[scenario] && localStorage.getItem(bestKey(scenario, f).replace(BEST_KEY[scenario], OLD_BEST[scenario]!)));
    return Number(localStorage.getItem(bestKey(scenario, f))) || (old ? old * 3 - 2 : null);
  }, null);
export const saveBest = (scenario: ScenarioId, f: FactionId, turn: number) =>
  attempt(() => localStorage.setItem(bestKey(scenario, f), String(turn)), undefined);

/** Спрятал ли игрок боковую панель. */
const PANEL_KEY = 'roman_panel_hidden';
export const loadHidden = () => attempt(() => localStorage.getItem(PANEL_KEY) === '1', false);
export const saveHidden = (hidden: boolean) => attempt(() => localStorage.setItem(PANEL_KEY, hidden ? '1' : ''), undefined);
