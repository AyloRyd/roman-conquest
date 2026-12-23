import { useCallback, useEffect, useRef, useState } from 'react';
import { FACTIONS } from '../game/data';
import { sideName } from '../game/diplomacy';
import { me } from '../game/engine';
import { DIALOGS, EGYPT_RULES, MULTI_RULES, RULES } from '../game/texts';
import type { Action, FactionId, GameState, RegionId } from '../game/types';
import type { ClientMsg, PublicRoom, Status } from '../net/online';
import { BottomPanel } from './BottomPanel';
import { ChatSheet } from './ChatBox';
import { Offers } from './Diplomacy';
import { Chronicle, ChronicleList } from './Chronicle';
import { GameMap } from './GameMap';
import { Modal, type ModalProps } from './Modal';
import { SnowToggle } from './SnowToggle';
import { noticeText, Toast } from './Toast';
import { TopBar } from './TopBar';

interface Props {
  room: PublicRoom & { game: GameState };
  you: number;
  status: Status;
  error: { id: number; text: string } | null;
  send: (msg: ClientMsg) => void;
  onLeave: () => void;
}

/** Партия по сети: состояние приходит с сервера, свои ходы уходят туда же. Окна и просмотр земель — у каждого свои. */
export function OnlineGame({ room, you, status, error, send, onLeave }: Props) {
  const game = room.game;
  const mine = room.seats[you]?.faction ?? null;
  const turnOf = me(game);
  const myTurn = !game.over && mine === turnOf;
  const host = room.seats[you]?.host;
  const seatOf = (f: FactionId) => room.seats.find((s) => s.faction === f);
  const names = Object.fromEntries(room.seats.filter((s) => s.faction).map((s) => [s.faction, s.name]));

  const [viewed, setViewed] = useState<RegionId | null>(null);
  const [panel, setPanel] = useState<'menu' | 'log' | 'chat' | null>(null);
  const [bare, setBare] = useState(false);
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
  const chatOpen = panel === 'chat';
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
  const tap = useCallback((region: RegionId | null) => dispatch(region ? { type: 'tap', region } : { type: 'deselect' }), [dispatch]);
  // чужой ход: показываем карту без чужого выделения, но со своим просмотром
  const shown: GameState = myTurn ? game : { ...game, selected: null, viewed, mode: 'deploy', reserve: 0 };

  const turnSeat = seatOf(turnOf);
  const waiting = myTurn ? undefined : (
    <>
      <b>Ходит: {FACTIONS[turnOf].name}</b> · {turnSeat?.name}
      {turnSeat && !turnSeat.online && ' (не в сети)'}
      <br />
      {mine ? (game.out.includes(mine) ? 'Твоя держава выбыла, но смотреть можно.' : 'Жди своего хода. Землю можно нажать, чтобы посмотреть.') : 'Ты смотришь партию.'}
      {host && turnSeat && !turnSeat.online && (
        <>
          <br />
          <button className="skip" onClick={() => send({ t: 'skip' })}>
            ⏭ Пропустить его ход
          </button>
        </>
      )}
    </>
  );

  let modal: ModalProps | null = null;
  if (game.over) {
    const w = game.winner;
    const winners = game.winners ?? (w ? [w] : []);
    const list = winners.map((f) => `${sideName(f)}${seatOf(f) ? ` (${seatOf(f)!.name})` : ''}`).join(', ');
    const base =
      winners.length > 1
        ? { title: mine && winners.includes(mine) ? 'Победа союза! 🏆' : 'Победил союз', text: `Европа принадлежит союзу, ходов: ${game.turn}.\n\nПобедители: ${list}.` }
        : w && w === mine
        ? w === 'R'
          ? DIALOGS.victory(game, null)
          : { title: 'Победа! 🏆', text: `${FACTIONS[w].name} побеждает, ходов: ${game.turn}. Европа запомнит это имя.` }
        : w
          ? { title: `Победа: ${FACTIONS[w].name}`, text: `Победил игрок ${seatOf(w)?.name ?? ''}, ходов: ${game.turn}.` }
          : DIALOGS.defeat(game);
    modal = { ...base, button: 'В главное меню', onOk: onLeave };
  } else if (intro) modal = { ...DIALOGS.intro(game), onOk: () => setIntro(false) };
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
    <div className={bare ? 'app bare' : 'app'}>
      {!bare && <TopBar game={game} viewer={mine} onMenu={() => setPanel('menu')} chat={{ unread, onOpen: () => setPanel('chat') }} />}
      <GameMap
        key={game.scenario}
        game={shown}
        bare={bare}
        viewer={mine}
        names={names}
        onToggleBare={() => setBare(!bare)}
        onTap={tap}
        onOpenLog={() => setPanel('log')}
      />
      {!bare && (
        <aside className="side">
          {!game.over && (
            <Offers offers={game.offers.filter((o) => o.to === mine)} names={names} onAnswer={(offer, accept) => send({ t: 'answer', offer, accept })} />
          )}
          <BottomPanel game={shown} dispatch={dispatch} viewer={mine} waiting={waiting} />
          <section className="side-log">
            <h4>📜 Летопись</h4>
            <ChronicleList log={game.log} />
          </section>
        </aside>
      )}
      <Chronicle log={game.log} open={panel === 'log'} onClose={() => setPanel(null)} />
      <ChatSheet room={room} you={you} send={send} open={chatOpen} onClose={() => setPanel(null)} />
      {status !== 'open' && <div className="net-status">📡 Связь пропала, переподключаемся…</div>}
      {modal && <Modal {...modal} />}
      {panel === 'menu' && (
        <Modal
          title={`Комната ${room.code}`}
          sections={[
            { title: '🌐 Игра по сети', text: MULTI_RULES },
            { title: 'Правила', text: game.scenario === 'egypt' ? EGYPT_RULES : RULES },
          ]}
          button="Продолжить"
          onOk={() => setPanel(null)}
          extra={{ label: '🚪 Выйти из комнаты', onClick: onLeave }}
        >
          <SnowToggle />
        </Modal>
      )}
      {!bare && <Toast notice={toast} />}
    </div>
  );
}
