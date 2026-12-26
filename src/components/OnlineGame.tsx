import { useCallback, useEffect, useRef, useState } from 'react';
import { FACTIONS } from '../game/data';
import { sideName } from '../game/diplomacy';
import { me, turnsLeft } from '../game/engine';
import { DIALOGS, MULTI_RULES, rulesOf } from '../game/texts';
import type { Action, FactionId, GameState, RegionId } from '../game/types';
import type { ClientMsg, PublicRoom, Status } from '../net/online';
import { ChatBox } from './ChatBox';
import { Offers } from './Diplomacy';
import { Field, useDesk } from './Field';
import { Flag } from './Flag';
import { Icon } from './Icon';
import { Claims, JoinGame, MyCode } from './JoinGame';
import { Modal, type ModalProps } from './Modal';
import { SnowToggle } from './SnowToggle';
import { noticeText } from './Toast';

interface Props {
  room: PublicRoom & { game: GameState };
  you: number;
  /** Личный код своего места. */
  personal?: string;
  status: Status;
  error: { id: number; text: string } | null;
  send: (msg: ClientMsg) => void;
  onLeave: () => void;
}

/** Партия по сети: состояние приходит с сервера, свои ходы уходят туда же. Окна и просмотр земель — у каждого свои. */
export function OnlineGame({ room, you, personal, status, error, send, onLeave }: Props) {
  const game = room.game;
  const mine = room.seats[you]?.faction ?? null;
  const turnOf = me(game);
  const myTurn = !game.over && mine === turnOf;
  /** Решает за комнату: хозяин, а если его нет — первый игрок в сети. */
  const chief = room.chief === you;
  const seatOf = (f: FactionId) => room.seats.find((s) => s.faction === f);
  const names = Object.fromEntries(room.seats.filter((s) => s.faction).map((s) => [s.faction, s.name]));

  const [viewed, setViewed] = useState<RegionId | null>(null);
  const [menu, setMenu] = useState(false);
  const [joining, setJoining] = useState(!mine && !game.over);
  /** Ждём чужого хода: время от времени спрашиваем, не ушёл ли игрок из сети. */
  const waits = !game.over && !myTurn && !!seatOf(turnOf)?.online;
  useEffect(() => {
    if (!waits) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && send({ t: 'look' }), 60_000);
    return () => clearInterval(timer);
  }, [waits, send]);
  const desk = useDesk('chat');
  const [intro, setIntro] = useState(game.turn === 1 && game.current === 0);
  const [elba, setElba] = useState(false);
  const [toast, setToast] = useState<GameState['notice']>(null);
  const toastId = useRef(0);
  const say = useCallback((text: string, vibrate?: number[]) => {
    setToast({ id: ++toastId.current, text, vibrate });
    if (vibrate) navigator.vibrate?.(vibrate);
  }, []);

  // сюжетные сцены: сервер копит их в очереди, каждый листает у себя
  const seen = useRef<number | null>(null);
  seen.current ??= game.turn === 1 && game.current === 0 ? 0 : game.stories.length;
  seen.current = Math.min(seen.current, game.stories.length);
  const [, rerender] = useState(0);
  const story = game.stories[seen.current];

  const lastNotice = useRef<number | null>(null);
  const elbaUsed = useRef(game.elbaUsed);
  useEffect(() => {
    if (game.elbaUsed && !elbaUsed.current) setElba(true);
    elbaUsed.current = game.elbaUsed;
  }, [game.elbaUsed]);

  useEffect(() => {
    // сервер присылает партию и на чужие сообщения: одно уведомление показываем один раз
    if (!game.notice || game.notice.id === lastNotice.current) return;
    lastNotice.current = game.notice.id;
    const text = noticeText(game.notice, mine);
    if (text) say(text, game.notice.vibrate);
  }, [game.notice, mine, say]);
  useEffect(() => {
    if (error) say(`⚠️ ${error.text}`);
  }, [error, say]);
  // чат: сколько не прочитано и всплывашка с новым сообщением, пока шторка закрыта
  const lastChat = room.chat.at(-1)?.id ?? 0;
  const [read, setRead] = useState(lastChat);
  const { chatOpen } = desk;
  useEffect(() => {
    if (chatOpen) setRead(lastChat);
  }, [chatOpen, lastChat]);
  const seenChat = useRef(lastChat);
  useEffect(() => {
    const line = room.chat.at(-1);
    if (line && line.id > seenChat.current && line.seat !== you && !chatOpen) say(`💬 ${room.seats[line.seat]?.name ?? 'Игрок'}: ${line.text}`, [15]);
    seenChat.current = lastChat;
  }, [lastChat, room.chat, room.seats, you, chatOpen, say]);
  const unread = room.chat.filter((line) => line.id > read && line.seat !== you).length;

  useEffect(() => {
    if (myTurn) say('🎺 Твой ход!', [40, 60, 40]);
    else setViewed(null);
  }, [myTurn, game.turn, say]);

  const dispatch = useCallback(
    (action: Action) => {
      if (action.type === 'tap' && !myTurn) return setViewed((v) => (v === action.region ? null : action.region));
      if (action.type === 'deselect' && !myTurn) return setViewed(null);
      if (myTurn && action.type !== 'closeDialog' && action.type !== 'new') send({ t: 'act', action });
    },
    [myTurn, send],
  );
  // чужой ход: показываем карту без чужого выделения, но со своим просмотром
  const shown: GameState = myTurn ? game : { ...game, selected: null, viewed, party: undefined, mode: 'deploy', reserve: 0 };

  const turnSeat = seatOf(turnOf);
  const waiting = myTurn ? undefined : (
    <>
      <Flag side={turnOf} />
      <div>
      <h2>
        Ходит {turnSeat?.name}
        {turnSeat && !turnSeat.online && ' (не в сети)'}
      </h2>
      <p>
      {FACTIONS[turnOf].name}. {mine ? (game.out.includes(mine) ? 'Твоя держава выбыла, но смотреть можно.' : 'Жди своего хода. Землю можно нажать, чтобы посмотреть.') : 'Ты смотришь партию.'}
      </p>
      {!mine && !game.over && (
        <button className="quiet" onClick={() => setJoining(true)}>
          <Icon name="flag" /> Вступить в игру
        </button>
      )}
      {chief && turnSeat && !turnSeat.online && (
        <button className="quiet" onClick={() => send({ t: 'skip' })}>
          <Icon name="skip" /> Пропустить его ход
        </button>
      )}
      </div>
    </>
  );

  let modal: ModalProps | null = null;
  if (game.over) {
    const w = game.winner;
    const winners = game.winners ?? (w ? [w] : []);
    const list = winners.map((f) => `${sideName(f)}${seatOf(f) ? ` (${seatOf(f)!.name})` : ''}`).join(', ');
    const base =
      winners.length > 1
        ? { title: mine && winners.includes(mine) ? 'Победа союза! 🏆' : 'Победил союз', text: `${game.scenario === 'seven' && turnsLeft(game) === 1 ? 'Мир подписан, своего добились несколько держав' : 'Европа принадлежит союзу'}, ходов: ${game.turn}.\n\nПобедители: ${list}.` }
        : w && w === mine
        ? w === 'R'
          ? DIALOGS.victory(game, null)
          : { title: 'Победа! 🏆', text: `${FACTIONS[w].name} побеждает, ходов: ${game.turn}. Европа запомнит это имя.` }
        : w
          ? { title: `Победа: ${FACTIONS[w].name}`, text: `Победил игрок ${seatOf(w)?.name ?? ''}, ходов: ${game.turn}.` }
          : game.dialog === 'treaty' ? DIALOGS.treaty(game, null, mine) : DIALOGS.defeat(game);
    modal = { ...base, button: 'В главное меню', onOk: onLeave };
  } else if (joining && !mine) modal = null;
  else if (intro) modal = { ...DIALOGS.intro(game, null, mine ?? 'R'), onOk: () => setIntro(false) };
  else if (story)
    modal = {
      ...story,
      onOk: () => {
        seen.current! += 1;
        rerender((n) => n + 1);
      },
    };
  else if (elba) modal = { ...DIALOGS.elba(), onOk: () => setElba(false) };

  return (
    <Field
      desk={desk}
      game={game}
      shown={shown}
      dispatch={dispatch}
      viewer={mine}
      names={names}
      waiting={waiting}
      notice={toast}
      onMenu={() => setMenu(true)}
      chat={{ unread, body: <ChatBox room={room} you={you} send={send} focus={desk.sheet} /> }}
      offers={
        !game.over && (
          <>
            <Claims room={room} you={you} send={send} />
            {mine && <Offers game={game} viewer={mine} names={names} onAnswer={(offer, accept, counter) => send({ t: 'answer', offer, accept, ...(counter ? { counter } : {}) })} />}
          </>
        )
      }
    >
      {status !== 'open' && (
        <div className="net-status">
          <Icon name="wifi" /> Связь пропала, переподключаемся…
        </div>
      )}
      {modal && <Modal face={mine ?? 'R'} {...modal} />}
      {joining && !mine && !game.over && <JoinGame room={room} you={you} send={send} onClose={() => setJoining(false)} />}
      {menu && (
        <Modal
          title={`Комната ${room.code}`}
          sections={[
            { title: 'Игра по сети', text: MULTI_RULES },
            ...rulesOf(game.scenario),
          ]}
          button="Продолжить"
          onOk={() => setMenu(false)}
          extra={{ label: 'Выйти из комнаты', onClick: onLeave }}
        >
          {mine && personal && <MyCode room={room.code} personal={personal} />}
          <SnowToggle />
        </Modal>
      )}
    </Field>
  );
}
