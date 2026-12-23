import face from '../assets/face.jpg?inline';
import type { ScenarioId } from '../game/types';
import { BicorneShape } from './Bicorne';

interface Props {
  hasSave: boolean;
  bests: Record<ScenarioId, number | null>;
  onResume: () => void;
  onNew: (scenario: ScenarioId) => void;
  onRules: () => void;
  /** Нет — сервер не настроен, кнопки нет. */
  onOnline?: () => void;
}

export function TitleScreen({ hasSave, bests, onResume, onNew, onRules, onOnline }: Props) {
  const records = [
    bests.europe !== null && `Европа — ${bests.europe}`,
    bests.egypt !== null && `Египет — ${bests.egypt}`,
  ].filter(Boolean);
  return (
    <div className="title-screen">
      <div className="hero">
        <img className="avatar" src={face} alt="Роман" />
        <svg viewBox="0 0 210 100" aria-hidden="true">
          <BicorneShape />
        </svg>
      </div>
      <h1>РОМАН</h1>
      <div className="sub">Завоевание Европы · 1800</div>
      {hasSave && (
        <button className="big" onClick={onResume}>
          ▶ Продолжить
        </button>
      )}
      <button className={hasSave ? 'big sec' : 'big'} onClick={() => onNew('europe')}>
        ⚔️ {hasSave ? 'Новая игра' : 'В поход!'}
      </button>
      <button className="big sec" onClick={() => onNew('egypt')}>
        🐫 Египетский поход
      </button>
      {onOnline && (
        <button className="big sec" onClick={onOnline}>
          🌐 Игра по сети
        </button>
      )}
      <button className="big sec" onClick={onRules}>
        📜 Как играть
      </button>
      <div className="best">{records.length > 0 && `🏆 Рекорды, ходов: ${records.join(' · ')}`}</div>
    </div>
  );
}
