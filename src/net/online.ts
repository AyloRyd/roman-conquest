import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, FactionId, GameState, ScenarioId, Terms } from '../game/types';
import type { Reaction } from './emoji';

/** Адрес сервера задаётся при сборке; без него игры по сети нет. */
export const SERVER: string | undefined = import.meta.env.VITE_SERVER_URL?.replace(/\/$/, '') || undefined;

export interface PublicRoom {
  code: string;
  scenario: ScenarioId;
  seats: { name: string; faction: FactionId | null; online: boolean; host: boolean; /** Игрок пересел, место пустует. */ gone?: boolean }[];
  game: GameState | null;
  chat: { id: number; seat: number; text: string; at: number; /** Кто поставил каждую реакцию: номера мест. */ reactions?: Partial<Record<Reaction, number[]>> }[];
  /** Просьбы сесть на место ушедших. */
  claims: { seat: number; faction: FactionId }[];
  /** Номер места того, кто сейчас решает за комнату; -1 — никого нет. */
  chief: number;
}

export type ClientMsg =
  /** Пустое имя — оставить прежнее. С личным кодом — сесть на своё место с нового устройства. */
  | { t: 'hello'; id: string; name: string; key?: string }
  | { t: 'resume'; key: string }
  /** Напомнить состояние: кто-то мог уйти из сети молча. */
  | { t: 'look' }
  /** Сесть за державу посреди партии. */
  | { t: 'join'; faction: FactionId }
  /** Пустить просящего на место ушедшего. */
  | { t: 'admit'; seat: number; accept: boolean }
  | { t: 'pick'; faction: FactionId | null }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  /** Ответ на предложение мира или союза: можно и не в свой ход. */
  | { t: 'answer'; offer: number; accept: boolean; counter?: Terms }
  | { t: 'skip' }
  | { t: 'chat'; text: string }
  /** Поставить реакцию или снять свою. */
  | { t: 'react'; line: number; emoji: Reaction };

type ServerMsg = { t: 'state'; room: PublicRoom; you: number; key?: string } | { t: 'error'; text: string };

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // без хранилища id живёт до перезагрузки
    }
  },
};

/** Секрет игрока: по нему сервер узнаёт его после переподключения. */
let memoryId: string | null = null;
export function playerId() {
  const saved = store.get('roman_player_id');
  if (saved) return saved;
  memoryId ??= crypto.randomUUID();
  store.set('roman_player_id', memoryId);
  return memoryId;
}
export const savedName = () => store.get('roman_name') ?? '';
export const saveName = (name: string) => store.set('roman_name', name);

export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const roomLink = (code: string) => `${location.origin}${location.pathname}?room=${code}`;

/** Личный код места: восемь знаков, показываем как XXXX-XXXX. */
export const normalizeKey = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-8);
export const prettyKey = (key: string) => `${key.slice(0, 4)}-${key.slice(4)}`;
/** Комната и личный код вместе: этого хватает, чтобы вернуться. */
export const personalCode = (room: string, key: string) => `${room}-${prettyKey(key)}`;
/** Код после решётки: в запросы к сайту он не попадает. */
export const personalLink = (room: string, key: string) => `${roomLink(room)}#${key}`;
/** Что ввели в поле кода: только комната или комната с личным кодом. */
export function readCode(text: string): { code: string; key?: string } | null {
  const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 5) return { code: clean };
  return clean.length === 13 ? { code: clean.slice(0, 5), key: clean.slice(5) } : null;
}

/** Партии, в которых это устройство за кого-то играет. */
export interface SavedRoom {
  code: string;
  faction: FactionId;
  scenario: ScenarioId;
  turn: number;
  at: number;
}
const WEEK = 7 * 24 * 60 * 60 * 1000;
export function savedRooms(): SavedRoom[] {
  try {
    const list = JSON.parse(store.get('roman_rooms') ?? '[]') as SavedRoom[];
    // сервер хранит брошенную комнату неделю
    return list.filter((r) => Date.now() - r.at < WEEK);
  } catch {
    return [];
  }
}
const forgetRoom = (code: string) => store.set('roman_rooms', JSON.stringify(savedRooms().filter((r) => r.code !== code)));
function rememberRoom(room: PublicRoom, you: number) {
  const faction = room.seats[you]?.faction;
  if (!room.game || !faction || room.game.over) return forgetRoom(room.code);
  const entry: SavedRoom = { code: room.code, faction, scenario: room.scenario, turn: room.game.turn, at: Date.now() };
  store.set('roman_rooms', JSON.stringify([entry, ...savedRooms().filter((r) => r.code !== room.code)].slice(0, 5)));
}

