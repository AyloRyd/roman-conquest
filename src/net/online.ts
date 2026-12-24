import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, FactionId, GameState, ScenarioId } from '../game/types';
import type { Reaction } from './emoji';

/** Адрес сервера задаётся при сборке; без него игры по сети нет. */
export const SERVER: string | undefined = import.meta.env.VITE_SERVER_URL?.replace(/\/$/, '') || undefined;

export interface PublicRoom {
  code: string;
  scenario: ScenarioId;
  seats: { name: string; faction: FactionId | null; online: boolean; host: boolean }[];
  game: GameState | null;
  chat: { id: number; seat: number; text: string; at: number; /** Кто поставил каждую реакцию: номера мест. */ reactions?: Partial<Record<Reaction, number[]>> }[];
}

export type ClientMsg =
  | { t: 'hello'; id: string; name: string }
  | { t: 'pick'; faction: FactionId | null }
  | { t: 'start' }
  | { t: 'act'; action: Action }
  /** Ответ на предложение мира или союза: можно и не в свой ход. */
  | { t: 'answer'; offer: number; accept: boolean }
  | { t: 'skip' }
  | { t: 'chat'; text: string }
  /** Поставить реакцию или снять свою. */
  | { t: 'react'; line: number; emoji: Reaction };

type ServerMsg = { t: 'state'; room: PublicRoom; you: number } | { t: 'error'; text: string };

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
export function useRoom(code: string, name: string) {
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [you, setYou] = useState(-1);
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      setStatus(retry ? 'offline' : 'connecting');
      const ws = new WebSocket(`${SERVER!.replace(/^http/, 'ws')}/rooms/${code}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        retry = 0;
        setStatus('open');
        // имя могли сменить в комнате: при переподключении берём последнее
        ws.send(JSON.stringify({ t: 'hello', id: playerId(), name: savedName() || name } satisfies ClientMsg));
      };
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data as string) as ServerMsg;
        if (msg.t === 'state') {
          setRoom(msg.room);
          setYou(msg.you);
        } else setError((e) => ({ id: (e?.id ?? 0) + 1, text: msg.text }));
      };
      ws.onclose = (event) => {
        if (stopped) return;
        if (event.code === 4404) return setStatus('gone');
        setStatus('offline');
        timer = setTimeout(connect, Math.min(10000, 500 * 2 ** retry++));
      };
    };
    connect();
    // телефон проснулся — сразу переподключаемся, не дожидаясь таймера
    const wake = () => {
      if (document.visibilityState === 'visible' && socket.current?.readyState === WebSocket.CLOSED) {
        clearTimeout(timer);
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      socket.current?.close();
    };
  }, [code, name]);

  const send = useCallback((msg: ClientMsg) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  }, []);

  return { room, you, status, error, send };
}
