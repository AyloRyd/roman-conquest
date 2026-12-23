import face from '../assets/face.jpg?inline';
import { FACTIONS } from '../game/data';
import { goalsTaken, income, lands, me, ownedBy, scenario, season, turnsLeft, year } from '../game/engine';
import { menShort } from '../game/men';
import type { FactionId, GameState } from '../game/types';
import { Icon } from './Icon';

interface Props {
  game: GameState;
  onMenu: () => void;
  /** Чью державу показываем: в игре по сети — свою, даже когда ходит другой. */
  viewer?: FactionId | null;
  /** Игра по сети: кнопка чата и сколько непрочитанных. */
  chat?: { unread: number; onOpen: () => void };
}

export function TopBar({ game, onMenu, viewer = me(game), chat }: Props) {
  const online = game.players.length > 1;
  const f = viewer ?? me(game);
  const mine = f === me(game);
  return (
    <header className="topbar">
      <img className="avatar" src={face} alt="Роман" />
      <div>
        <div className="t1">
          {online ? FACTIONS[f].name : game.scenario === 'egypt' ? 'Роман в Египте' : 'Император Роман'} <span>· ход {game.turn}</span>
        </div>
        <div className="chips">
          <span className="chip">
            <span className="i">{season(game).split(' ')[0]}</span>
            {season(game).split(' ')[1]} <b>{year(game)}</b>
          </span>
          {mine && (
            <span className="chip">
              <span className="i">🪖</span><b>{menShort(game.reserve)}</b>
            </span>
          )}
          {game.scenario === 'egypt' && f === 'R' ? (
            <>
              <span className="chip">
                <span className="i">🎯</span><b>{goalsTaken(game)}</b>/{scenario(game).goals.length}
              </span>
              <span className="chip">
                <span className="i">⏳</span><b>{turnsLeft(game)}</b>
              </span>
            </>
          ) : (
            <span className="chip">
              <span className="i">🗺</span><b>{ownedBy(game, f).length}</b>/{lands(game).length}
            </span>
          )}
          <span className="chip">
            <span className="i">📈</span>+{menShort(income(game, f))}
          </span>
        </div>
      </div>
      {chat && (
        <button className="menu-btn chat-btn" aria-label={`Чат, непрочитанных: ${chat.unread}`} onClick={chat.onOpen}>
          💬
          {chat.unread > 0 && <span className="badge">{chat.unread > 9 ? '9+' : chat.unread}</span>}
        </button>
      )}
      <button className={chat ? 'menu-btn next' : 'menu-btn'} aria-label="Меню" onClick={onMenu}>
        <Icon name="menu" />
      </button>
    </header>
  );
}
