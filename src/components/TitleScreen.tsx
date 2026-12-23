import { goalsTaken, lands, ownedBy, scenario, season, year } from '../game/engine';
import type { GameState, ScenarioId } from '../game/types';
import { AtlasView } from './Atlas';
import { Icon, plain } from './Icon';
import { Portrait } from './Portrait';
import { Tent } from './Tent';

interface Props {
  /** Сохранённая партия, если есть. */
  saved: GameState | null;
  bests: Record<ScenarioId, number | null>;
  onResume: () => void;
  onNew: (scenario: ScenarioId) => void;
  onRules: () => void;
  /** Нет — сервер не настроен, кнопки нет. */
  onOnline?: () => void;
}

const CAMPAIGNS: { id: ScenarioId; name: string; when: string; about: string; view: string }[] = [
  { id: 'europe', name: 'Завоевание Европы', when: '1803', about: '113 земель, союзы и коалиции', view: '170 400 420 300' },
  { id: 'egypt', name: 'Египетский поход', when: '1798', about: 'Три цели за 14 ходов', view: '560 760 420 300' },
];

const progress = (game: GameState) =>
  `${plain(season(game))} ${year(game)}, ход ${game.turn}. ` +
  (game.scenario === 'egypt' ? `Целей взято: ${goalsTaken(game)} из ${scenario(game).goals.length}` : `Земель: ${ownedBy(game, 'R').length} из ${lands(game).length}`);

export function TitleScreen({ saved, bests, onResume, onNew, onRules, onOnline }: Props) {
  return (
    <Tent className="title">
      <div className="hero">
        <Portrait />
        <h1>Роман</h1>
        <p>Завоевание Европы</p>
      </div>
      <nav className="folder" aria-label="Главное меню">
        {saved && (
          <button className="brass resume" onClick={onResume}>
            <span>
              <b>Продолжить</b>
              <small>{progress(saved)}</small>
            </span>
            <Icon name="next" />
          </button>
        )}
        <h2>{saved ? 'Новая партия' : 'Выбери поход'}</h2>
        <div className="campaigns">
          {CAMPAIGNS.map(({ id, name, when, about, view }) => (
            <button key={id} className="campaign" onClick={() => onNew(id)}>
              <span className="thumb">
                <AtlasView view={view} />
              </span>
              <span className="about">
                <b>
                  {name}, {when}
                </b>
                <small>{about}</small>
                {bests[id] !== null && (
                  <small className="best">
                    <Icon name="trophy" /> рекорд, ходов: {bests[id]}
                  </small>
                )}
              </span>
              <Icon name="next" />
            </button>
          ))}
        </div>
        <div className="more">
          {onOnline && (
            <button className="quiet" onClick={onOnline}>
              <Icon name="globe" /> Игра по сети
            </button>
          )}
          <button className="quiet" onClick={onRules}>
            <Icon name="book" /> Как играть
          </button>
        </div>
      </nav>
    </Tent>
  );
}
