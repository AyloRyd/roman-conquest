// Комната игры по сети: чистая логика без Cloudflare, чтобы её можно было проверять тестами.
import { FACTIONS, PLAYABLE, REGION_IDS } from '../../src/game/data';
import { bloc, conquered, forbidden, livingSides, validDemand, validGive } from '../../src/game/diplomacy';
import { join, joinBar, me, newGame, reduce } from '../../src/game/engine';
import type { Action, FactionId, GameState, RegionId, ScenarioId, Terms } from '../../src/game/types';
import { type Reaction, REACTIONS } from '../../src/net/emoji';

export interface Seat {
  /** Секрет игрока: хранится в его браузере, другим не показываем. */
  id: string;
  name: string;
  faction: FactionId | null;
  /** Личный код: по нему игрок садится на своё место с другого устройства. Виден только ему. */
  key?: string;
  /** Другие устройства этого игрока. */
  also?: string[];
  /** Хозяин места пересел на другое; само место остаётся, чтобы не сбились номера в чате. */
  gone?: boolean;
}

/** Просьба сесть на место ушедшего игрока. */
export interface Claim {
  seat: number;
  faction: FactionId;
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
  claims?: Claim[];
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
  | { t: 'hello'; id: string; name: string; key?: string }
  /** Напомнить состояние: кто-то мог уйти из сети молча. */
  | { t: 'look' }
  | { t: 'resume'; key: string }
  | { t: 'join'; faction: FactionId }
  | { t: 'admit'; seat: number; accept: boolean }
  | { t: 'pick'; faction: FactionId | null }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  | { t: 'answer'; offer: number; accept: boolean; counter?: Terms }
  | { t: 'skip' }
  | { t: 'chat'; text: string }
  | { t: 'react'; line: number; emoji: Reaction };

export interface PublicRoom {
  code: string;
  scenario: ScenarioId;
  seats: { name: string; faction: FactionId | null; online: boolean; host: boolean; gone?: boolean }[];
  game: GameState | null;
  chat: ChatLine[];
  claims: Claim[];
  /** Кто сейчас решает за комнату: хозяин, а без него — первый игрок в сети. */
  chief: number;
}

export type ServerMsg = { t: 'state'; room: PublicRoom; you: number; key?: string } | { t: 'error'; text: string };

export const MAX_SEATS = 12;
/** Вместе с покинутыми местами. */
const MAX_SEATS_EVER = 60;
const MAX_DEVICES = 5;
export const CHAT_KEEP = 100;
export const CHAT_MAX = 300;
/** Не чаще одного сообщения в секунду с одного места. */
const CHAT_GAP = 1000;
/** Условия мира из сообщения: только настоящие земли. Чьи они и можно ли их отдать, решает движок. */
function termsOf(raw: unknown): Terms | null {
  if (!raw || typeof raw !== 'object') return null;
  const { demand = [], give = [] } = raw as Record<string, unknown>;
  const lands = (x: unknown): x is RegionId[] => Array.isArray(x) && x.length <= REGION_IDS.length && x.every((id) => REGION_IDS.includes(id));
  return lands(demand) && lands(give) ? { demand, give } : null;
}
/** Ход игрока из сообщения: только то, что можно делать в свой ход, и только с настоящими значениями. Окна закрывает каждый у себя. */
function move(game: GameState, action: unknown): Action | null {
  if (!action || typeof action !== 'object') return null;
  const a = action as Record<string, unknown>;
  if (a.type === 'tap' && REGION_IDS.includes(a.region as RegionId)) return { type: 'tap', region: a.region as RegionId };
  if (a.type === 'recruit' && REGION_IDS.includes(a.region as RegionId)) return { type: 'recruit', region: a.region as RegionId };
  if (a.type === 'mode' && (a.mode === 'deploy' || a.mode === 'march')) return { type: 'mode', mode: a.mode };
  if (a.type === 'cycleAmount' || a.type === 'endTurn' || a.type === 'deselect') return { type: a.type };
  if (a.type === 'amount' && (a.amount === 'all' || (Number.isInteger(a.amount) && (a.amount as number) > 0))) return { type: 'amount', amount: a.amount as number | 'all' };
  if (a.type === 'share' && (a.share === 'all' || a.share === 'half' || a.share === 'third')) return { type: 'share', share: a.share };
  if (a.type === 'aside' && REGION_IDS.includes(a.region as RegionId)) return { type: 'aside', region: a.region as RegionId };
  if (a.type === 'assault' || a.type === 'party' || a.type === 'press') return { type: a.type };
  if ((a.type === 'land' || a.type === 'recall') && typeof a.landing === 'number') return { type: a.type, landing: a.landing };
  const land = (id: unknown) => REGION_IDS.includes(id as RegionId);
  if (a.type === 'lend' && land(a.region) && FACTIONS[a.to as FactionId]) return { type: 'lend', region: a.region as RegionId, to: a.to as FactionId };
  if (a.type === 'stand' && land(a.region)) return { type: 'stand', region: a.region as RegionId };
  if (a.type === 'supply' && land(a.region) && (a.path === null || (Array.isArray(a.path) && a.path.length <= REGION_IDS.length && a.path.every(land)))) return { type: 'supply', region: a.region as RegionId, path: a.path as RegionId[] | null };
  if (a.type === 'reclaim' && land(a.region)) return { type: 'reclaim', region: a.region as RegionId };
  if (a.type === 'peace' && typeof a.side === 'string' && (livingSides(game).includes(a.side) || conquered(game, me(game), a.side))) {
    const terms = termsOf(a);
    const foes = a.all === true ? bloc(game, me(game), a.side) : a.side;
    if (!terms || !validDemand(game, foes, terms.demand) || !validGive(game, me(game), foes, terms.give)) return null;
    return { type: 'peace', side: a.side, ...terms, ...(a.all === true ? { all: true } : {}) };
  }
  // сторона — только из тех, что есть на карте; можно ли это сейчас, решает движок
  if ((a.type === 'declare' || a.type === 'ally' || a.type === 'break' || a.type === 'passage' || a.type === 'close') && typeof a.side === 'string' && livingSides(game).includes(a.side))
    return { type: a.type, side: a.side };
  return null;
}

export const createRoom = (code: string, scenario: ScenarioId): Room => ({ code, scenario, host: '', seats: [], game: null });

/** Без похожих букв и цифр: код легко продиктовать. */
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (n) => ALPHABET[n % ALPHABET.length]).join('');
const KEY_LENGTH = 8;

