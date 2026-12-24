import type { Dispatch, ReactNode } from 'react';
import { FACTIONS, POPULATION, REGIONS, STATE_OF, STATES, UNIONS } from '../game/data';
import { canMarch, crossing, frozen, routes, marchSize, me, ownedBy, unionOf } from '../game/engine';
import { atWar, canPass, guestsIn, lawful, relation, sideName, sideOf, truceLeft } from '../game/diplomacy';
import { men, menShort, people } from '../game/men';
import type { Action, DeployStep, FactionId, GameState, MarchShare, RegionId, Side } from '../game/types';
import { CountryCard } from './CountryCard';
import { Assault, Deeds, Landings, Loan } from './Diplomacy';
import { Icon, type IconName } from './Icon';
import { Border } from './Staff';

export const Tag = ({ icon, kind = '', children }: { icon: IconName; kind?: string; children: ReactNode }) => (
  <span className={`tag ${kind}`}>
    <Icon name={icon} />
    {children}
  </span>
);

/** Буква «i» у названия страны: как посмотреть её целиком. Открывается наведением, а на телефоне нажатием. */
const CountryHint = ({ side, onOpen }: { side: Side; onOpen: () => void }) => (
  <span className="info">
    <button type="button" className="info-mark" aria-label="Как посмотреть всю страну">
      i
    </button>
    <span className="info-pop">
      <span className="info-text">
        Здесь только эта земля. Чтобы посмотреть всю страну, перейди в режим дипломатии: флажок <Icon name="flag" /> на карте.
        <button type="button" onClick={onOpen}>
          Показать страну: {sideName(side)}
        </button>
      </span>
    </span>
  </span>
);

/** Карточка земли: чья она, что в ней стоит и кто мы друг другу. */
function LandCard({ game, viewer, id, onCountry, children }: { game: GameState; viewer: FactionId | null; id: RegionId; onCountry: () => void; children?: ReactNode }) {
  const { owner, troops } = game.regions[id];
  const side = sideOf(game, id);
  const guests = guestsIn(game, id);
  const union = unionOf(id);
  const heir = lawful(id);
  const mine = side === viewer;
  const rel = viewer && !mine && game.scenario !== 'egypt' ? relation(game, viewer, side) : null;
  const truce = viewer ? truceLeft(game, viewer, side) : 0;
  return (
    <article className="paper land-card" style={{ '--flag': FACTIONS[owner].color } as React.CSSProperties}>
      <header>
        <h2>{REGIONS[id].name}</h2>
        <p>
          {mine ? 'твоя земля' : sideName(side)}
          {game.scenario === 'europe' && <CountryHint side={side} onOpen={onCountry} />}
        </p>
      </header>
      <dl>
        <div>
          <dt>Войска</dt>
          <dd>{men(guests.reduce((sum, [, n]) => sum + n, troops))}</dd>
        </div>
        <div>
          <dt>Рекруты в ход</dt>
          <dd>+{men(REGIONS[id].income)}</dd>
        </div>
        <div>
          <dt>Население</dt>
          <dd>{people(POPULATION[id])}</dd>
        </div>
      </dl>
      <div className="tags">
        {rel === 'war' && <Tag icon="sword" kind="war">война</Tag>}
        {rel === 'ally' && <Tag icon="rings" kind="ally">союзник</Tag>}
        {rel === 'peace' && <Tag icon="olive">{truce > 0 ? `перемирие, осталось ходов: ${truce}` : 'мир'}</Tag>}
        {rel === 'peace' && canPass(game, viewer!, side) && <Tag icon="gate" kind="ally">пропускает твои войска</Tag>}
        {rel === 'peace' && canPass(game, side, viewer!) && <Tag icon="gate">ты пропускаешь их войска</Tag>}
        {heir !== side && (
          <Tag icon="flag">по закону {heir === viewer ? 'твоя' : STATES[STATE_OF[id]].home === 'NEU' ? STATES[heir].name : FACTIONS[heir as FactionId].name}</Tag>
        )}
        {game.lent?.[id] && (
          <Tag icon="rings" kind="ally">
            на время от союзника: {FACTIONS[game.lent[id]!.from].name}
          </Tag>
        )}
        {union && <Tag icon="eagle" kind={game.unions.includes(union) ? 'gold' : ''}>{UNIONS[union].name}</Tag>}
        {frozen(game, id) && <Tag icon="snow">зима: при атаке −35% армии</Tag>}
        {guests.length > 0 && (
          <Tag icon="shield" kind="ally">
            обороняют вместе: {sideName(side)} {men(troops)}, {guests.map(([f, n]) => `${sideName(f)} ${men(n)}`).join(', ')}
          </Tag>
        )}
      </div>
      {children}
    </article>
  );
}

