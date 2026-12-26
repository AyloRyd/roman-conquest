import { FACTIONS } from '../game/data';
import { troopsOf } from '../game/diplomacy';
import { goalsTaken, income, lands, me, ownedBy, scenario, month, seasonIndex, turnsLeft, year } from '../game/engine';
import { menShort } from '../game/men';
import type { FactionId, GameState } from '../game/types';
import { Face } from './Flag';
import { Icon, type IconName } from './Icon';

const SEASON: IconName[] = ['spring', 'summer', 'autumn', 'snow'];

const Stat = ({ icon, value, of, label }: { icon: IconName; value: string | number; of?: number; label: string }) => (
  <div className="stat">
    <Icon name={icon} />
    <b>
      {value}
      {of !== undefined && <small> / {of}</small>}
    </b>
    <span>{label}</span>
  </div>
);

interface Props {
  game: GameState;
  onMenu: () => void;
  /** Чью державу показываем: в игре по сети — свою, даже когда ходит другой. */
  viewer?: FactionId | null;
}

export function TopBar({ game, onMenu, viewer = me(game) }: Props) {
  const f = viewer ?? me(game);
  const egypt = game.scenario === 'egypt' && f === 'R';
  const title = game.players.length > 1 || f !== 'R' ? FACTIONS[f].name : egypt ? 'Роман в Египте' : 'Император Роман';
  return (
    <header className="topbar">
      <div className="who">
        <Face side={f} />
        <div>
          <h1>{title}</h1>
          <p>
            <Icon name={SEASON[seasonIndex(game)]} />
            {month(game).split(' ')[1]} {year(game)}, ход {game.turn}
          </p>
        </div>
      </div>
      <div className="stats">
        <Stat icon="shako" value={f === me(game) ? menShort(game.reserve) : '—'} label="в резерве" />
        <Stat icon="recruits" value={`+${menShort(income(game, f))}`} label="за ход" />
        <Stat icon="sword" value={menShort(troopsOf(game, f))} label="под ружьём" />
        {!egypt && turnsLeft(game) !== null && <Stat icon="hourglass" value={turnsLeft(game) ?? 0} label="ходов до мира" />}
        {egypt ? (
          <>
            <Stat icon="target" value={goalsTaken(game)} of={scenario(game).goals.length} label="целей взято" />
            <Stat icon="hourglass" value={turnsLeft(game) ?? 0} label="ходов осталось" />
          </>
        ) : (
          <Stat icon="map" value={ownedBy(game, f).length} of={lands(game).length} label="земель" />
        )}
      </div>
      <button className="round" aria-label="Меню" onClick={onMenu}>
        <Icon name="menu" />
      </button>
    </header>
  );
}
