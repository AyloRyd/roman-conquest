// Комната игры по сети: чистая логика без Cloudflare, чтобы её можно было проверять тестами.
import { PLAYABLE, REGION_IDS } from '../../src/game/data';
import { me, newGame, reduce } from '../../src/game/engine';
import type { Action, FactionId, GameState, RegionId, ScenarioId } from '../../src/game/types';

export interface Seat {
  /** Секрет игрока: хранится в его браузере, другим не показываем. */
  id: string;
  name: string;
  faction: FactionId | null;
}

export interface Room {
  code: string;
  scenario: ScenarioId;
  /** id хозяина комнаты: он начинает игру. */
  host: string;
  seats: Seat[];
  game: GameState | null;
}

export type ClientMsg =
  | { t: 'hello'; id: string; name: string }
  | { t: 'pick'; faction: FactionId | null }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  | { t: 'skip' };

export interface PublicRoom {
  code: string;
  scenario: ScenarioId;
  seats: { name: string; faction: FactionId | null; online: boolean; host: boolean }[];
  game: GameState | null;
}

export type ServerMsg = { t: 'state'; room: PublicRoom; you: number } | { t: 'error'; text: string };

export const MAX_SEATS = 12;
/** Ход игрока из сообщения: только то, что можно делать в свой ход, и только с настоящими значениями. Окна закрывает каждый у себя. */
function move(action: unknown): Action | null {
  if (!action || typeof action !== 'object') return null;
  const a = action as Record<string, unknown>;
  if (a.type === 'tap' && REGION_IDS.includes(a.region as RegionId)) return { type: 'tap', region: a.region as RegionId };
  if (a.type === 'mode' && (a.mode === 'deploy' || a.mode === 'march')) return { type: 'mode', mode: a.mode };
  if (a.type === 'cycleAmount' || a.type === 'endTurn') return { type: a.type };
  return null;
}

export const createRoom = (code: string, scenario: ScenarioId): Room => ({ code, scenario, host: '', seats: [], game: null });

export const publicRoom = (room: Room, online: Set<string>): PublicRoom => ({
  code: room.code,
  scenario: room.scenario,
  seats: room.seats.map((seat) => ({ name: seat.name, faction: seat.faction, online: online.has(seat.id), host: seat.id === room.host })),
  game: room.game,
});

const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 20) : '') || 'Игрок';

/** Применяет сообщение игрока. Возвращает новую комнату или текст ошибки. */
export function handle(room: Room, id: string, msg: ClientMsg, online: Set<string>, seed: number): Room | string {
  const seat = room.seats.find((s) => s.id === id);

  if (msg.t === 'hello') {
    const name = cleanName(msg.name);
    if (seat) return { ...room, seats: room.seats.map((s) => (s === seat ? { ...s, name } : s)) };
    if (room.seats.length >= MAX_SEATS) return 'Комната заполнена';
    return { ...room, host: room.host || id, seats: [...room.seats, { id, name, faction: null }] };
  }
  if (!seat) return 'Сначала представься';

  if (msg.t === 'pick') {
    if (room.game) return 'Игра уже идёт';
    const { faction } = msg;
    if (faction !== null) {
      if (!PLAYABLE[room.scenario].includes(faction)) return 'За эту державу играть нельзя';
      if (room.seats.some((s) => s !== seat && s.faction === faction)) return 'Эту державу уже взяли';
    }
    return { ...room, seats: room.seats.map((s) => (s === seat ? { ...s, faction } : s)) };
  }

  if (msg.t === 'start') {
    if (room.game) return 'Игра уже идёт';
    if (id !== room.host) return 'Начинает хозяин комнаты';
    const taken = new Set(room.seats.map((s) => s.faction));
    const players = PLAYABLE[room.scenario].filter((f) => taken.has(f));
    if (!taken.has('R')) return 'Кто-то должен играть за Романа';
    if (players.length < 2) return 'Нужно хотя бы два игрока';
    return { ...room, game: newGame(seed, room.scenario, players) };
  }

  const { game } = room;
  if (!game) return 'Игра ещё не началась';
  if (game.over) return 'Игра окончена';

  if (msg.t === 'skip') {
    // хозяин пропускает ход игрока, который ушёл из сети
    if (id !== room.host) return 'Пропустить ход может только хозяин комнаты';
    const absent = room.seats.find((s) => s.faction === me(game));
    if (absent && online.has(absent.id)) return 'Этот игрок в сети';
    return { ...room, game: reduce(game, { type: 'endTurn' }) };
  }

  if (msg.t === 'act') {
    if (seat.faction !== me(game)) return 'Сейчас не твой ход';
    const action = move(msg.action);
    if (!action) return 'Так ходить нельзя';
    return { ...room, game: reduce(game, action) };
  }
  return 'Непонятное сообщение';
}
