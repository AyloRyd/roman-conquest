import { useCallback, useState } from 'react';
import { OnlineStart, RoomLobby } from './components/Lobby';
import { OnlineGame } from './components/OnlineGame';
import { BottomPanel } from './components/BottomPanel';
import { Chronicle, ChronicleList } from './components/Chronicle';
import { GameMap } from './components/GameMap';
import { Modal } from './components/Modal';
import { SnowToggle } from './components/SnowToggle';
import { TitleScreen } from './components/TitleScreen';
import { noticeText, Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { DIALOGS, EGYPT_RULES, MULTI_RULES, RULES } from './game/texts';
import type { RegionId } from './game/types';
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
  const { state: game, dispatch, started, hasSave, best, bests, restart, resume } = useGame();
  const [panel, setPanel] = useState<'rules' | 'menu' | 'log' | null>(null);
  const [bare, setBare] = useState(false);
  const close = () => setPanel(null);
  const tap = useCallback((region: RegionId | null) => dispatch(region ? { type: 'tap', region } : { type: 'deselect' }), [dispatch]);
  const leave = () => {
    clearLink();
    setOnline(null);
  };

  if (online && 'start' in online)
    return (
      <div className="app">
        <OnlineStart
          code={online.start}
          onBack={leave}
          onEnter={(code, name) => {
            history.replaceState(null, '', `?room=${code}`);
            setOnline({ code, name });
          }}
        />
      </div>
    );
  if (online) return <Online code={online.code} name={online.name} onLeave={leave} />;

  return (
    <div className={bare ? 'app bare' : 'app'}>
      {started ? (
        <>
          {!bare && <TopBar game={game} onMenu={() => setPanel('menu')} />}
          <GameMap key={game.scenario} game={game} bare={bare} onToggleBare={() => setBare(!bare)} onTap={tap} onOpenLog={() => setPanel('log')} />
          {!bare && (
            <aside className="side">
              <BottomPanel game={game} dispatch={dispatch} />
              <section className="side-log">
                <h4>📜 Летопись</h4>
                <ChronicleList log={game.log} />
              </section>
            </aside>
          )}
          <Chronicle log={game.log} open={panel === 'log'} onClose={close} />
          {game.dialog && (
            <Modal {...DIALOGS[game.dialog](game, best)} onOk={game.over ? () => restart() : () => dispatch({ type: 'closeDialog' })} />
          )}
          {!bare && <Toast notice={game.notice && { id: game.notice.id, text: noticeText(game.notice, 'R') }} />}
        </>
      ) : (
        <TitleScreen
          hasSave={hasSave}
          bests={bests}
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
            label: '🔄 Новая игра',
            onClick: () => {
              restart();
              close();
            },
          }}
        >
          <SnowToggle />
        </Modal>
      )}
    </div>
  );
}
