import { memo, useRef } from 'react';
import { MAP } from '../assets/map';
import { FACTIONS, occupied, REGION_IDS, REGIONS, SEATS, STATES, UNIONS, WINTER_LANDS } from '../game/data';
import { assault, canMarch, frozen, routes, home, isWinter, lands, me, scenario, seaRoutes, unionOf } from '../game/engine';
import { allied, atWar, guestsIn, landsOf, sideOf } from '../game/diplomacy';
import type { FactionId, GameState, RegionId, Side } from '../game/types';
import { useMapView } from '../hooks/useMapView';
import { STANCE, stance } from './Diplomacy';
import { Icon, iconLine, plain } from './Icon';
import { Marker } from './Marker';

const ATTACK = '#e0161e';
const MOVE = '#13a03b';
/** Рейнский союз и Варшавское герцогство: светлее самой империи. */
const UNITED = '#6f93ea';
/** Сосед, на которого нельзя напасть без войны. */
const CLOSED = '#5d574c';

/** Сюда можно привести войска миром: своя земля или земля союзника. */
const friendly = (game: GameState, id: RegionId) => game.regions[id].owner === me(game) || allied(game, me(game), sideOf(game, id));

const Backdrop = memo(() => (
  <>
    <defs>
      <pattern id="sea" width="40" height="40" patternUnits="userSpaceOnUse">
        <rect width="40" height="40" fill="#a9cbe0" />
        <path d="M4 22q6-5 12 0t12 0" stroke="#93b9d1" strokeWidth="2" fill="none" />
      </pattern>
      {/* занятая чужими войсками земля: редкая тёмная штриховка поверх цвета хозяина */}
      <pattern id="occupied" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="3" height="9" fill="#000" opacity=".16" />
      </pattern>
      <filter id="grey">
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <clipPath id="round" clipPathUnits="objectBoundingBox">
        <circle cx=".5" cy=".5" r=".5" />
      </clipPath>
    </defs>
    <rect x="-1500" y="-1500" width="4000" height="4000" fill="url(#sea)" />
    <path d={MAP.land} fill="#e9dfc6" stroke="#b7a57c" />
  </>
));

/** Падающий снег над Россией: гуще всего над ней и тает к соседям. Только для красоты — зима бьёт одну Россию.
 *  Маска — готовая картинка (tools/map/snow_mask.py), а хлопья двигает видеокарта. */
const Snow = memo(() => (
  <div className="snow layer" data-layer="land">
    <div className="snow-mask">
      <i className="snowfall far" />
      <i className="snowfall" />
    </div>
  </div>
));

/** z — толщина обводок: 1 на обзорной карте, тоньше при приближении, иначе контуры становятся жирными. */
const landStyles = (game: GameState, z: number, diplomacy: FactionId | null) => {
  const paint = (id: RegionId) => (diplomacy ? STANCE[stance(game, diplomacy, id)] : FACTIONS[game.regions[id].owner].color);
  const { selected, viewed } = game;
  const targets = selected ? [...routes(game, selected, me(game)).keys()] : [];
  const active = lands(game);
  const united = (id: RegionId) => {
    const union = unionOf(id);
    return union !== undefined && game.unions.includes(union);
  };
  // границы провинций рисует общий пунктир; тут — тонкий контур цвета земли, чтобы между соседями не было щелей
  const plainLine = (id: RegionId) => ({ stroke: paint(id), strokeWidth: 0.8 * Math.max(z, 0.6) });
  const outline = (id: RegionId) => {
    const own = friendly(game, id);
    if (id === selected) return { stroke: '#ffd400', strokeWidth: 5 * z };
    if (targets.includes(id)) return { stroke: own ? MOVE : atWar(game, me(game), sideOf(game, id)) ? ATTACK : CLOSED, strokeWidth: 4 * z, strokeDasharray: `${10 * z} ${6 * z}` };
    // земля, на которую нажали: обводим, чтобы были видны её границы
    if (id === viewed) return { stroke: '#14204a', strokeWidth: 4.5 * z };
    return plainLine(id);
  };
  // подсвеченные земли рисуем последними, чтобы соседи не закрывали их контур
  const rank = (id: RegionId) => (id === selected || id === viewed ? 2 : targets.includes(id) ? 1 : 0);
  const land = (id: RegionId, lit = false) => (
    <path
      key={id}
      className="land"
      data-id={active.includes(id) ? id : undefined}
      d={MAP.reg[id].d}
      fill={united(id) && !diplomacy ? UNITED : paint(id)}
      // земли вне кампании — бледный фон
      opacity={active.includes(id) ? 1 : 0.3}
      pointerEvents={active.includes(id) ? undefined : 'none'}
      {...(lit ? outline(id) : plainLine(id))}
    />
  );
  // занята чужими войсками — штриховка; у выбранной земли она тоже остаётся, меняется только контур
  const hatch = (id: RegionId) =>
    active.includes(id) &&
    !united(id) &&
    occupied(id, game.regions[id].owner) && <path key={'occ' + id} d={MAP.reg[id].d} fill="url(#occupied)" pointerEvents="none" />;
  return { paint, rank, land, hatch };
};