/** Записка вместо карточки: что делать сейчас. */
const Note = ({ title, icon, children }: { title: ReactNode; icon: IconName; children: ReactNode }) => (
  <article className="paper note hint">
    <Icon name={icon} />
    <div>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  </article>
);

function Info({ game, viewer, waiting, onCountry }: { game: GameState; viewer: FactionId | null; waiting?: ReactNode; onCountry: () => void }) {
  if (game.over) return <Note title="Игра окончена" icon="trophy">Открой меню, чтобы начать заново.</Note>;
  if (game.selected && !game.viewed)
    return (
      <LandCard game={game} viewer={viewer} id={game.selected} onCountry={onCountry}>
        <p className="route">
          Выступят <b>{men(marchSize(game, game.selected))}</b> Нажми, куда идти: <span className="attack">красная</span> — атака, <span className="move">зелёная</span> — переброска, серая — войны нет.
          {[...routes(game, game.selected, me(game)).keys()].some((id) => atWar(game, me(game), sideOf(game, id)) && crossing(game, game.selected!, id)) &&
            ' Атака через море займёт два хода: сначала десант выйдет в море, высадится на следующем.'}
        </p>
      </LandCard>
    );
  if (game.viewed) return <LandCard game={game} viewer={viewer} id={game.viewed} onCountry={onCountry} />;
  if (waiting) return <article className="paper note">{waiting}</article>;
  const f = me(game);
  if (game.mode === 'march') {
    const ready = ownedBy(game, f).filter((id) => canMarch(game, id)).length;
    return (
      <Note title={ready ? 'Куда поведём армию?' : 'Все армии уже сходили'} icon="sword">
        {ready ? (
          <>
            Готовы выступить армии в <b>{ready}</b> землях. Нажми свою землю и соседнюю или сразу вражескую, чтобы ударить с нескольких сторон.
          </>
        ) : (
          'Заверши ход: отдохнувшие войска снова смогут идти.'
        )}
      </Note>
    );
  }
  return game.reserve > 0 ? (
    <Note title={`В резерве ${men(game.reserve)}`} icon="shako">
      Нажимай на свои {f === 'R' ? 'синие ' : ''}земли, чтобы поставить туда рекрутов.
    </Note>
  ) : (
    <Note title="Резерв пуст" icon="shako">
      Новые рекруты придут в начале хода. Пора переключиться на поход.
    </Note>
  );
}

const STEPS: DeployStep[] = [1, 5, 'all'];
const SHARES: [MarchShare, string, string][] = [
  ['third', '1/3', 'Треть армии'],
  ['half', '1/2', 'Половина армии'],
  ['all', 'Все', 'Вся армия'],
];

interface Props {
  game: GameState;
  dispatch: Dispatch<Action>;
  /** Игра по сети: чья держава у этого экрана. */
  viewer?: FactionId | null;
  /** Ходит другой игрок: что показать вместо подсказок; кнопки неактивны. */
  waiting?: ReactNode;
  /** Режим «Дипломатия»: вместо земли — карточка всей страны. */
  diplo: boolean;
  onToggleDiplo: () => void;
  country: Side | null;
  /** На планшете под запиской много места: показываем слабые места границы. */
  roomy?: boolean;
  /** Закладки рядом с «Концом хода»: на телефоне. */
  tabs?: ReactNode;
}

