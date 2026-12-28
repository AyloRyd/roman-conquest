import { useMemo, useRef } from 'react';
import { FACTIONS, REGIONS, WINTER_LANDS } from '../game/data';
import { assault, isWinter, lands, me, party, routes, scenario, seaRoutes } from '../game/engine';
import { atWar, sideName, sideOf } from '../game/diplomacy';
import type { FactionId, GameState, RegionId, Side } from '../game/types';
import { useMapView } from '../hooks/useMapView';
import { atSea, groupPosts, posts } from '../map/armies';
import type { Line } from '../map/pins';
import { lineView } from '../game/supply';
import { countryOps, friendly, groundOps, litOps } from '../map/scene';
import type { Inset, Scene } from '../map/view';
import { STANCE } from './Diplomacy';
import { Icon, iconLine, plain } from './Icon';

/** Стрелки похода: по чужим землям до цели. */
function orders(game: GameState): Line[] {
  const plan = assault(game);
  const gathered = party(game);
  const paths: [RegionId, RegionId[], RegionId][] = plan
    ? plan.from.map((id) => [id, routes(game, id, me(game)).get(plan.to)!, plan.to])
    : game.selected
      ? [...routes(game, game.selected, me(game))]
          .filter(([id]) => friendly(game, id) || atWar(game, me(game), sideOf(game, id)))
          .map(([id, path]) => [game.selected!, path, id])
      : gathered.goals.flatMap((to) => gathered.from.map((id): [RegionId, RegionId[], RegionId] => [id, routes(game, id, me(game)).get(to)!, to]));
  return paths.map(([from, path, to]) => ({ points: [from, ...path, to].map((id) => REGIONS[id].pos), arrow: true }));
}

/** Какой путь уже прошли десанты: от порта до середины моря. */
const wakes = (game: GameState): Line[] =>
  (game.landings ?? []).map((l) => ({ points: [...new Set([l.from, l.sea[0]])].map((id): readonly [number, number] => REGIONS[id].pos).concat([atSea(l)]), color: FACTIONS[l.owner].dark }));

/** Линия снабжения армии: готовые куски сплошные, стройка — пунктиром. Или дорога, которую игрок прокладывает. */
type Supplied = { f: FactionId; id: RegionId; path?: RegionId[]; via?: RegionId[] };
function supplyLines(game: GameState, { f, id, path, via }: Supplied): Line[] {
  const at = (ids: RegionId[]) => ids.map((x) => REGIONS[x].pos);
  if (via) return [...(path ? [{ points: at(path), supply: 'gap' as const }] : []), ...via.map((x) => ({ points: at([x, x]), supply: 'mark' as const }))];
  const view = lineView(game, f, id);
  if (!view) return [];
  const { now, plan } = view;
  const lines: Line[] = now ? [{ points: at(now), supply: 'on' }] : [];
  if (plan) {
    const { head, tail } = plan;
    lines.unshift(
      { points: at(plan.path.slice(Math.max(0, head - 1), tail + 1)), supply: 'gap' },
      { points: at(plan.path.slice(0, head)), supply: 'part' },
      { points: at(plan.path.slice(tail)), supply: 'part' },
    );
  }
  return lines.filter(({ points }) => points.length > 1);
}

/** Всё, что видно на карте в этой партии. `diplomacy` — чьими глазами раскрашен режим отношений; null — обычная карта. */
function sceneOf(game: GameState, bare: boolean, diplomacy: Side | null, country: Side | null, supply: Supplied | null): Scene {
  return {
    ground: groundOps(game, diplomacy),
    lit: !diplomacy ? litOps(game) : country ? countryOps(game, diplomacy, country) : [],
    posts: bare ? null : posts(game, !!diplomacy),
    groups: bare ? [] : groupPosts(game),
    pick: !!diplomacy,
    routes: bare ? [] : seaRoutes(game).map(([a, b]) => ({ points: [REGIONS[a].pos, REGIONS[b].pos] })),
    orders: bare || diplomacy ? [] : [...wakes(game), ...(supply ? supplyLines(game, supply) : orders(game))],
    snow: isWinter(game) && lands(game).some((id) => WINTER_LANDS.includes(id)),
    active: lands(game),
  };
}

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
  /** Чью линию снабжения показать; тогда стрелок похода нет. */
  supply: Supplied | null;
  /** Сколько карты закрыто боковой панелью. */
  inset: Inset;
}

export function GameMap({ game, bare, onToggleBare, onTap, onOpenLog, viewer, diplo, onToggleDiplo, country, supply, inset }: Props) {
  // выбрали страну — карта показывает её союзников и врагов, а не мои
  const mine = viewer ?? 'R';
  const diplomacy = diplo ? (country ?? mine) : null;
  const box = useRef<HTMLDivElement>(null);
  const scene = useMemo(() => sceneOf(game, bare, diplomacy, country, supply), [game, bare, diplomacy, country, supply]);
  const map = useMapView(box, scene, scenario(game).view, inset, (id) => !bare && onTap(id));
  const news = game.log.find((entry) => entry.kind !== 'turn');

  return (
    <div className="mapbox">
      <div ref={box} className="map" />

      {!bare && diplomacy && (
        <ul className="stance-key">
          <li><i style={{ background: STANCE.me }} />{diplomacy === mine ? 'ты' : sideName(diplomacy)}</li>
          <li><i style={{ background: STANCE.ally }} />союзники</li>
          <li><i style={{ background: STANCE.war }} />враги</li>
          <li><i style={{ background: STANCE.peace }} />мир</li>
          <li><i style={{ background: STANCE.pass }} />право прохода</li>
        </ul>
      )}
      <div className={bare ? 'zoom bare' : 'zoom'}>
        {!bare && (
          <>
            <button aria-label="Приблизить" onClick={() => map.current?.zoomIn()}>
              <Icon name="plus" />
            </button>
            <button aria-label="Отдалить" onClick={() => map.current?.zoomOut()}>
              <Icon name="minus" />
            </button>
            <button aria-label="Вся карта" onClick={() => map.current?.fit()}>
              <Icon name="fit" />
            </button>
            {game.scenario !== 'egypt' && (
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
