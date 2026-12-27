import { useState } from 'react';
import { FACTIONS, PLAYABLE, SCENARIOS } from '../game/data';
import type { ScenarioId } from '../game/types';
import { CHAPTER_IDS, chapterOf } from '../game/chapters';
import { Atlas, AtlasView, eraOf } from './Atlas';
import { ChatBox } from './ChatBox';
import { Face, Flag } from './Flag';
import { Icon } from './Icon';
import { Portrait } from './Portrait';
import { Tent } from './Tent';
import { type ClientMsg, createRoom, type PublicRoom, readCode, roomLink, saveName, savedName, savedRooms, type Status } from '../net/online';

/** Вход в игру по сети: имя, новая комната или код друга. */
interface StartProps {
  /** Код из ссылки друга. */
  code: string;
  onEnter: (code: string, name: string, key?: string) => void;
  onBack: () => void;
}

export function OnlineStart({ code: linked, onEnter, onBack }: StartProps) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(linked);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved] = useState(savedRooms);
  const entry = readCode(code);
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
    <Tent className="title">
      <div className="hero">
        <Portrait />
        <h1>Роман</h1>
        <p>Игра по сети</p>
      </div>
      <div className="folder">
        {saved.length > 0 && (
          <>
            <h2>Вернуться в партию</h2>
            <div className="back-rooms">
              {saved.map((r) => (
                <button key={r.code} className="pick" onClick={() => onEnter(r.code, who)}>
                  <Face side={r.faction} />
                  <b>{r.faction === 'R' ? 'Франция Романа' : FACTIONS[r.faction].name}</b>
                  <small>
                    {SCENARIOS[r.scenario].name}, ход {r.turn}, комната {r.code}
                  </small>
                </button>
              ))}
            </div>
          </>
        )}
        <label className="field">
          Твоё имя
          <input value={name} maxLength={20} placeholder="Игрок" onChange={(e) => setName(e.target.value)} />
        </label>
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            if (!entry) return;
            saveName(who);
            onEnter(entry.code, who, entry.key);
          }}
        >
          <label htmlFor="room-code">Код комнаты или личный код</label>
          <span className="join">
            <input id="room-code" className="code" value={code} placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" maxLength={20} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="brass" disabled={!entry}>
              Войти
            </button>
          </span>
        </form>
        <h2>Или создай свою комнату</h2>
        <div className="campaigns">
          {(['europe', 'seven', ...CHAPTER_IDS, 'egypt'] as const).map((id) => (
            <button key={id} className="campaign" disabled={busy} onClick={() => create(id)}>
              <span className="thumb">
                {id === 'seven' || chapterOf(id) ? <Atlas era={eraOf(id)} view={chapterOf(id)?.card.view ?? '380 330 420 300'} /> : <AtlasView view={id === 'europe' ? '170 400 420 300' : '560 760 420 300'} />}
              </span>
              <span className="about">
                <b>{SCENARIOS[id].name}</b>
                <small>Держав для игроков: {PLAYABLE[id].length}</small>
              </span>
              <Icon name="next" />
            </button>
          ))}
        </div>
        {error && (
          <p className="lobby-error" role="alert">
            <Icon name="warn" /> {error}
          </p>
        )}
        <div className="more">
          <button className="quiet" onClick={onBack}>
            <Icon name="back" /> Назад
          </button>
        </div>
      </div>
    </Tent>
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
      <Tent className="title">
        <div className="hero">
          <Portrait />
        </div>
        <div className="folder">
          <h2>{status === 'gone' ? 'Комната не найдена' : 'Входим в комнату'}</h2>
          <p>{STATUS[status] || 'Подключаемся…'}</p>
          <div className="more">
            <button className="quiet" onClick={onLeave}>
              <Icon name="back" /> Назад
            </button>
          </div>
        </div>
      </Tent>
    );
  }
  const mine = room.seats[you];
  const host = mine?.host;
  const owner = (f: string) => room.seats.find((s) => s.faction === f);
  const picked = room.seats.filter((s) => s.faction).length;
  const leader = PLAYABLE[room.scenario].includes('R');
  const ready = (!leader || !!owner('R')) && picked >= 2;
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

  const lit = room.seats.flatMap((s) => (s.faction ? [s.faction] : []));
  return (
    <div className="room">
      <header className="room-head">
        <button className="round" aria-label="Выйти из комнаты" onClick={onLeave}>
          <Icon name="back" />
        </button>
        <h1>{SCENARIOS[room.scenario].name}</h1>
        <div className="room-code">
          <span>Код комнаты</span>
          <b>{room.code}</b>
        </div>
        <button className="quiet" onClick={share}>
          <Icon name={copied ? 'check' : 'link'} /> {copied ? 'Ссылка скопирована' : 'Позвать друзей'}
        </button>
      </header>
      <main className="room-main">
        <div className="room-map">
          <Atlas view={room.scenario === 'egypt' ? '330 560 700 480' : '60 260 760 560'} lit={lit} era={eraOf(room.scenario)} />
        </div>
        {STATUS[status] && (
          <p className="lobby-error" role="alert">
            <Icon name="warn" /> {STATUS[status]}
          </p>
        )}
        <h2>Выбери державу</h2>
        <div className="picks">
          {PLAYABLE[room.scenario].map((f) => {
            const seat = owner(f);
            const me = !!seat && seat === mine;
            return (
              <button key={f} className="pick" aria-pressed={me} disabled={!!seat && !me} onClick={() => send({ t: 'pick', faction: me ? null : f })}>
                <Face side={f} />
                <b>{f === 'R' ? 'Франция Романа' : FACTIONS[f].name}</b>
                <small>{me ? 'твоя' : seat ? seat.name : 'свободна'}</small>
              </button>
            );
          })}
        </div>
      </main>
      <aside className="room-side">
        <section className="guests">
          <h2>В комнате</h2>
          <ul>
            {room.seats.map((s, i) => s.gone ? null : (
              <li key={i} className={s.online ? '' : 'off'}>
                {s.faction ? <Flag side={s.faction} /> : <span className="flag none" />}
                <b>
                  {s.name}
                  {i === you && ' (ты)'}
                </b>
                {s.host && <Icon name="crown" />}
                <small>{!s.online ? 'не в сети' : s.faction ? FACTIONS[s.faction].name : 'смотрит'}</small>
              </li>
            ))}
          </ul>
        </section>
        <ChatBox room={room} you={you} send={send} />
      </aside>
      <footer className="room-foot">
        <p>
          {!host
            ? 'Игру начнёт хозяин комнаты, у него корона.'
            : ready
              ? 'Всё готово. Свободными державами правит компьютер.'
              : leader
                ? 'Нужны Роман и ещё хотя бы одна держава. Свободными правит компьютер.'
                : 'Нужны хотя бы две державы. Свободными правит компьютер.'}
        </p>
        {host && (
          <button className="brass" disabled={!ready} onClick={() => send({ t: 'start' })}>
            Начать игру <Icon name="next" />
          </button>
        )}
      </footer>
    </div>
  );
}