const devices = (seat: Seat) => (seat.gone ? [] : [seat.id, ...(seat.also ?? [])]);
export const seatIndex = (room: Room, id: string) => room.seats.findIndex((seat) => devices(seat).includes(id));
const present = (seat: Seat, online: Set<string>) => devices(seat).some((id) => online.has(id));
const holder = (room: Room, f: FactionId) => room.seats.find((seat) => seat.faction === f);
/** Кто решает за комнату; -1 — некому. */
function chiefOf(room: Room, online: Set<string>) {
  const host = room.seats.findIndex((seat) => seat.id === room.host);
  if (host >= 0 && present(room.seats[host], online)) return host;
  return room.seats.findIndex((seat) => seat.faction && present(seat, online));
}
/** Просьбы, которые ещё имеют смысл: игрок не вернулся, а просящий на месте. */
const claimsOf = (room: Room, online: Set<string>) =>
  (room.claims ?? []).filter(({ seat, faction }) => {
    const held = holder(room, faction);
    return !!held && !present(held, online) && !room.seats[seat].faction && present(room.seats[seat], online);
  });

/** Устройство садится на место с этим личным кодом. Прежнее место освобождается, если на нём никого не осталось. */
function resume(room: Room, id: string, key: unknown): Room | string {
  const code = typeof key === 'string' ? key.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  const to = code.length === KEY_LENGTH ? room.seats.findIndex((seat) => !seat.gone && seat.key === code) : -1;
  if (to < 0) return 'Личный код не подошёл';
  const from = seatIndex(room, id);
  if (from === to) return room;
  if (from >= 0 && room.seats[from].faction && room.game) return 'У тебя уже есть держава в этой партии';
  let { host } = room;
  const seats = room.seats.map((seat, i) => {
    if (i === to) return { ...seat, also: [...(seat.also ?? []), id].slice(-MAX_DEVICES) };
    if (i !== from) return seat;
    const [first, ...also] = devices(seat).filter((x) => x !== id);
    if (seat.id === host) host = first ?? room.seats[to].id;
    return first ? { ...seat, id: first, also } : { ...seat, id: '', also: [], key: undefined, faction: null, gone: true };
  });
  return { ...room, host, seats };
}

export const publicRoom = (room: Room, online: Set<string>): PublicRoom => ({
  code: room.code,
  scenario: room.scenario,
  seats: room.seats.map((seat) => ({ name: seat.name, faction: seat.faction, online: present(seat, online), host: seat.id === room.host, gone: seat.gone })),
  game: room.game,
  chat: room.chat ?? [],
  claims: claimsOf(room, online),
  chief: chiefOf(room, online),
});

const cleanName = (name: unknown) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 20) : '') || 'Игрок';

