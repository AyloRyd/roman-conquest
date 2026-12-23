import { useState } from 'react';
import { FACTIONS, UNIONS } from '../game/data';
import { lands } from '../game/engine';
import { STANCE } from './Diplomacy';
import type { FactionId, GameState } from '../game/types';

interface Props {
  game: GameState;
  names?: Partial<Record<FactionId, string>>;
  /** Режим «Дипломатия»: чьими глазами смотрим. */
  diplomacy?: FactionId | null;
}

export function Legend({ game, names = {}, diplomacy }: Props) {
  const [open, setOpen] = useState(() => window.innerWidth > 600);
  const alive = [...new Set(lands(game).map((id) => game.regions[id].owner))];
  return (
    <div className={open ? 'legend open' : 'legend'}>
      <button className="legend-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        🎨 Легенда
      </button>
      <div className="legend-list">
        {diplomacy && (
          <>
            <div>
              <i style={{ background: STANCE.me }} />
              {diplomacy === 'R' ? 'Роман' : FACTIONS[diplomacy].name}
            </div>
            <div>
              <i style={{ background: STANCE.ally }} />
              союзники
            </div>
            <div>
              <i style={{ background: STANCE.war }} />
              враги
            </div>
            <div>
              <i style={{ background: STANCE.peace }} />
              мир
            </div>
          </>
        )}
        {!diplomacy && alive.map((id) => (
          <div key={id}>
            <i style={{ background: FACTIONS[id].color }} />
            {id === 'R' ? 'Роман' : FACTIONS[id].name}
            {names[id] && <small> · {names[id]}</small>}
          </div>
        ))}
        <div className="legend-occ">
          <i /> занята чужими войсками
        </div>
        {game.unions.map((id) => (
          <div key={id}>
            🦅 {UNIONS[id].name} · +{UNIONS[id].bonus}
          </div>
        ))}
      </div>
    </div>
  );
}
