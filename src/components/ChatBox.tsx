import { useEffect, useRef, useState } from 'react';
import { FACTIONS } from '../game/data';
import { Icon } from './Icon';
import { EMOJI, onlyEmoji, type Reaction, REACTIONS } from '../net/emoji';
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
  /** Открыт ли набор эмодзи и под каким сообщением выбирают реакцию. */
  const [picking, setPicking] = useState(false);
  const [reacting, setReacting] = useState<number | null>(null);

  // новое сообщение прокручивает вниз; реакция — только если низ и так был виден
  const atEnd = useRef(true);
  const seen = useRef(last);
  useEffect(() => {
    if (last !== seen.current || atEnd.current) list.current?.scrollTo({ top: list.current.scrollHeight });
    seen.current = last;
  }, [last, room.chat]);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reacting !== null) bar.current?.scrollIntoView({ block: 'nearest' });
  }, [reacting]);

  const react = (line: number, emoji: Reaction) => {
    send({ t: 'react', line, emoji });
    setReacting(null);
  };
  /** Эмодзи встаёт туда, где курсор. Клавиатуру на телефоне не открываем. */
  const insert = (emoji: string) => {
    const el = input.current!;
    const [from, to] = [el.selectionStart ?? text.length, el.selectionEnd ?? text.length];
    const next = text.slice(0, from) + emoji + text.slice(to);
    if (next.length > MAX) return;
    setText(next);
    requestAnimationFrame(() => el.setSelectionRange(from + emoji.length, from + emoji.length));
  };
  useEffect(() => {
    if (focus) input.current?.focus({ preventScroll: true });
  }, [focus]);

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    send({ t: 'chat', text: clean });
    setText('');
    setPicking(false);
  };

  const me = room.seats[you];
  return (
    <div className="chat">
      {me && <NameEdit name={me.name} onSave={(name) => rename(send, name)} />}
      <div
        className="chat-list"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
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
            <div key={line.id} className={line.seat === you ? 'chat-row mine' : 'chat-row'}>
              <div className={line.seat === you ? 'chat-line mine' : 'chat-line'}>
                <header>
                  <i className="swatch" style={{ background: color }} />
                  <b>{seat?.name ?? 'Игрок'}</b>
                  <small>{time(line.at)}</small>
                </header>
                <p className={onlyEmoji(line.text) ? 'big' : undefined}>{line.text}</p>
              </div>
              <button className="react" aria-label="Поставить реакцию" aria-expanded={reacting === line.id} onClick={() => setReacting(reacting === line.id ? null : line.id)}>
                <Icon name="smile" />
              </button>
              {reacting === line.id && (
                <div className="react-bar" ref={bar} role="group" aria-label="Реакция">
                  {REACTIONS.map((emoji) => (
                    <button key={emoji} aria-label={`Реакция ${emoji}`} aria-pressed={!!line.reactions?.[emoji]?.includes(you)} onClick={() => react(line.id, emoji)}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              {line.reactions && Object.keys(line.reactions).length > 0 && (
                <div className="reactions">
                  {REACTIONS.filter((emoji) => line.reactions![emoji]).map((emoji) => {
                    const who = line.reactions![emoji]!;
                    const names = who.map((n) => (n === you ? 'ты' : (room.seats[n]?.name ?? 'Игрок'))).join(', ');
                    return (
                      <button key={emoji} title={names} aria-label={`${emoji}: ${names}`} aria-pressed={who.includes(you)} onClick={() => react(line.id, emoji)}>
                        {emoji} <b>{who.length}</b>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {picking && (
        <div className="emoji" role="group" aria-label="Эмодзи">
          {EMOJI.map((emoji) => (
            <button key={emoji} type="button" onClick={() => insert(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}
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
        <button type="button" className="smile" aria-label="Эмодзи" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          <Icon name="smile" />
        </button>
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
