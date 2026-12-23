import { useState } from 'react';
import { FACTIONS, PLAYABLE, SCENARIOS } from '../game/data';
import type { ScenarioId } from '../game/types';
import { ChatBox, NameEdit, rename } from './ChatBox';
import { type ClientMsg, createRoom, normalizeCode, type PublicRoom, roomLink, saveName, savedName, type Status } from '../net/online';

/** Вход в игру по сети: имя, новая комната или код друга. */
interface StartProps {
  /** Код из ссылки друга. */
  code: string;
  onEnter: (code: string, name: string) => void;
  onBack: () => void;
}

export function OnlineStart({ code: linked, onEnter, onBack }: StartProps) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(linked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const who = name.trim() || 'Игрок';

  const create = async (scenario: ScenarioId) => {
    setBusy(true);
    setError('');
    try {
      saveName(who);
      onEnter(await createRoom(scenario), who);
    } catch {
      setError('Сервер не отвечает. Проверь интернет и попробуй ещё раз.');
      setBusy(false);
    }
  };

  return (
    <div className="title-screen lobby">
      <h2>🌐 Игра по сети</h2>
      <label className="field">
        Твоё имя
        <input value={name} maxLength={20} placeholder="Игрок" onChange={(e) => setName(e.target.value)} />
      </label>
      <button className="big" disabled={busy} onClick={() => create('europe')}>
        ⚔️ Новая комната: Европа
      </button>
      <button className="big sec" disabled={busy} onClick={() => create('egypt')}>
        🐫 Новая комната: Египет
      </button>
      <div className="join">
        <input
          value={code}
          placeholder="КОД"
          aria-label="Код комнаты"
          autoCapitalize="characters"
          onChange={(e) => setCode(normalizeCode(e.target.value))}
        />
        <button
          className="big sec"
          disabled={code.length !== 5}
          onClick={() => {
            saveName(who);
            onEnter(code, who);
          }}
        >
          Войти
        </button>
      </div>
      {error && <div className="lobby-error">{error}</div>}
      <button className="link" onClick={onBack}>
        ← Назад
      </button>
    </div>
  );
}

const STATUS: Record<Status, string> = {
  connecting: 'Подключаемся…',
  open: '',
  offline: 'Связь пропала, переподключаемся…',
  gone: 'Такой комнаты нет: возможно, она закрылась или в коде ошибка.',
};

interface RoomProps {
  room: PublicRoom | null;
  you: number;
  status: Status;
  send: (msg: ClientMsg) => void;
  onLeave: () => void;
}

/** Комната до начала игры: игроки выбирают державы, хозяин начинает. */
export function RoomLobby({ room, you, status, send, onLeave }: RoomProps) {
  const [copied, setCopied] = useState(false);
  if (!room) {
    return (
      <div className="title-screen lobby">
        <p>{STATUS[status] || 'Подключаемся…'}</p>
        <button className="link" onClick={onLeave}>
          ← Назад
        </button>
      </div>
    );
  }
  const mine = room.seats[you];
  const host = mine?.host;
  const owner = (f: string) => room.seats.find((s) => s.faction === f);
  const picked = room.seats.filter((s) => s.faction).length;
  const ready = !!owner('R') && picked >= 2;
  const share = async () => {
    const url = roomLink(room.code);
    try {
      if (navigator.share) await navigator.share({ title: 'Роман: игра по сети', text: `Заходи в комнату ${room.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // отменили «Поделиться»
    }
  };

  return (
    <div className="title-screen lobby">
      <h2>{SCENARIOS[room.scenario].name}</h2>
      <div className="code">
        Код комнаты: <b>{room.code}</b>
      </div>
      <button className="big sec" onClick={share}>
        {copied ? '✅ Ссылка скопирована' : '🔗 Позвать друзей'}
      </button>
      {STATUS[status] && <div className="lobby-error">{STATUS[status]}</div>}

      {mine && <NameEdit name={mine.name} onSave={(name) => rename(send, name)} />}

      <h3>Выбери державу</h3>
      <div className="powers">
        {PLAYABLE[room.scenario].map((f) => {
          const seat = owner(f);
          const me = seat === mine;
          return (
            <button
              key={f}
              className={me ? 'power on' : 'power'}
              disabled={!!seat && !me}
              onClick={() => send({ t: 'pick', faction: me ? null : f })}
            >
              <i style={{ background: FACTIONS[f].color }} />
              <span>{f === 'R' ? 'Роман (Франция)' : FACTIONS[f].name}</span>
              <small>{seat ? seat.name : 'свободно'}</small>
            </button>
          );
        })}
      </div>

      <div className="seats">
        {room.seats.map((s, i) => (
          <span key={i} className={s.online ? 'seat' : 'seat off'}>
            {s.host && '👑 '}
            {s.name}
            {i === you && ' (ты)'}
            {!s.faction && ' · смотрит'}
          </span>
        ))}
      </div>

      {host ? (
        <button className="big" disabled={!ready} onClick={() => send({ t: 'start' })}>
          ▶ Начать игру
        </button>
      ) : (
        <p className="hint">Игру начнёт хозяин комнаты 👑</p>
      )}
      {host && !ready && <p className="hint">Нужен Роман и ещё хотя бы одна держава. Остальными правит компьютер.</p>}
      <div className="lobby-chat">
        <ChatBox room={room} you={you} send={send} />
      </div>
      <button className="link" onClick={onLeave}>
        ← Выйти из комнаты
      </button>
    </div>
  );
}
