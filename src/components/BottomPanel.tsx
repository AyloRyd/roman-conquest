import type { Dispatch, ReactNode } from 'react';
import { FACTIONS, REGIONS, UNIONS } from '../game/data';
import { isWinter, marchSize, unionOf } from '../game/engine';
import type { Action, FactionId, GameState, RegionId } from '../game/types';

const amountLabel = (game: GameState) =>
  game.mode === 'deploy' ? (game.step === 'all' ? 'Все' : `×${game.step}`) : game.share === 'all' ? 'Все' : '½';

const Card = ({ owner, children }: { owner: FactionId; children: ReactNode }) => (
  <>
    <div className="dot" style={{ background: FACTIONS[owner].color }} />
    <div className="txt">{children}</div>
  </>
);

function Info({ game }: { game: GameState }) {
  if (game.over) return <div className="txt">Игра окончена. Нажми ☰, чтобы начать заново.</div>;

  const land = (id: RegionId, extra: ReactNode) => {
    const { owner, troops } = game.regions[id];
    const union = unionOf(id);
    return (
      <Card owner={owner}>
        <b>{REGIONS[id].name}</b> · {owner === 'R' ? 'твоя земля' : FACTIONS[owner].name}
        <br />
        🪖 {troops} · 📈 +{REGIONS[id].income}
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
        · отправим {marchSize(game, game.selected)}
        <br />
        <span className="attack">Красная</span> — атака, <span className="move">зелёная</span> — переброска
      </>,
    );
  }
  if (game.viewed) return land(game.viewed, game.viewed === 'rus' && isWinter(game) && ' · ❄️ зима: −35% армии при атаке');
  if (game.mode === 'march')
    return (
      <Card owner="R">
        <b>Поход</b>
        <br />
        Нажми на свою землю с армией больше 1
      </Card>
    );
  return game.reserve > 0 ? (
    <Card owner="R">
      <b>Набор войск</b> · в резерве {game.reserve}
      <br />
      Нажимай на свои синие земли
    </Card>
  ) : (
    <Card owner="R">
      <b>Резерв пуст</b>
      <br />
      Переключись на «Поход»
    </Card>
  );
}

export function BottomPanel({ game, dispatch }: { game: GameState; dispatch: Dispatch<Action> }) {
  return (
    <footer className="panel">
      <div className="info">
        <Info game={game} />
      </div>
      <div className="actions">
        <div className="seg">
          <button className={game.mode === 'deploy' ? 'on' : ''} onClick={() => dispatch({ type: 'mode', mode: 'deploy' })}>
            🪖 Набор
          </button>
          <button className={game.mode === 'march' ? 'on' : ''} onClick={() => dispatch({ type: 'mode', mode: 'march' })}>
            ⚔️ Поход
          </button>
        </div>
        <button className="step-btn" aria-label="Сколько войск" onClick={() => dispatch({ type: 'cycleAmount' })}>
          {amountLabel(game)}
        </button>
        <button className="end-btn" onClick={() => dispatch({ type: 'endTurn' })}>
          Конец хода ▶
        </button>
      </div>
    </footer>
  );
}
