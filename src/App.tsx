import { useState } from 'react';
import { OnlineStart, RoomLobby } from './components/Lobby';
import { OnlineGame } from './components/OnlineGame';
import { Field, useDesk } from './components/Field';
import { Modal } from './components/Modal';
import { SnowToggle } from './components/SnowToggle';
import { TitleScreen } from './components/TitleScreen';
import { noticeText } from './components/Toast';
import { DIALOGS, EGYPT_RULES, MULTI_RULES, RULES } from './game/texts';
import { useGame } from './hooks/useGame';
import { normalizeCode, SERVER, savedName, useRoom } from './net/online';

/** Код комнаты из ссылки ?room=XXXXX. */
const linkCode = () => normalizeCode(new URLSearchParams(location.search).get('room') ?? '');
const clearLink = () => history.replaceState(null, '', location.pathname);

function Online({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const { room, you, status, error, send } = useRoom(code, name);
  if (room?.game) return <OnlineGame room={{ ...room, game: room.game }} you={you} status={status} error={error} send={send} onLeave={onLeave} />;
  return <RoomLobby room={room} you={you} status={status} send={send} onLeave={onLeave} />;
}

export function App() {
  // по ссылке друга: сразу в комнату, а если имени ещё нет — сначала спросить его
  const [online, setOnline] = useState<{ code: string; name: string } | { start: string } | null>(() => {
    const code = SERVER ? linkCode() : '';
    if (code.length !== 5) return null;
    return savedName() ? { code, name: savedName() } : { start: code };
  });
  const { state: game, dispatch, started, hasSave, best, restart, resume, leave: toMenu } = useGame();
  const [panel, setPanel] = useState<'rules' | 'menu' | null>(null);
  const desk = useDesk('powers');
  const close = () => setPanel(null);
  const leave = () => {
    clearLink();
    setOnline(null);
  };

  if (online && 'start' in online)
    return (
      <OnlineStart
        code={online.start}
        onBack={leave}
        onEnter={(code, name) => {
          history.replaceState(null, '', `?room=${code}`);
          setOnline({ code, name });
        }}
      />
    );
  if (online) return <Online code={online.code} name={online.name} onLeave={leave} />;

  return (
    <>
      {started ? (
        <Field desk={desk} game={game} dispatch={dispatch} notice={game.notice && { id: game.notice.id, text: noticeText(game.notice, game.players[0]) }} onMenu={() => setPanel('menu')}>
          {game.dialog && (
            <Modal face={game.players[0]} {...DIALOGS[game.dialog](game, best)} onOk={game.over ? () => restart() : () => dispatch({ type: 'closeDialog' })} />
          )}
        </Field>
      ) : (
        <TitleScreen
          saved={hasSave ? game : null}
          onResume={resume}
          onNew={restart}
          onRules={() => setPanel('rules')}
          onOnline={SERVER ? () => setOnline({ start: '' }) : undefined}
        />
      )}
      {panel === 'rules' && (
        <Modal
          title="Как играть"
          sections={[
            { title: '⚔️ Европа, 1803', text: RULES },
            { title: '🐫 Египетский поход', text: EGYPT_RULES },
            ...(SERVER ? [{ title: '🌐 Игра по сети', text: MULTI_RULES }] : []),
          ]}
          button="Понятно"
          onOk={close}
        />
      )}
      {panel === 'menu' && (
        <Modal
          title="Меню"
          sections={[{ title: 'Правила', text: game.scenario === 'egypt' ? EGYPT_RULES : RULES }]}
          button="Продолжить"
          onOk={close}
          extra={{
            label: 'В главное меню',
            onClick: () => {
              toMenu();
              close();
            },
          }}
        >
          <SnowToggle />
        </Modal>
      )}
    </>
  );
}
