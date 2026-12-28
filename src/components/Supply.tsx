import type { Dispatch } from 'react';
import { FACTIONS, REGIONS } from '../game/data';
import { force, me } from '../game/engine';
import { draftLine, lineView, routeVia } from '../game/supply';
import type { Action, FactionId, GameState, RegionId } from '../game/types';
import { Icon } from './Icon';

/** Показ линии на карте: включён ли он и какую дорогу игрок сейчас прокладывает. */
export interface SupplyDesk {
  on: boolean;
  /** К какой армии прокладывают и через какие земли; нет — просто смотрят. */
  draft: { id: RegionId; via: RegionId[]; fail?: RegionId } | null;
}
export const NO_SUPPLY: SupplyDesk = { on: false, draft: null };

/** Чью армию в этой земле показывать: свою, а если её тут нет — хозяина. */
function armyAt(game: GameState, viewer: FactionId | null, id: RegionId): FactionId | null {
  if (viewer && force(game, viewer, id)) return viewer;
  const { owner, troops } = game.regions[id];
  return troops && owner !== 'NEU' ? owner : null;
}
/** Армия, чья линия сейчас на карте. */
export function supplied(game: GameState, viewer: FactionId | null, desk: SupplyDesk): { f: FactionId; id: RegionId; path?: RegionId[]; via?: RegionId[] } | null {
  const id = game.selected ?? game.viewed;
  const f = id && desk.on ? armyAt(game, viewer, id) : null;
  if (!id || !f) return null;
  const draft = desk.draft?.id === id && f === viewer ? desk.draft : null;
  return { f, id, path: draft ? (routeVia(game, f, id, draft.via) ?? undefined) : undefined, via: draft?.via };
}
/** Нажатие на землю, пока игрок прокладывает дорогу: отметить её или снять отметку. */
export function mark(game: GameState, viewer: FactionId, desk: SupplyDesk, region: RegionId): SupplyDesk {
  const { draft } = desk;
  if (!draft || region === draft.id) return desk;
  if (draft.via.includes(region)) return { ...desk, draft: { id: draft.id, via: draft.via.filter((x) => x !== region) } };
  const via = [...draft.via, region];
  return { ...desk, draft: routeVia(game, viewer, draft.id, via) ? { id: draft.id, via } : { ...draft, fail: region } };
}

/** Доля силы: 0,85. */
export const share = (power: number) => power.toFixed(2).replace('.', ',');

/** Снабжение выбранной армии: сколько у неё силы, что с дорогой, показать и проложить самому. */
export function Supply({ game, viewer, desk, onDesk, dispatch, active }: { game: GameState; viewer: FactionId | null; desk: SupplyDesk; onDesk: (desk: SupplyDesk) => void; dispatch: Dispatch<Action>; active: boolean }) {
  const id = game.selected ?? game.viewed;
  const f = id && armyAt(game, viewer, id);
  const view = id && f ? lineView(game, f, id) : null;
  if (!id || !f || !view) return null;
  const mine = f === viewer && active && f === me(game);
  const draft = desk.on && mine && desk.draft?.id === id ? desk.draft : null;
  if (draft) {
    const path = routeVia(game, f, id, draft.via);
    const plan = path && draftLine(game, f, id, path);
    return (
      <section className="paper supply on">
        <p>
          Нажимай на карте земли, через которые вести линию; ещё одно нажатие снимает отметку.{' '}
          {draft.fail && <b className="attack">Через «{REGIONS[draft.fail].name}» не провести. </b>}
          {plan && (
            <>
              Земель в пути: <b>{path.length}</b>, сила армии <b>×{share(plan.power)}</b>, {plan.turns ? <>строить ходов: <b>{plan.turns}</b>.</> : 'дорога уже готова.'}
              {view.now && plan.turns > 0 && ' Пока строят, обозы идут по старой.'}
            </>
          )}
        </p>
        <div className="supply-acts">
          <button
            className="quiet"
            disabled={!path}
            onClick={() => {
              dispatch({ type: 'supply', region: id, path });
              onDesk({ on: true, draft: null });
            }}
          >
            <Icon name="check" /> Проложить
          </button>
          <button className="quiet" onClick={() => onDesk({ on: true, draft: null })}>
            <Icon name="close" /> Отмена
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className={desk.on ? 'paper supply on' : 'paper supply'}>
      <p>
        {f !== viewer && `${FACTIONS[f].name}: `}
        {f === viewer ? 'Сила' : 'сила'} армии <b className={view.power < 0.7 ? 'attack' : undefined}>×{share(view.power)}</b>.{' '}
        {view.now ? `Линия снабжения готова, земель в ней: ${view.now.length}.` : view.cut ? 'Линии снабжения нет, армия в окружении.' : 'Линии снабжения нет, но и врага рядом нет.'}
        {view.plan && (view.turns !== null ? ` ${view.now ? 'Новую дорогу достроят' : 'Её проложат'} через ходов: ${view.turns}.` : view.now ? '' : ' Проложить её пока негде.')}
        {view.manual && ' Дорогу выбрал ты.'}
      </p>
      <div className="supply-acts">
        <button className="quiet" aria-pressed={desk.on} onClick={() => onDesk({ on: !desk.on, draft: null })}>
          <Icon name="link" /> {desk.on ? 'Скрыть линию' : 'Показать линию снабжения'}
        </button>
        {desk.on && mine && (
          <button className="quiet" onClick={() => onDesk({ on: true, draft: { id, via: [] } })}>
            <Icon name="edit" /> Проложить самому
          </button>
        )}
        {desk.on && mine && view.manual && (
          <button className="quiet" onClick={() => dispatch({ type: 'supply', region: id, path: null })}>
            <Icon name="repeat" /> Пусть ведёт игра
          </button>
        )}
      </div>
    </section>
  );
}
