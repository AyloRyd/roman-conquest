import { useCallback, useState } from 'react';
import { BottomPanel } from './components/BottomPanel';
import { Chronicle } from './components/Chronicle';
import { GameMap } from './components/GameMap';
import { Modal } from './components/Modal';
import { TitleScreen } from './components/TitleScreen';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { DIALOGS, RULES } from './game/texts';
import type { RegionId } from './game/types';
import { useGame } from './hooks/useGame';

export function App() {
  const { state: game, dispatch, started, hasSave, best, restart, resume } = useGame();
  const [panel, setPanel] = useState<'rules' | 'menu' | 'log' | null>(null);
  const [bare, setBare] = useState(false);
  const close = () => setPanel(null);
  const tap = useCallback((region: RegionId) => dispatch({ type: 'tap', region }), [dispatch]);

  return (
    <div className="app">
      {started ? (
        <>
          {!bare && <TopBar game={game} onMenu={() => setPanel('menu')} />}
          <GameMap game={game} bare={bare} onToggleBare={() => setBare(!bare)} onTap={tap} onOpenLog={() => setPanel('log')} />
          {!bare && <BottomPanel game={game} dispatch={dispatch} />}
          <Chronicle log={game.log} open={panel === 'log'} onClose={close} />
          {game.dialog && (
            <Modal {...DIALOGS[game.dialog](game, best)} onOk={game.over ? restart : () => dispatch({ type: 'closeDialog' })} />
          )}
          {!bare && <Toast notice={game.notice} />}
        </>
      ) : (
        <TitleScreen hasSave={hasSave} best={best} onResume={resume} onNew={restart} onRules={() => setPanel('rules')} />
      )}
      {panel === 'rules' && <Modal title="Как играть" text={RULES} button="Понятно" onOk={close} />}
      {panel === 'menu' && (
        <Modal
          title="Меню"
          text={RULES}
          button="Продолжить"
          onOk={close}
          extra={{
            label: '🔄 Новая игра',
            onClick: () => {
              restart();
              close();
            },
          }}
        />
      )}
    </div>
  );
}
