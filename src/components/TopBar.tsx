import face from '../assets/face.jpg?inline';
import { REGION_IDS } from '../game/data';
import { income, ownedBy, season } from '../game/engine';
import type { GameState } from '../game/types';
import { Icon } from './Icon';

export function TopBar({ game, onMenu }: { game: GameState; onMenu: () => void }) {
  return (
    <header className="topbar">
      <img className="avatar" src={face} alt="Роман" />
      <div>
        <div className="t1">
          Император Роман <span>· ход {game.turn}</span>
        </div>
        <div className="chips">
          <span className="chip">{season(game)}</span>
          <span className="chip">
            🪖 <b>{game.reserve}</b>
          </span>
          <span className="chip">
            🗺 <b>{ownedBy(game, 'R').length}</b>/{REGION_IDS.length}
          </span>
          <span className="chip">📈 +{income(game)}</span>
        </div>
      </div>
      <button className="menu-btn" aria-label="Меню" onClick={onMenu}>
        <Icon name="menu" />
      </button>
    </header>
  );
}
