import { useState } from 'react';
import { FACTIONS, PLAYABLE } from '../game/data';
import { joinBar, ownedBy } from '../game/engine';
import type { FactionId, GameState } from '../game/types';
import { type ClientMsg, normalizeKey, type PublicRoom, personalCode, personalLink, prettyKey } from '../net/online';
import { Face } from './Flag';
import { Icon } from './Icon';
import { Modal } from './Modal';

type LiveRoom = PublicRoom & { game: GameState };
type Send = (msg: ClientMsg) => void;

/** Зритель посреди партии: сесть за державу компьютера, попроситься на место ушедшего или вернуться на своё по личному коду. */
export function JoinGame({ room, you, send, onClose }: { room: LiveRoom; you: number; send: Send; onClose: () => void }) {
  const [code, setCode] = useState('');
  const { game } = room;
  const all = PLAYABLE[game.scenario];
  const free = all.filter((f) => !joinBar(game, f));
  const left = room.seats.filter((s) => s.faction && !s.online && !game.out.includes(s.faction));
  const asked = room.claims.find((c) => c.seat === you)?.faction;
  const chief = room.seats[room.chief];
  const about = (f: FactionId) => `Земель: ${ownedBy(game, f).length}`;
  return (
    <Modal title="Партия уже идёт" face={game.players[0]} button="Просто смотреть" onOk={onClose} onEscape={onClose}>
      <div className="join-game">
        <h3>Сядь за державу компьютера</h3>
        {free.length ? (
          <div className="picks">
            {free.map((f) => (
              <button key={f} className="pick" onClick={() => send({ t: 'join', faction: f })}>
                <Face side={f} />
                <b>{f === 'R' ? 'Франция Романа' : FACTIONS[f].name}</b>
                <small>{about(f)}</small>
              </button>
            ))}
          </div>
        ) : (
          <p>Свободных держав не осталось.</p>
        )}
        {left.length > 0 && (
          <>
            <h3>Или замени того, кто ушёл</h3>
            <div className="picks">
              {left.map((s) => (
                <button key={s.faction} className="pick" aria-pressed={asked === s.faction} disabled={asked === s.faction || !chief} onClick={() => send({ t: 'join', faction: s.faction! })}>
                  <Face side={s.faction!} />
                  <b>{FACTIONS[s.faction!].name}</b>
                  <small>{asked === s.faction ? 'ждём ответа' : `Играл: ${s.name}`}</small>
                </button>
              ))}
            </div>
            <p>{chief ? `Разрешить должен ${chief.name}.` : 'Разрешить некому: никого из игроков сейчас нет в сети.'}</p>
          </>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send({ t: 'resume', key: normalizeKey(code) });
          }}
        >
          <label htmlFor="my-key">Уже играешь здесь с другого устройства? Введи личный код, он в меню игры на том устройстве.</label>
          <span className="join">
            <input id="my-key" className="code" value={code} placeholder="XXXX-XXXX" autoCapitalize="characters" autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="quiet" disabled={normalizeKey(code).length !== 8}>
              Вернуться
            </button>
          </span>
        </form>
      </div>
    </Modal>
  );
}

/** Просьбы сесть на место ушедших: их видит тот, кто сейчас решает. */
export function Claims({ room, you, send }: { room: PublicRoom; you: number; send: Send }) {
  if (room.chief !== you) return null;
  return room.claims.map(({ seat, faction }) => (
    <section key={seat} className="offer" role="alert">
      <p>
        <Icon name="people" /> <b>{room.seats[seat].name}</b> хочет играть вместо ушедшего: {FACTIONS[faction].name} ({room.seats.find((s) => s.faction === faction)?.name}).
      </p>
      <div className="deeds">
        <button className="peace" onClick={() => send({ t: 'admit', seat, accept: true })}>
          Пустить
        </button>
        <button className="break" onClick={() => send({ t: 'admit', seat, accept: false })}>
          Отказать
        </button>
      </div>
    </section>
  ));
}

/** Личный код в меню: по нему та же держава открывается на другом устройстве. */
export function MyCode({ room, personal }: { room: string; personal: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = personalLink(room, personal);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Роман: моя партия', url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // отменили «Поделиться»
    }
  };
  return (
    <section className="my-code">
      <h3>Играть с другого устройства</h3>
      <p>
        Открой там личную ссылку или введи код <b>{personalCode(room, personal)}</b> в «Игре по сети». Никому его не давай: по нему ходят за тебя.
      </p>
      <button className="quiet" aria-label={`Личная ссылка, код ${prettyKey(personal)}`} onClick={copy}>
        <Icon name={copied ? 'check' : 'link'} /> {copied ? 'Ссылка скопирована' : 'Личная ссылка'}
      </button>
    </section>
  );
}
