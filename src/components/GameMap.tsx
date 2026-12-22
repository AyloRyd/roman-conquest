import { memo, useRef } from 'react';
import { MAP } from '../assets/map';
import { FACTIONS, REGION_IDS, REGIONS, UNIONS } from '../game/data';
import { canMarch, isWinter, lands, me, neighbors, scenario, seaRoutes, unionOf } from '../game/engine';
import type { FactionId, GameState, RegionId } from '../game/types';
import { useMapView } from '../hooks/useMapView';
import { Icon } from './Icon';
import { Legend } from './Legend';
import { Marker } from './Marker';

const ATTACK = '#e0161e';
const MOVE = '#13a03b';

const Backdrop = memo(() => (
  <>
    <defs>
      <pattern id="sea" width="40" height="40" patternUnits="userSpaceOnUse">
        <rect width="40" height="40" fill="#a9cbe0" />
        <path d="M4 22q6-5 12 0t12 0" stroke="#93b9d1" strokeWidth="2" fill="none" />
      </pattern>
      <pattern id="snow" width="26" height="26" patternUnits="userSpaceOnUse">
        <circle cx="6" cy="6" r="2.6" fill="#fff" opacity=".85" />
        <circle cx="19" cy="17" r="2" fill="#fff" opacity=".75" />
      </pattern>
      <clipPath id="round" clipPathUnits="objectBoundingBox">
        <circle cx=".5" cy=".5" r=".5" />
      </clipPath>
    </defs>
    <rect x="-1500" y="-1500" width="4000" height="4000" fill="url(#sea)" />
    <path d={MAP.land} fill="#e9dfc6" stroke="#b7a57c" />
  </>
));

const Lands = memo(({ game }: { game: GameState }) => {
  const { selected, viewed } = game;
  const targets = selected ? neighbors(game, selected) : [];
  const active = lands(game);
  const united = (id: RegionId) => {
    const union = unionOf(id);
    return union !== undefined && game.unions.includes(union);
  };
  const outline = (id: RegionId) => {
    const own = game.regions[id].owner === me(game);
    if (id === selected) return { stroke: '#ffd400', strokeWidth: 5 };
    if (targets.includes(id)) return { stroke: own ? MOVE : ATTACK, strokeWidth: 4, strokeDasharray: '10 6' };
    // земля, на которую нажали: обводим, чтобы были видны её границы
    if (id === viewed) return { stroke: '#14204a', strokeWidth: 4.5 };
    // внутри союза границ нет: контур цвета заливки прячет их, внешний край даёт подложка ниже
    if (united(id)) return { stroke: FACTIONS.R.color, strokeWidth: 1.2 };
    if (own && game.mode === 'deploy' && game.reserve > 0) return { stroke: '#0d2c86', strokeWidth: 2.5 };
    return { stroke: '#4a3a1a', strokeWidth: 1.4 };
  };
  // подсвеченные земли рисуем последними, чтобы соседи не закрывали их контур;
  // земли союза — первыми, чтобы граница с соседями осталась видна
  const rank = (id: RegionId) => (id === selected || id === viewed ? 2 : targets.includes(id) ? 1 : united(id) ? -1 : 0);
  return (
    <>
      {game.unions.map((union) => (
        <path
          key={union}
          d={UNIONS[union].parts.map((id) => MAP.reg[id].d).join(' ')}
          fill="none"
          stroke="#4a3a1a"
          strokeWidth={2.8}
          pointerEvents="none"
        />
      ))}
      {[...REGION_IDS]
        .sort((a, b) => rank(a) - rank(b))
        .map((id) => (
          <path
            key={id}
            className="land"
            data-id={active.includes(id) ? id : undefined}
            d={MAP.reg[id].d}
            fill={FACTIONS[game.regions[id].owner].color}
            // земли вне кампании — бледный фон
            opacity={active.includes(id) ? 1 : 0.3}
            pointerEvents={active.includes(id) ? undefined : 'none'}
            {...outline(id)}
          />
        ))}
      <path d={MAP.lakes} fill="#a9cbe0" stroke="#4a3a1a" pointerEvents="none" />
      {isWinter(game) && active.includes('rus') && <path d={MAP.reg.rus.d} fill="url(#snow)" pointerEvents="none" />}
    </>
  );
});

interface Props {
  game: GameState;
  /** Чистая карта: без войск, подписей и кнопок. */
  bare: boolean;
  onToggleBare: () => void;
  onTap: (id: RegionId) => void;
  onOpenLog: () => void;
  /** Имена игроков в игре по сети. */
  names?: Partial<Record<FactionId, string>>;
}

export function GameMap({ game, bare, onToggleBare, onTap, onOpenLog, names }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const view = useMapView(
    svg,
    (target) => {
      const id = target.closest<SVGElement>('[data-id]')?.dataset.id;
      if (id && !bare) onTap(id as RegionId);
    },
    scenario(game).view,
  );
  const k = view.unit;
  const line = (a: RegionId, b: RegionId) => {
    const [[x1, y1], [x2, y2]] = [REGIONS[a].pos, REGIONS[b].pos];
    return { x1, y1, x2, y2 };
  };
  const news = game.log.find((entry) => entry.kind !== 'turn');

  return (
    <div className="mapbox">
      <svg ref={svg} className="map" viewBox={view.viewBox} {...view.handlers}>
        <Backdrop />
        <Lands game={game} />
        {!bare && (
          <>
            {seaRoutes(game).map(([a, b]) => (
              <line key={a + b} {...line(a, b)} className="sea-route" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${5 * k}`} />
            ))}
            {game.selected &&
              neighbors(game, game.selected).map((id) => (
                <line
                  key={id}
                  {...line(game.selected!, id)}
                  className="order"
                  stroke={game.regions[id].owner === me(game) ? MOVE : ATTACK}
                  strokeWidth={3.5 * k}
                />
              ))}
            {lands(game).map((id) => (
              <Marker
                key={id}
                id={id}
                region={game.regions[id]}
                unit={k}
                dim={game.mode === 'march' && game.regions[id].owner === me(game) && !canMarch(game, id)}
                snow={id === 'rus' && isWinter(game)}
              />
            ))}
          </>
        )}
      </svg>

      {!bare && <Legend game={game} names={names} />}
      <div className={bare ? 'zoom bare' : 'zoom'}>
        {!bare && (
          <>
            <button aria-label="Приблизить" onClick={view.zoomIn}>
              <Icon name="plus" />
            </button>
            <button aria-label="Отдалить" onClick={view.zoomOut}>
              <Icon name="minus" />
            </button>
            <button aria-label="Вся карта" onClick={view.fit}>
              <Icon name="fit" />
            </button>
          </>
        )}
        <button aria-label={bare ? 'Вернуть интерфейс' : 'Только карта'} onClick={onToggleBare}>
          <Icon name={bare ? 'eyeOff' : 'eye'} />
        </button>
      </div>
      {!bare && news && (
        <button className="ticker" onClick={onOpenLog}>
          {news.text} <small>· летопись ›</small>
        </button>
      )}
    </div>
  );
}
