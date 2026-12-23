import { useEffect, useRef, useState } from 'react';
import { FACTIONS } from '../game/data';
import { Icon } from './Icon';
import { type ClientMsg, playerId, type PublicRoom, saveName } from '../net/online';

/** Сменить имя: тот же hello, сервер переименует место. */
export const rename = (send: (msg: ClientMsg) => void, name: string) => {
  saveName(name);
  send({ t: 'hello', id: playerId(), name });
};

const MAX = 300;
const time = (at: number) => new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });

/** Сообщения комнаты и поле ввода. Подходит и для комнаты, и для боковой панели, и для шторки. */
export function ChatBox({ room, you, send, focus }: { room: PublicRoom; you: number; send: (msg: ClientMsg) => void; focus?: boolean }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const last = room.chat.at(-1)?.id;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last]);
  useEffect(() => {
    if (focus) input.current?.focus({ preventScroll: true });
  }, [focus]);

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    send({ t: 'chat', text: clean });
    setText('');
  };

  const me = room.seats[you];
  return (
    <div className="chat">
      {me && <NameEdit name={me.name} onSave={(name) => rename(send, name)} />}
      <div className="chat-list" ref={list}>
        {room.chat.length === 0 && (
          <div className="chat-empty">
            <Icon name="letter" />
            <p>Сообщений ещё нет. Предложи союз или пригрози войной.</p>
          </div>
        )}
        {room.chat.map((line) => {
          const seat = room.seats[line.seat];
          const color = seat?.faction ? FACTIONS[seat.faction].color : '#9a8a64';
          return (
            <div key={line.id} className={line.seat === you ? 'chat-line mine' : 'chat-line'}>
              <header>
                <i className="swatch" style={{ background: color }} />
                <b>{seat?.name ?? 'Игрок'}</b>
                <small>{time(line.at)}</small>
              </header>
              <p>{line.text}</p>
            </div>
          );
        })}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          ref={input}
          value={text}
          maxLength={MAX}
          placeholder="Сообщение…"
          aria-label="Сообщение в чат"
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="brass" disabled={!text.trim()} aria-label="Отправить">
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

/** Своё имя в комнате: нажал — поменял. Сервер узнаёт игрока по id и просто переименовывает место. */
export function NameEdit({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  if (!editing)
    return (
      <button
        className="name-edit"
        onClick={() => {
          setValue(name === 'Игрок' ? '' : name);
          setEditing(true);
        }}
      >
        Ты в комнате <b>{name}</b> <Icon name="edit" />
      </button>
    );
  const save = () => {
    const clean = value.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (clean && clean !== name) onSave(clean);
    setEditing(false);
  };
  return (
    <form
      className="name-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={20}
        placeholder="Твоё имя"
        aria-label="Твоё имя"
        enterKeyHint="done"
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
      />
    </form>
  );
}
