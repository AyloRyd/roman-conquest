import { useEffect, useRef, useState } from 'react';
import { FACTIONS } from '../game/data';
import { type ClientMsg, playerId, type PublicRoom, saveName } from '../net/online';

/** Сменить имя: тот же hello, сервер переименует место. */
export const rename = (send: (msg: ClientMsg) => void, name: string) => {
  saveName(name);
  send({ t: 'hello', id: playerId(), name });
};

const MAX = 300;
const time = (at: number) => new Date(at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });

/** Сообщения комнаты и поле ввода. Подходит и для лобби, и для шторки в игре. */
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

  return (
    <div className="chat">
      <div className="chat-list" ref={list}>
        {room.chat.length === 0 && <p className="chat-empty">Тут пока тихо. Напиши первым!</p>}
        {room.chat.map((line) => {
          const seat = room.seats[line.seat];
          const color = seat?.faction ? FACTIONS[seat.faction].color : '#9a8a64';
          return (
            <div key={line.id} className={line.seat === you ? 'chat-line mine' : 'chat-line'}>
              <b style={{ color }}>
                <i style={{ background: color }} />
                {seat?.name ?? 'Игрок'}
              </b>
              <span>{line.text}</span>
              <small>{time(line.at)}</small>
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
        <button type="submit" disabled={!text.trim()} aria-label="Отправить">
          ➤
        </button>
      </form>
    </div>
  );
}

/** Шторка с чатом во время игры. */
export function ChatSheet(props: { room: PublicRoom; you: number; send: (msg: ClientMsg) => void; open: boolean; onClose: () => void }) {
  const { open, onClose } = props;
  return (
    <>
      <div className={open ? 'shade open' : 'shade'} onClick={onClose} />
      <section className={open ? 'sheet chat-sheet open' : 'sheet chat-sheet'} aria-hidden={!open}>
        <div className="grab" />
        <h4>
          💬 Чат комнаты <button onClick={onClose}>Закрыть</button>
        </h4>
        {props.room.seats[props.you] && (
          <div className="chat-me">
            <NameEdit name={props.room.seats[props.you].name} onSave={(name) => rename(props.send, name)} />
          </div>
        )}
        <ChatBox room={props.room} you={props.you} send={props.send} focus={open} />
      </section>
    </>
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
        Ты: <b>{name}</b> ✏️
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