/** Пунктир между провинциями. */
const innerLine = (z: number) =>
  ({ fill: 'none', stroke: '#4a3a1a', strokeOpacity: 0.7, strokeWidth: 1.1 * Math.max(z, 0.6), strokeDasharray: `${4 * z} ${3 * z}`, pointerEvents: 'none' }) as const;

interface LandsProps {
  game: GameState;
  z: number;
  diplomacy: FactionId | null;
}

/** От чего зависит вид земель без подсветки: пока это не изменилось, тяжёлый слой не трогаем. */
const look = ({ game, z, diplomacy }: LandsProps) =>
  [z, diplomacy, game.scenario, game.unions, REGION_IDS.map((id) => game.regions[id].owner), diplomacy && Object.entries(game.relations).flat(), diplomacy && game.players].join();

const Lands = memo(
  ({ game, z, diplomacy }: LandsProps) => {
    const { paint, land, hatch } = landStyles(game, z, diplomacy);
    return (
      <>
        {REGION_IDS.map((id) => land(id))}
        {REGION_IDS.map(hatch)}
        {/* пунктир между провинциями: каждая граница один раз, поэтому штрихи не накладываются */}
        {Object.entries(MAP.inner).map(([state, d]) => (
          <path key={'in' + state} d={d} {...innerLine(z)} />
        ))}
        {Object.keys(STATES).map((state) => (
          <path key={state} d={MAP.states[state]} fill="none" stroke="#3b2c12" strokeWidth={2.2 * Math.max(z, 0.5)} strokeLinejoin="round" pointerEvents="none" />
        ))}
        {/* объединение — одна страна: общий контур, свой цвет, без границ и штриховки внутри. Нажатия ловят провинции под ним */}
        {game.unions.map((union) => {
          const d = UNIONS[union].parts.map((id) => MAP.reg[id].d).join(' ');
          return (
            <g key={union} pointerEvents="none" strokeLinejoin="round">
              <path d={d} fill="none" stroke="#3b2c12" strokeWidth={5 * Math.max(z, 0.5)} />
              {/* на карте отношений свои земли и земли союзников остаются разного цвета */}
              {UNIONS[union].parts.map((id) => {
                const color = diplomacy ? paint(id) : UNITED;
                return <path key={id} d={MAP.reg[id].d} fill={color} stroke={color} strokeWidth={1.6 * Math.max(z, 0.5)} />;
              })}
            </g>
          );
        })}
        <Lakes />
      </>
    );
  },
  (a, b) => a === b || look(a) === look(b),
);

const Lakes = () => <path d={MAP.lakes} fill="#a9cbe0" stroke="#4a3a1a" pointerEvents="none" />;

/** Выбранная земля и цели похода — отдельным слоем поверх границ государств. */
const Highlights = memo(({ game, z, diplomacy }: LandsProps) => {
  const { rank, land, hatch } = landStyles(game, z, diplomacy);
  const lit = REGION_IDS.filter((id) => rank(id) > 0).sort((a, b) => rank(a) - rank(b));
  return (
    lit.length > 0 && (
      <>
        {lit.flatMap((id) => [land(id, true), hatch(id)])}
        <Lakes />
      </>
    )
  );
});

/** Выбранная страна: общий контур вокруг всех её земель. */
const Country = memo(({ game, z, diplomacy, side }: LandsProps & { side: Side }) => {
  const { land, hatch } = landStyles(game, z, diplomacy);
  const own = landsOf(game, side);
  const states = Object.keys(STATES).filter((state) => STATES[state].parts.some((id) => own.includes(id)));
  return (
    <>
      <path d={own.map((id) => MAP.reg[id].d).join('')} fill="none" stroke="#14204a" strokeWidth={10 * z} strokeLinejoin="round" pointerEvents="none" />
      {own.map((id) => land(id))}
      {own.map(hatch)}
      {states.map((state) => (
        <path key={state} d={MAP.inner[state]} {...innerLine(z)} />
      ))}
      <Lakes />
    </>
  );
});

interface Props {
  game: GameState;
  /** Чистая карта: без войск, подписей и кнопок. */
  bare: boolean;
  onToggleBare: () => void;
  /** null — нажали на море или на землю вне игры. */
  onTap: (id: RegionId | null) => void;
  /** Строка последней новости над панелью; нет — летопись и так на виду. */
  onOpenLog?: () => void;
  /** Чья держава у этого экрана: её глазами раскрашен режим «Дипломатия». */
  viewer?: FactionId | null;
  /** Режим «Дипломатия»: выбирают не землю, а всю страну. */
  diplo: boolean;
  onToggleDiplo: () => void;
  /** Страна, выбранная в этом режиме. */
  country: Side | null;
}

