import face from '../assets/face.jpg?inline';

interface Props {
  hasSave: boolean;
  best: number | null;
  onResume: () => void;
  onNew: () => void;
  onRules: () => void;
}

export function TitleScreen({ hasSave, best, onResume, onNew, onRules }: Props) {
  return (
    <div className="title-screen">
      <div className="hero">
        <img className="avatar" src={face} alt="Роман" />
        <svg viewBox="0 0 210 100" aria-hidden="true">
          <path d="M6 86 Q105 -14 204 86 Q160 68 105 70 Q50 68 6 86Z" fill="#111" stroke="#d4ad55" strokeWidth="3" />
          <circle cx="105" cy="46" r="13" fill="#2f5fd0" />
          <circle cx="105" cy="46" r="8.5" fill="#fff" />
          <circle cx="105" cy="46" r="4" fill="#d0242b" />
        </svg>
      </div>
      <h1>РОМАН</h1>
      <div className="sub">Завоевание Европы · 1805</div>
      {hasSave && (
        <button className="big" onClick={onResume}>
          ▶ Продолжить
        </button>
      )}
      <button className={hasSave ? 'big sec' : 'big'} onClick={onNew}>
        ⚔️ {hasSave ? 'Новая игра' : 'В поход!'}
      </button>
      <button className="big sec" onClick={onRules}>
        📜 Как играть
      </button>
      <div className="best">{best !== null && `🏆 Рекорд, ходов: ${best}`}</div>
    </div>
  );
}
