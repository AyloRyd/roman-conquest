import { memo, useRef, useState } from 'react';
import { MAP } from '../assets/map';
import { FACTIONS, occupied, REGION_IDS, REGIONS, SEATS, STATES, UNIONS, WINTER_LANDS } from '../game/data';
import { assault, canMarch, frozen, routes, home, isWinter, lands, me, scenario, seaRoutes, unionOf } from '../game/engine';
import { allied, atWar, guestsIn, sideOf } from '../game/diplomacy';
import type { FactionId, GameState, RegionId } from '../game/types';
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
      <pattern id="snow" width="60" height="60" patternUnits="userSpaceOnUse">
        <circle cx="8" cy="10" r="2.6" fill="#fff" />
        <circle cx="38" cy="22" r="2.1" fill="#fff" />
        <circle cx="22" cy="44" r="2.4" fill="#fff" />
        <circle cx="52" cy="52" r="1.8" fill="#fff" />
      </pattern>
      <pattern id="snow-far" width="44" height="44" patternUnits="userSpaceOnUse">
        <circle cx="10" cy="30" r="1.3" fill="#fff" />
        <circle cx="31" cy="12" r="1.1" fill="#fff" />
        <circle cx="36" cy="38" r="1.2" fill="#fff" />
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

/** Падающий снег над Россией: гуще всего над ней и тает к соседям. Только для красоты — зима бьёт одну Россию. */
const Snow = memo(() => {
  const rus = WINTER_LANDS.map((id) => MAP.reg[id].d).join('');
  // маска: сама Россия плюс кольца вокруг всё прозрачнее — снег плавно сходит на нет
  const rings = [
    [140, 0.12],
    [100, 0.22],
    [64, 0.4],
    [32, 0.65],
  ] as const;
  return (
    <g pointerEvents="none">
      <mask id="snow-mask" maskUnits="userSpaceOnUse" x="-1500" y="-1500" width="4000" height="4000">
        {rings.map(([w, o]) => (
          <path key={w} d={rus} fill="none" stroke="#fff" strokeOpacity={o} strokeWidth={w} strokeLinejoin="round" />
        ))}
        <path d={rus} fill="#fff" />
      </mask>
      <g mask="url(#snow-mask)" opacity={0.9}>
        <rect className="snowfall far" x="-1500" y="-1500" width="4000" height="4000" fill="url(#snow-far)" />
        <rect className="snowfall" x="-1500" y="-1500" width="4000" height="4000" fill="url(#snow)" />
      </g>
    </g>
  );
});