export function GameMap({ game, bare, onToggleBare, onTap, onOpenLog, viewer, diplo, onToggleDiplo, country }: Props) {
  const diplomacy = diplo ? (viewer ?? 'R') : null;
  const box = useRef<HTMLDivElement>(null);
  const view = useMapView(
    box,
    (target) => {
      const id = target.closest<SVGElement>('[data-id]')?.dataset.id;
      if (!bare) onTap((id as RegionId | undefined) ?? null);
    },
    scenario(game).view,
  );
  const { z } = view;
  const line = (a: RegionId, b: RegionId) => {
    const [[x1, y1], [x2, y2]] = [REGIONS[a].pos, REGIONS[b].pos];
    return { x1, y1, x2, y2 };
  };
  /** Стрелки похода: [откуда, путь по чужим землям, куда]. */
  const plan = diplo ? null : assault(game);
  const orders: [RegionId, RegionId[], RegionId][] = diplo
    ? []
    : plan
    ? plan.from.map((id) => [id, routes(game, id, me(game)).get(plan.to)!, plan.to])
    : game.selected
      ? [...routes(game, game.selected, me(game))]
          .filter(([id]) => friendly(game, id) || atWar(game, me(game), sideOf(game, id)))
          .map(([id, path]) => [game.selected!, path, id])
      : [];
  /** Чья столица и на месте ли хозяин. В Египте столица одна — дом Романа. */
  const seat = (id: RegionId) => {
    if (game.scenario === 'egypt') return id === home(game) ? { seat: 'R', held: game.regions[id].owner === 'R' } : { held: false };
    const side = SEATS[id];
    // малое государство живо, пока его столица за ним самим
    return { seat: side, held: !!side && sideOf(game, id) === side };
  };
  /** Столицы рисуем поверх соседей: сначала малые, потом державы, выше всех Роман. */
  const height = (id: RegionId) => {
    const side = seat(id).seat;
    return !side ? 0 : side === 'R' ? 3 : side in FACTIONS ? 2 : 1;
  };
  const news = game.log.find((entry) => entry.kind !== 'turn');

  return (
    <div className="mapbox">
      <div ref={box} className="map" {...view.handlers}>
        <svg className="layer" data-layer="land">
          <Backdrop />
          <Lands game={game} z={z} diplomacy={diplomacy} />
        </svg>
        <svg className="layer over" data-layer="land">
          {diplo ? country && <Country game={game} z={z} diplomacy={diplomacy} side={country} /> : <Highlights game={game} z={z} diplomacy={null} />}
        </svg>
        {isWinter(game) && lands(game).some((id) => WINTER_LANDS.includes(id)) && <Snow />}
        {!bare && (
          <svg className="layer over" data-layer="marks">
            {seaRoutes(game).map(([a, b]) => (
              <line key={a + b} {...line(a, b)} className="sea-route" strokeWidth="2" strokeDasharray="6 5" />
            ))}
            {orders.map(([from, path, to]) => (
              <polyline
                key={from + to}
                points={[from, ...path, to].map((id) => REGIONS[id].pos.join(',')).join(' ')}
                className="order"
                fill="none"
                stroke={friendly(game, to) ? MOVE : ATTACK}
                strokeWidth="3.5"
              />
            ))}
            {[...lands(game)].sort((x, y) => height(x) - height(y)).map((id) => (
              <Marker
                key={id}
                id={id}
                region={game.regions[id]}
                guests={guestsIn(game, id)}
                dim={!diplo && game.mode === 'march' && game.regions[id].owner === me(game) && !canMarch(game, id)}
                {...seat(id)}
                snow={frozen(game, id)}
              />
            ))}
          </svg>
        )}
      </div>

      {!bare && diplomacy && (
        <ul className="stance-key">
          <li><i style={{ background: STANCE.me }} />ты</li>
          <li><i style={{ background: STANCE.ally }} />союзники</li>
          <li><i style={{ background: STANCE.war }} />враги</li>
          <li><i style={{ background: STANCE.peace }} />мир</li>
        </ul>
      )}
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
            {game.scenario === 'europe' && (
              <button className={diplo ? 'on' : undefined} aria-label="Дипломатия" title="Дипломатия: союзники и враги" aria-pressed={diplo} onClick={onToggleDiplo}>
                <Icon name="flag" />
              </button>
            )}
          </>
        )}
        <button aria-label={bare ? 'Вернуть интерфейс' : 'Только карта'} onClick={onToggleBare}>
          <Icon name={bare ? 'eyeOff' : 'eye'} />
        </button>
      </div>
      {!bare && !diplo && news && onOpenLog && (
        <button className="ticker" onClick={onOpenLog}>
          <Icon name={iconLine(news.text).icon ?? 'drum'} />
          <span>{plain(news.text)}</span>
        </button>
      )}
    </div>
  );
}
