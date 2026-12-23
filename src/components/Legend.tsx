import { useState } from 'react';
import { FACTIONS, UNIONS } from '../game/data';
import { lands } from '../game/engine';
import type { FactionId, GameState } from '../game/types';

export function Legend({ game, names = {} }: { game: GameState; names?: Partial<Record<FactionId, string>> }) {
  const [open, setOpen] = useState(() => window.innerWidth > 600);
  const alive = [...new Set(lands(game).map((id) => game.regions[id].owner))];
  return (
    <div className={open ? 'legend open' : 'legend'}>
      <button className="legend-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        🎨 Легенда
      </button>
      <div className="legend-list">
        {alive.map((id) => (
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
