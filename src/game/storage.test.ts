import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame, reduce } from './engine';
import { loadBest, loadGame, loadHidden, loadSnow, saveBest, saveGame, saveHidden, saveSnow } from './storage';
import type { GameState } from './types';

/** Память браузера: в тестах её нет. */
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
let store = memory();
beforeEach(() => vi.stubGlobal('localStorage', (store = memory())));
afterEach(() => vi.unstubAllGlobals());

const KEY = 'roman_save_v2';

describe('сохранение партии', () => {
  it('партия открывается такой же и идёт дальше так же', () => {
    const s = reduce(newGame(4), { type: 'endTurn' });
    saveGame(s);
    const loaded = loadGame()!;
    expect({ ...loaded, notice: null }).toEqual({ ...JSON.parse(JSON.stringify(s)), notice: null });
    expect(reduce(loaded, { type: 'endTurn' }).regions).toEqual(reduce(s, { type: 'endTurn' }).regions);
  });

  it('законченная партия стирается', () => {
    saveGame(newGame(4));
    saveGame({ ...newGame(4), over: true });
    expect(store.data.size).toBe(0);
    store.setItem(KEY, JSON.stringify({ ...newGame(4), over: true }));
    expect(loadGame()).toBeNull();
  });

  it('пустое, испорченное и чужое сохранение не ломает игру', () => {
    expect(loadGame()).toBeNull();
    for (const text of ['{', 'null', '5', '{}', '{"regions":{}}']) {
      store.setItem(KEY, text);
      expect(loadGame(), text).toBeNull();
    }
  });

  it('сохранение до игры на нескольких: играет один Роман', () => {
    const old = JSON.parse(JSON.stringify(newGame(4))) as Partial<GameState>;
    for (const key of ['players', 'current', 'out', 'winner'] as const) delete old[key];
    store.setItem(KEY, JSON.stringify(old));
    expect(loadGame()).toMatchObject({ players: ['R'], current: 0, out: [], winner: null });
  });

  it('память браузера закрыта: играем без сохранений', () => {
    const closed = () => {
      throw new Error('нельзя');
    };
    vi.stubGlobal('localStorage', { getItem: closed, setItem: closed, removeItem: closed });
    expect(() => saveGame(newGame(4))).not.toThrow();
    expect([loadGame(), loadBest('europe'), loadSnow(), loadHidden()]).toEqual([null, null, true, false]);
  });
});

it('рекорд у каждой державы и каждого похода свой, настройки запоминаются', () => {
  expect(loadBest('europe')).toBeNull();
  saveBest('europe', 'R', 40);
  saveBest('europe', 'PRU', 55);
  expect([loadBest('europe'), loadBest('europe', 'PRU'), loadBest('europe', 'AUT'), loadBest('egypt')]).toEqual([40, 55, null, null]);
  saveSnow(false);
  saveHidden(true);
  expect([loadSnow(), loadHidden()]).toEqual([false, true]);
});
