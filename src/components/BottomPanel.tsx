import type { Dispatch, ReactNode } from 'react';
import { FACTIONS, POPULATION, REGIONS, UNIONS } from '../game/data';
import { isWinter, marchSize, me, unionOf } from '../game/engine';
import { men, menShort, people } from '../game/men';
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
    const union = unionOf(id);
    return (
      <Card owner={owner}>
        <b>{REGIONS[id].name}</b> · {owner === viewer ? 'твоя земля' : FACTIONS[owner].name}
        <br />
        🪖 {men(troops)} · 👥 {people(POPULATION[id])} · 📈 +{men(REGIONS[id].income)} в ход
        {union && (game.unions.includes(union) ? ` · 🦅 ${UNIONS[union].name}` : ` · часть: ${UNIONS[union].name}`)}
        {extra}
      </Card>
    );
  };
  if (game.selected) {
    return land(
      game.selected,
      <>
        {' '}
        · отправим {men(marchSize(game, game.selected))}
        <br />
        <span className="attack">Красная</span> — атака, <span className="move">зелёная</span> — переброска
      </>,
    );
  }
  if (game.viewed) return land(game.viewed, game.viewed === 'rus' && isWinter(game) && ' · ❄️ зима: −35% армии при атаке');
  if (waiting) return <Card owner={f}>{waiting}</Card>;
  if (game.mode === 'march')
    return (
      <Card owner={f}>
        <b>Поход</b>
        <br />
        Нажми на свою землю: войска могут пойти из неё в разные стороны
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

export function BottomPanel({ game, dispatch, viewer = me(game), waiting }: Props) {
  const off = !!waiting;
  return (
    <footer className="panel">
      <div className="info">
        <Info game={game} viewer={viewer} waiting={waiting} />
      </div>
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