/** Применяет сообщение игрока. Возвращает новую комнату или текст ошибки. */
export function handle(room: Room, id: string, msg: ClientMsg, online: Set<string>, seed: number, now = Date.now()): Room | string {
  const seat = room.seats[seatIndex(room, id)] as Seat | undefined;

  if (msg.t === 'hello' && msg.key) return resume(room, id, msg.key);
  if (msg.t === 'hello') {
    const name = cleanName(msg.name);
    if (seat) return { ...room, seats: room.seats.map((s) => (s === seat ? { ...s, name: msg.name ? name : s.name, key: s.key ?? newCode(KEY_LENGTH) } : s)) };
    if (room.seats.filter((s) => !s.gone).length >= MAX_SEATS || room.seats.length >= MAX_SEATS_EVER) return 'Комната заполнена';
    return { ...room, host: room.host || id, seats: [...room.seats, { id, name, faction: null, key: newCode(KEY_LENGTH) }] };
  }
  if (!seat) return 'Сначала представься';
  if (msg.t === 'resume') return resume(room, id, msg.key);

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
    if (seat.id !== room.host) return 'Начинает хозяин комнаты';
    const taken = new Set(room.seats.map((s) => s.faction));
    const players = PLAYABLE[room.scenario].filter((f) => taken.has(f));
    if (PLAYABLE[room.scenario].includes('R') && !taken.has('R')) return 'Кто-то должен играть за Романа';
    if (players.length < 2) return 'Нужно хотя бы два игрока';
    return { ...room, game: newGame(seed, room.scenario, players) };
  }

  const { game } = room;
  if (!game) return 'Игра ещё не началась';
  if (game.over) return 'Игра окончена';

  if (msg.t === 'skip') {
    // хозяин пропускает ход игрока, который ушёл из сети; ушёл и хозяин — это может другой игрок
    if (room.seats.indexOf(seat) !== chiefOf(room, online)) return 'Пропустить ход может только хозяин комнаты';
    const absent = holder(room, me(game));
    if (absent && present(absent, online)) return 'Этот игрок в сети';
    return { ...room, game: reduce(game, { type: 'endTurn' }) };
  }

  if (msg.t === 'join') {
    // сесть посреди партии: за державу компьютера — сразу, на место ушедшего — с разрешения
    if (seat.faction) return 'У тебя уже есть держава в этой партии';
    const { faction } = msg;
    if (!game.players.includes(faction)) {
      const no = joinBar(game, faction);
      return no ?? { ...room, game: join(game, faction), seats: room.seats.map((s) => (s === seat ? { ...s, faction } : s)) };
    }
    if (game.out.includes(faction)) return 'Эта держава выбыла';
    const held = holder(room, faction);
    if (!held || present(held, online)) return 'За эту державу уже играет человек';
    if (chiefOf(room, online) < 0) return 'Подтвердить некому: никого из игроков нет в сети. Если это твоё место, введи личный код';
    const index = room.seats.indexOf(seat);
    return { ...room, claims: [...(room.claims ?? []).filter((c) => c.seat !== index), { seat: index, faction }] };
  }

  if (msg.t === 'admit') {
    if (room.seats.indexOf(seat) !== chiefOf(room, online)) return 'Решает хозяин комнаты';
    const claim = claimsOf(room, online).find((c) => c.seat === msg.seat);
    if (!claim) return 'Просьба уже не действует';
    const claims = (room.claims ?? []).filter((c) => c.seat !== claim.seat);
    if (msg.accept !== true) return { ...room, claims };
    const old = holder(room, claim.faction)!;
    const next = room.seats[claim.seat];
    return {
      ...room,
      claims: claims.filter((c) => c.faction !== claim.faction),
      host: old.id === room.host ? next.id : room.host,
      seats: room.seats.map((s) => (s === old ? { ...s, faction: null } : s === next ? { ...s, faction: claim.faction } : s)),
    };
  }

  if (msg.t === 'answer') {
    // отвечает адресат, в любой момент, пока предложение живо
    const offer = game.offers.find((o) => o.id === msg.offer);
    if (!offer) return 'Предложение уже не действует';
    if (seat.faction !== offer.to) return 'Это предложение не тебе';
    if (typeof msg.accept !== 'boolean') return 'Непонятное сообщение';
    if (msg.counter === undefined) return { ...room, game: reduce(game, { type: 'answer', offer: offer.id, accept: msg.accept }) };
    const counter = termsOf(msg.counter);
    if (!counter || msg.accept) return 'Непонятное сообщение';
    return { ...room, game: reduce(game, { type: 'answer', offer: offer.id, accept: false, counter }) };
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