/** z — толщина обводок: 1 на обзорной карте, тоньше при приближении, иначе контуры становятся жирными. */
const Lands = memo(({ game, z, diplomacy }: { game: GameState; z: number; diplomacy: FactionId | null }) => {
  const paint = (id: RegionId) => (diplomacy ? STANCE[stance(game, diplomacy, id)] : FACTIONS[game.regions[id].owner].color);
  const { selected, viewed } = game;
  const targets = selected ? [...routes(game, selected, me(game)).keys()] : [];
  const active = lands(game);
  const united = (id: RegionId) => {
    const union = unionOf(id);
    return union !== undefined && game.unions.includes(union);
  };
  const outline = (id: RegionId) => {
    const own = friendly(game, id);
    if (id === selected) return { stroke: '#ffd400', strokeWidth: 5 * z };
    if (targets.includes(id)) return { stroke: own ? MOVE : atWar(game, me(game), sideOf(game, id)) ? ATTACK : CLOSED, strokeWidth: 4 * z, strokeDasharray: `${10 * z} ${6 * z}` };
    // земля, на которую нажали: обводим, чтобы были видны её границы
    if (id === viewed) return { stroke: '#14204a', strokeWidth: 4.5 * z };
    // границы провинций рисует общий пунктир ниже; тут — тонкий контур цвета земли, чтобы между соседями не было щелей
    return { stroke: paint(id), strokeWidth: 0.8 * Math.max(z, 0.6) };
  };
  // подсвеченные земли рисуем последними, чтобы соседи не закрывали их контур
  const rank = (id: RegionId) => (id === selected || id === viewed ? 2 : targets.includes(id) ? 1 : 0);
  const land = (id: RegionId) => (
    <path
      key={id}
      className="land"
      data-id={active.includes(id) ? id : undefined}
      d={MAP.reg[id].d}
      fill={united(id) && !diplomacy ? UNITED : paint(id)}
      // земли вне кампании — бледный фон
      opacity={active.includes(id) ? 1 : 0.3}
      pointerEvents={active.includes(id) ? undefined : 'none'}
      {...outline(id)}
    />
  );
  // занята чужими войсками — штриховка; у выбранной земли она тоже остаётся, меняется только контур
  const hatch = (id: RegionId) =>
    active.includes(id) &&
    !united(id) &&
    occupied(id, game.regions[id].owner) && <path key={'occ' + id} d={MAP.reg[id].d} fill="url(#occupied)" pointerEvents="none" />;
  return (
    <>
      {[...REGION_IDS]
        .sort((a, b) => rank(a) - rank(b))
        .filter((id) => rank(id) <= 0)
        .map(land)}
      {REGION_IDS.filter((id) => rank(id) <= 0).map(hatch)}
      {/* пунктир между провинциями: каждая граница один раз, поэтому штрихи не накладываются */}
      {Object.entries(MAP.inner).map(([state, d]) => (
        <path key={'in' + state} d={d} fill="none" stroke="#4a3a1a" strokeOpacity={0.7} strokeWidth={1.1 * Math.max(z, 0.6)} strokeDasharray={`${4 * z} ${3 * z}`} pointerEvents="none" />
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
      {/* выбранная земля и цели похода — поверх границ государств */}
      {[...REGION_IDS]
        .sort((a, b) => rank(a) - rank(b))
        .filter((id) => rank(id) > 0)
        .flatMap((id) => [land(id), hatch(id)])}
      <path d={MAP.lakes} fill="#a9cbe0" stroke="#4a3a1a" pointerEvents="none" />
      {isWinter(game) && active.some((id) => WINTER_LANDS.includes(id)) && <Snow />}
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
}

export function GameMap({ game, bare, onToggleBare, onTap, onOpenLog, viewer }: Props) {
  const [diplo, setDiplo] = useState(false);
  const diplomacy = diplo && game.scenario === 'europe' ? (viewer ?? 'R') : null;
  const svg = useRef<SVGSVGElement>(null);
  const view = useMapView(
    svg,
    (target) => {
      const id = target.closest<SVGElement>('[data-id]')?.dataset.id;
      if (!bare) onTap((id as RegionId | undefined) ?? null);
    },
    scenario(game).view,
  );
  const k = view.unit;
  // кружки войск: на обзорной карте мельче (земель много), при приближении — обычного размера
  const viewW = Number(view.viewBox.split(' ')[2]);
  const dot = Math.min(1, Math.max(0.55, 1 - ((viewW - 420) / 500) * 0.45));
  // ширина видимой части карты: 700 и шире — обзор, уже — приближение; шаг 0.05, чтобы не перерисовывать земли на каждый кадр
  const z = Math.round(Math.min(1, Math.max(0.3, Number(view.viewBox.split(' ')[2]) / 700)) * 20) / 20;
  const line = (a: RegionId, b: RegionId) => {
    const [[x1, y1], [x2, y2]] = [REGIONS[a].pos, REGIONS[b].pos];
    return { x1, y1, x2, y2 };
  };
  /** Стрелки похода: [откуда, путь по чужим землям, куда]. */
  const plan = assault(game);
  const orders: [RegionId, RegionId[], RegionId][] = plan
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
      <svg ref={svg} className="map" viewBox={view.viewBox} {...view.handlers}>
        <Backdrop />
        <Lands game={game} z={z} diplomacy={diplomacy} />
        {!bare && (
          <>
            {seaRoutes(game).map(([a, b]) => (
              <line key={a + b} {...line(a, b)} className="sea-route" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${5 * k}`} />
            ))}
            {orders.map(([from, path, to]) => (
              <polyline
                key={from + to}
                points={[from, ...path, to].map((id) => REGIONS[id].pos.join(',')).join(' ')}
                className="order"
                fill="none"
                stroke={friendly(game, to) ? MOVE : ATTACK}
                strokeWidth={3.5 * k}
              />
            ))}
            {[...lands(game)].sort((x, y) => height(x) - height(y)).map((id) => (
              <Marker
                key={id}
                id={id}
                region={game.regions[id]}
                guests={guestsIn(game, id)}
                unit={k * dot}
                label={viewW < 560}
                dim={game.mode === 'march' && game.regions[id].owner === me(game) && !canMarch(game, id)}
                {...seat(id)}
                snow={frozen(game, id)}
              />
            ))}
          </>
        )}
      </svg>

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
              <button className={diplo ? 'on' : undefined} aria-label="Дипломатия" title="Дипломатия: союзники и враги" aria-pressed={diplo} onClick={() => setDiplo(!diplo)}>
                <Icon name="flag" />
              </button>
            )}
          </>
        )}
        <button aria-label={bare ? 'Вернуть интерфейс' : 'Только карта'} onClick={onToggleBare}>
          <Icon name={bare ? 'eyeOff' : 'eye'} />
        </button>
      </div>
      {!bare && news && onOpenLog && (
        <button className="ticker" onClick={onOpenLog}>
          <Icon name={iconLine(news.text).icon ?? 'drum'} />
          <span>{plain(news.text)}</span>
        </button>
      )}
    </div>
  );
}