/** Как часто проверяем связь и сколько ждём ответа. */
const PING_MS = 40_000;
const PONG_MS = 8_000;

export async function createRoom(scenario: ScenarioId): Promise<string> {
  const res = await fetch(`${SERVER}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario }),
  });
  const body = (await res.json()) as { code?: string; error?: string };
  if (!res.ok || !body.code) throw new Error(body.error ?? 'Сервер не ответил');
  return body.code;
}

export type Status = 'connecting' | 'open' | 'offline' | 'gone';

/** Подключение к комнате: переподключается сам, пока комната существует. */
export function useRoom(code: string, name: string, key?: string) {
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [you, setYou] = useState(-1);
  /** Личный код своего места: для входа с другого устройства. */
  const [personal, setPersonal] = useState<string>();
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;
    /** Личный код нужен один раз: дальше сервер узнаёт это устройство сам. */
    let ticket = key;
    let seated = false;
    const hello = () => {
      // пока шла партия, имя могли сменить и с другого устройства: своё место называем один раз
      const fresh = seated || ticket ? '' : savedName() || name;
      socket.current?.send(JSON.stringify({ t: 'hello', id: playerId(), name: fresh, key: ticket } satisfies ClientMsg));
    };
    /** Соединение бывает мёртвым, хотя числится открытым: спрашиваем и, если молчит, подключаемся заново. */
    const ping = () => {
      const ws = socket.current;
      if (ws?.readyState !== WebSocket.OPEN) return;
      ws.send('ping');
      clearTimeout(pong);
      pong = setTimeout(() => {
        if (stopped || socket.current !== ws) return;
        ws.onclose = ws.onmessage = null;
        ws.close();
        clearTimeout(timer);
        retry = 1;
        connect();
      }, PONG_MS);
    };

    const connect = () => {
      setStatus(retry ? 'offline' : 'connecting');
      const ws = new WebSocket(`${SERVER!.replace(/^http/, 'ws')}/rooms/${code}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus('open');
        ws.send('ping');
        hello();
      };
      ws.onmessage = (event) => {
        clearTimeout(pong);
        if (event.data === 'pong') return;
        const msg = JSON.parse(event.data as string) as ServerMsg;
        if (msg.t === 'state') {
          setRoom(msg.room);
          setYou(msg.you);
          setPersonal(msg.key);
          if (msg.you < 0) return;
          seated = true;
          ticket = undefined;
          saveName(msg.room.seats[msg.you].name);
          rememberRoom(msg.room, msg.you);
          return;
        }
        setError((e) => ({ id: (e?.id ?? 0) + 1, text: msg.text }));
        // личный код не подошёл: входим как обычный гость
        if (ticket && !seated) {
          ticket = undefined;
          hello();
        }
      };
      ws.onclose = (event) => {
        if (stopped) return;
        clearTimeout(pong);
        if (event.code === 4404) {
          forgetRoom(code);
          return setStatus('gone');
        }
        setStatus('offline');
        timer = setTimeout(connect, Math.min(10000, 500 * 2 ** retry++));
      };
    };
    connect();
    // телефон проснулся — сразу переподключаемся, не дожидаясь таймера
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (socket.current?.readyState === WebSocket.CLOSED) {
        clearTimeout(timer);
        connect();
      } else if (socket.current?.readyState === WebSocket.OPEN) {
        // телефон спал: остальные могли видеть нас «не в сети»
        ping();
        if (seated) hello();
      }
    };
    const beat = setInterval(ping, PING_MS);
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(pong);
      clearInterval(beat);
      removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.close();
    };
  }, [code, name, key]);

  const send = useCallback((msg: ClientMsg) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  }, []);

  return { room, you, personal, status, error, send };
}
