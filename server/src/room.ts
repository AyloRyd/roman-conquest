// Комната игры по сети: чистая логика без Cloudflare, чтобы её можно было проверять тестами.
import { FACTIONS, PLAYABLE, REGION_IDS } from '../../src/game/data';
import { forbidden, livingSides, validDemand } from '../../src/game/diplomacy';
import { me, newGame, reduce } from '../../src/game/engine';
import type { Action, FactionId, GameState, RegionId, ScenarioId } from '../../src/game/types';
import { type Reaction, REACTIONS } from '../../src/net/emoji';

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
  /** Последние сообщения чата; в старых комнатах поля нет. */
  chat?: ChatLine[];
}

export interface ChatLine {
  id: number;
  /** Номер места: имя и держава берутся из seats. */
  seat: number;
  text: string;
  at: number;
  /** Реакции: какие места поставили каждую; без реакций поля нет. */
  reactions?: Partial<Record<Reaction, number[]>>;
}

export type ClientMsg =
  | { t: 'hello'; id: string; name: string }
  | { t: 'pick'; faction: FactionId | null }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  | { t: 'answer'; offer: number; accept: boolean }
  | { t: 'skip' }
  | { t: 'chat'; text: string }
  | { t: 'react'; line: number; emoji: Reaction };

export interface PublicRoom {
  code: string;
  scenario: ScenarioId;
  seats: { name: string; faction: FactionId | null; online: boolean; host: boolean }[];
  game: GameState | null;
  chat: ChatLine[];
}

export type ServerMsg = { t: 'state'; room: PublicRoom; you: number } | { t: 'error'; text: string };

export const MAX_SEATS = 12;
export const CHAT_KEEP = 100;
export const CHAT_MAX = 300;
/** Не чаще одного сообщения в секунду с одного места. */
const CHAT_GAP = 1000;
/** Ход игрока из сообщения: только то, что можно делать в свой ход, и только с настоящими значениями. Окна закрывает каждый у себя. */
function move(game: GameState, action: unknown): Action | null {
  if (!action || typeof action !== 'object') return null;
  const a = action as Record<string, unknown>;
  if (a.type === 'tap' && REGION_IDS.includes(a.region as RegionId)) return { type: 'tap', region: a.region as RegionId };
  if (a.type === 'mode' && (a.mode === 'deploy' || a.mode === 'march')) return { type: 'mode', mode: a.mode };
  if (a.type === 'cycleAmount' || a.type === 'endTurn' || a.type === 'deselect') return { type: a.type };
  if (a.type === 'share' && (a.share === 'all' || a.share === 'half' || a.share === 'third')) return { type: 'share', share: a.share };
  if (a.type === 'aside' && REGION_IDS.includes(a.region as RegionId)) return { type: 'aside', region: a.region as RegionId };
  if (a.type === 'assault') return { type: 'assault' };
  const land = (id: unknown) => REGION_IDS.includes(id as RegionId);
  if (a.type === 'lend' && land(a.region) && FACTIONS[a.to as FactionId]) return { type: 'lend', region: a.region as RegionId, to: a.to as FactionId };
  if (a.type === 'reclaim' && land(a.region)) return { type: 'reclaim', region: a.region as RegionId };
  if (a.type === 'peace' && typeof a.side === 'string' && livingSides(game).includes(a.side)) {
    const demand = a.demand ?? [];
    if (!Array.isArray(demand) || !demand.every(land) || !validDemand(game, a.side, demand)) return null;
    return { type: 'peace', side: a.side, demand };
  }
  // сторона — только из тех, что есть на карте; можно ли это сейчас, решает движок
  if ((a.type === 'declare' || a.type === 'ally' || a.type === 'break' || a.type === 'passage' || a.type === 'close') && typeof a.side === 'string' && livingSides(game).includes(a.side))
    return { type: a.type, side: a.side };
  return null;
}

export const createRoom = (code: string, scenario: ScenarioId): Room => ({ code, scenario, host: '', seats: [], game: null });

export const publicRoom = (room: Room, online: Set<string>): PublicRoom => ({
  code: room.code,
  scenario: room.scenario,
  seats: room.seats.map((seat) => ({ name: seat.name, faction: seat.faction, online: online.has(seat.id), host: seat.id === room.host })),
  game: room.game,
  chat: room.chat ?? [],
});

const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 20) : '') || 'Игрок';

/** Применяет сообщение игрока. Возвращает новую комнату или текст ошибки. */
export function handle(room: Room, id: string, msg: ClientMsg, online: Set<string>, seed: number, now = Date.now()): Room | string {
  const seat = room.seats.find((s) => s.id === id);

  if (msg.t === 'hello') {
    const name = cleanName(msg.name);
    if (seat) return { ...room, seats: room.seats.map((s) => (s === seat ? { ...s, name } : s)) };
    if (room.seats.length >= MAX_SEATS) return 'Комната заполнена';
    return { ...room, host: room.host || id, seats: [...room.seats, { id, name, faction: null }] };
  }
  if (!seat) return 'Сначала представься';

  if (msg.t === 'chat') {
    // пишут все, кто в комнате, и до игры, и во время, и зрители
    const text = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX).replace(/[\uD800-\uDBFF]$/, '') : ''; // эмодзи на границе не режем пополам
    if (!text) return 'Пустое сообщение';
    const chat = room.chat ?? [];
    const index = room.seats.indexOf(seat);
    const last = chat.findLast((line) => line.seat === index);
    if (last && now - last.at < CHAT_GAP) return 'Не так быстро';
    const line = { id: (chat.at(-1)?.id ?? 0) + 1, seat: index, text, at: now };
    return { ...room, chat: [...chat, line].slice(-CHAT_KEEP) };
  }

  if (msg.t === 'react') {
    // второе нажатие снимает реакцию
    const chat = room.chat ?? [];
    const line = chat.find((l) => l.id === msg.line);
    if (!line) return 'Этого сообщения уже нет';
    if (!REACTIONS.includes(msg.emoji)) return 'Такой реакции нет';
    const index = room.seats.indexOf(seat);
    const { [msg.emoji]: who = [], ...others } = line.reactions ?? {};
    const next = who.includes(index) ? who.filter((n) => n !== index) : [...who, index];
    const reactions = next.length ? { ...line.reactions, [msg.emoji]: next } : others;
    return { ...room, chat: chat.map((l) => (l === line ? { ...l, reactions } : l)) };
  }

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

  if (msg.t === 'answer') {
    // отвечает адресат, в любой момент, пока предложение живо
    const offer = game.offers.find((o) => o.id === msg.offer);
    if (!offer) return 'Предложение уже не действует';
    if (seat.faction !== offer.to) return 'Это предложение не тебе';
    if (typeof msg.accept !== 'boolean') return 'Непонятное сообщение';
    return { ...room, game: reduce(game, { type: 'answer', offer: offer.id, accept: msg.accept }) };
  }

  if (msg.t === 'act') {
    if (seat.faction !== me(game)) return 'Сейчас не твой ход';
    const action = move(game, msg.action);
    if (!action) return 'Так ходить нельзя';
    if ('side' in action) {
      const no = forbidden(game, action.type, me(game), action.side);
      if (no) return no;
    }
    return { ...room, game: reduce(game, action) };
  }
  return 'Непонятное сообщение';
}
