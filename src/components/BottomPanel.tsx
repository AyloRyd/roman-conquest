import type { Dispatch, ReactNode } from 'react';
import { FACTIONS, POPULATION, REGIONS, UNIONS } from '../game/data';
import { frozen, marchSize, me, unionOf } from '../game/engine';
import { guestsIn, sideName, sideOf } from '../game/diplomacy';
import { men, menShort, people } from '../game/men';
import { Assault, Deeds, Relations } from './Diplomacy';
import type { Action, FactionId, GameState, RegionId } from '../game/types';

const amountLabel = (game: GameState) =>
  game.mode === 'deploy' ? (game.step === 'all' ? 'Все' : `+${menShort(game.step)}`) : game.share === 'all' ? 'Все' : '½';

const Card = ({ owner, children }: { owner: FactionId; children: ReactNode }) => (
  <>
    <div className="dot" style={{ background: FACTIONS[owner].color }} />
    <div className="txt">{children}</div>
  </>
);

function Info({ game, viewer, waiting }: { game: GameState; viewer: FactionId | null; waiting?: ReactNode }) {
  if (game.over) return <div className="txt">Игра окончена. Нажми ☰, чтобы начать заново.</div>;
  const f = me(game);

  const land = (id: RegionId, extra: ReactNode) => {
    const { owner, troops } = game.regions[id];
    const guests = guestsIn(game, id);
    const union = unionOf(id);
    return (
      <Card owner={owner}>
        <b>{REGIONS[id].name}</b> · {owner === viewer ? 'твоя земля' : sideName(sideOf(game, id))}
        <br />
        🪖 {men(guests.reduce((sum, [, n]) => sum + n, troops))} · 👥 {people(POPULATION[id])} · 📈 +{men(REGIONS[id].income)} в ход
        {union && (game.unions.includes(union) ? ` · 🦅 ${UNIONS[union].name}` : ` · часть: ${UNIONS[union].name}`)}
        {guests.length > 0 && (
          <>
            <br />🛡️ Обороняют вместе: {sideName(sideOf(game, id))} {men(troops)}, {guests.map(([f, n]) => `${sideName(f)} ${men(n)}`).join(', ')}
          </>
        )}
        {extra}
        <Relations game={game} viewer={viewer} id={id} />
      </Card>
    );
  };
  if (game.selected && !game.viewed) {
    return land(
      game.selected,
      <>
        {' '}
        · отправим {men(marchSize(game, game.selected))}
        <br />
        <span className="attack">Красная</span> — атака, <span className="move">зелёная</span> — переброска, серая — войны нет
      </>,
    );
  }
  if (game.viewed) return land(game.viewed, frozen(game, game.viewed) && ' · ❄️ зима: −35% армии при атаке');
  if (waiting) return <Card owner={f}>{waiting}</Card>;
  if (game.mode === 'march')
    return (
      <Card owner={f}>
        <b>Поход</b>
        <br />
        Нажми на свою землю, чтобы пойти из неё, или сразу на вражескую, чтобы ударить с нескольких сторон
      </Card>
    );
  return game.reserve > 0 ? (
    <Card owner={f}>
      <b>Набор войск</b> · в резерве {men(game.reserve)}
      <br />
      Нажимай на свои {f === 'R' ? 'синие ' : ''}земли
    </Card>
  ) : (
    <Card owner={f}>
      <b>Резерв пуст</b>
      <br />
      Переключись на «Поход»
    </Card>
  );
}

interface Props {
  game: GameState;
  dispatch: Dispatch<Action>;
  /** Игра по сети: чья держава у этого экрана. */
  viewer?: FactionId | null;
  /** Ходит другой игрок: что показать вместо подсказок; кнопки неактивны. */
  waiting?: ReactNode;
}

/** Чужая земля, карточка которой открыта в свой ход: с ней можно вести дипломатию. */
const foreign = (game: GameState, viewer: FactionId | null) =>
  game.viewed && viewer === me(game) && !game.over && game.scenario === 'europe' && game.regions[game.viewed].owner !== viewer ? sideOf(game, game.viewed) : null;

export function BottomPanel({ game, dispatch, viewer = me(game), waiting }: Props) {
  const off = !!waiting;
  const side = off ? null : foreign(game, viewer);
  return (
    <footer className="panel">
      <div className="info">
        <Info game={game} viewer={viewer} waiting={waiting} />
      </div>
      {!off && viewer === me(game) && <Assault game={game} dispatch={dispatch} />}
      {side && viewer && <Deeds key={side} game={game} viewer={viewer} side={side} dispatch={dispatch} />}
      <div className="actions">
        <div className="seg">
          <button disabled={off} className={game.mode === 'deploy' ? 'on' : ''} onClick={() => dispatch({ type: 'mode', mode: 'deploy' })}>
            🪖 Набор
          </button>
          <button disabled={off} className={game.mode === 'march' ? 'on' : ''} onClick={() => dispatch({ type: 'mode', mode: 'march' })}>
            ⚔️ Поход
          </button>
        </div>
        <button disabled={off} className="step-btn" aria-label="Сколько войск" onClick={() => dispatch({ type: 'cycleAmount' })}>
          {amountLabel(game)}
        </button>
        <button disabled={off} className="end-btn" onClick={() => dispatch({ type: 'endTurn' })}>
          Конец хода ▶
        </button>
      </div>
    </footer>
  );
}