/** Чужая земля, карточка которой открыта в свой ход: с ней можно вести дипломатию. */
const foreign = (game: GameState, viewer: FactionId | null) =>
  game.viewed && viewer === me(game) && !game.over && game.scenario === 'europe' && game.regions[game.viewed].owner !== viewer ? sideOf(game, game.viewed) : null;

export function Orders({ game, dispatch, viewer = me(game), waiting, tabs, roomy, diplo, onToggleDiplo, country }: Props) {
  const off = !!waiting || game.over;
  const talks = !off && viewer === me(game) && country !== viewer;
  const side = diplo ? (talks ? country : null) : off ? null : foreign(game, viewer);
  /** Набор и поход — дело обычной карты. */
  const setMode = (mode: GameState['mode']) => {
    if (diplo) onToggleDiplo();
    if (!diplo || game.mode !== mode) dispatch({ type: 'mode', mode });
  };
  const march = game.mode === 'march';
  // движок умеет только «следующее количество»: доходим до нужного шагами
  const choose = (order: readonly unknown[], now: unknown, to: unknown) => {
    const n = (order.indexOf(to) - order.indexOf(now) + order.length) % order.length;
    for (let i = 0; i < n; i++) dispatch({ type: 'cycleAmount' });
  };
  const open = !!(game.viewed ?? game.selected);
  const fleets = !diplo && viewer && <Landings game={game} viewer={viewer} dispatch={dispatch} />;
  return (
    <section className="orders">
      <div className="brief">
        {!open && fleets}
        {!diplo ? (
          <Info game={game} viewer={viewer} waiting={waiting} onCountry={onToggleDiplo} />
        ) : country ? (
          <CountryCard game={game} viewer={viewer} side={country} />
        ) : (
          <Note title="Дипломатия" icon="flag">
            Нажми на любую страну: увидишь её целиком, её силы и отношения с тобой.
          </Note>
        )}
        {roomy && !diplo && viewer && !game.over && !game.selected && !game.viewed && (
          <section className="border threats">
            <Border game={game} f={viewer} />
          </section>
        )}
        {!diplo && !off && viewer === me(game) && <Assault game={game} dispatch={dispatch} />}
        {open && fleets}
        {!diplo && !off && viewer && viewer === me(game) && <Loan game={game} viewer={viewer} dispatch={dispatch} />}
        {side && viewer && <Deeds key={side} game={game} viewer={viewer} side={side} dispatch={dispatch} />}
      </div>
      <div className="controls">
        <div className="seg mode" role="group" aria-label="Что делаем">
          <button disabled={off} aria-pressed={!diplo && !march} onClick={() => setMode('deploy')}>
            <Icon name="shako" /> Набор
          </button>
          <button disabled={off} aria-pressed={!diplo && march} onClick={() => setMode('march')}>
            <Icon name="sword" /> Поход
          </button>
        </div>
        <div className="seg amount" role="group" aria-label="Сколько войск">
          {march
            ? SHARES.map(([share, text, label]) => (
                <button key={share} disabled={off} aria-pressed={game.share === share} aria-label={label} title={label} onClick={() => dispatch({ type: 'share', share })}>
                  {text}
                </button>
              ))
            : STEPS.map((step) => (
                <button key={step} disabled={off} aria-pressed={game.step === step} onClick={() => choose(STEPS, game.step, step)}>
                  {step === 'all' ? 'Все' : menShort(step)}
                </button>
              ))}
        </div>
        <div className="finish">
          {tabs}
          <button className="brass" disabled={off} onClick={() => dispatch({ type: 'endTurn' })}>
            Конец хода <Icon name="next" />
          </button>
        </div>
      </div>
    </section>
  );
}
