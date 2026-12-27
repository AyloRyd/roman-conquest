import { useState } from 'react';
import { version } from '../../package.json';
import { CHAPTER_IDS, chapterOf, CHAPTERS } from '../game/chapters';
import { goalsTaken, lands, ownedBy, scenario, month, year } from '../game/engine';
import { FACTIONS, PLAYABLE, REGION_IDS, SCENARIOS, startingRegions } from '../game/data';
import { menShort } from '../game/men';
import { loadBest } from '../game/storage';
import type { FactionId, GameState, ScenarioId } from '../game/types';
import { Atlas, AtlasView, eraOf } from './Atlas';
import { Face } from './Flag';
import { Icon, plain } from './Icon';
import { Portrait } from './Portrait';
import { Tent } from './Tent';

interface Props {
  /** Сохранённая партия, если есть. */
  saved: GameState | null;
  onResume: () => void;
  onNew: (scenario: ScenarioId, f: FactionId) => void;
  onRules: () => void;
  /** Нет — сервер не настроен, кнопки нет. */
  onOnline?: () => void;
}

const CAMPAIGNS: { id: ScenarioId; name: string; when: string; about: string; view: string }[] = [
  { id: 'europe', name: 'Завоевание Европы', when: '1803', about: 'Наполеоновские войны до 1815 года: по истории или своим путём', view: '170 400 420 300' },
  { id: 'seven', name: 'Семилетняя война', when: '1756', about: 'Фридрих против трёх империй: 82 месяца, десять держав', view: '380 330 420 300' },
  ...CHAPTER_IDS.map((id) => ({ id, name: CHAPTERS[id].name, ...CHAPTERS[id].card })),
  { id: 'egypt', name: 'Египетский поход', when: '1798', about: 'Три цели за 18 ходов', view: '560 760 420 300' },
];

const progress = (game: GameState) =>
  `${game.players[0] === 'R' ? '' : `${FACTIONS[game.players[0]].name}. `}${plain(month(game))} ${year(game)}, ход ${game.turn}. ` +
  (game.scenario === 'egypt' ? `Целей взято: ${goalsTaken(game)} из ${scenario(game).goals.length}` : `Земель: ${ownedBy(game, game.players[0]).length} из ${lands(game).length}`);

/** Насколько трудно начинать: по силам, врагам на старте и соседям. */
const CHALLENGE: Partial<Record<FactionId, string>> = { R: 'против коалиции', GBR: 'легко', ESP: 'легко', RUS: 'легко', AUT: 'средне', OTT: 'средне', SWE: 'средне', PRU: 'трудно', POR: 'очень трудно' };

/** В Семилетней войне: чего держава добивалась и вышло ли у неё. */
const FATE: Partial<Record<FactionId, string>> = { PRU: 'одна против всех', GBR: 'главный победитель', AUT: 'вернуть Силезию', BOU: 'война на два фронта', RUS: 'взять Кёнигсберг', SWE: 'вернуть Штеттин', ESP: 'поход на Лиссабон', POR: 'устоять', POL: 'без армии', OTT: 'в стороне' };

function PowerPick({ era, onPick, onBack }: { era: Exclude<ScenarioId, 'egypt'>; onPick: (f: FactionId) => void; onBack: () => void }) {
  const start = startingRegions(era);
  return (
    <>
      <h2>За кого играешь?</h2>
      <div className="powers-pick">
        {PLAYABLE[era].map((f) => {
          const own = REGION_IDS.filter((id) => start[id].owner === f);
          const best = era === 'europe' ? loadBest('europe', f) : null;
          return (
            <button key={f} className="pick" onClick={() => onPick(f)}>
              <Face side={f} />
              <b>{f === 'R' ? 'Роман' : FACTIONS[f].name}</b>
              <small aria-label={`Земель: ${own.length}`}>
                <Icon name="map" /> {own.length} <Icon name="shako" /> {menShort(own.reduce((sum, id) => sum + start[id].troops, 0))}
              </small>
              <small className={best ? 'best' : undefined}>{best ? `рекорд, ходов: ${best}` : (chapterOf(era)?.fate ?? (era === 'seven' ? FATE : CHALLENGE))[f]}</small>
            </button>
          );
        })}
      </div>
      <div className="more">
        <button className="quiet" onClick={onBack}>
          <Icon name="back" /> Назад
        </button>
      </div>
    </>
  );
}

export function TitleScreen({ saved, onResume, onNew, onRules, onOnline }: Props) {
  const [picking, setPicking] = useState<Exclude<ScenarioId, 'egypt'> | null>(null);
  if (picking)
    return (
      <Tent className="title">
        <div className="hero">
          <Portrait />
          <h1>Роман</h1>
          <p>{SCENARIOS[picking].name}</p>
        </div>
        <nav className="folder" aria-label="Выбор державы">
          <PowerPick era={picking} onPick={(f) => onNew(picking, f)} onBack={() => setPicking(null)} />
        </nav>
      </Tent>
    );
  const bests: Partial<Record<ScenarioId, number | null>> = { europe: loadBest('europe'), egypt: loadBest('egypt') };
  return (
    <Tent className="title">
      <div className="hero">
        <Portrait />
        <h1>Роман</h1>
        <p>Завоевание Европы</p>
        <small className="version">Версия {version}</small>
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
            <button key={id} className="campaign" onClick={() => (id === 'egypt' ? onNew(id, 'R') : setPicking(id))}>
              <span className="thumb">
                {id === 'seven' || chapterOf(id) ? <Atlas era={eraOf(id)} view={view} /> : <AtlasView view={view} />}
              </span>
              <span className="about">
                <b>
                  {name}, {when}
                </b>
                <small>{about}</small>
                {!!bests[id] && (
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
