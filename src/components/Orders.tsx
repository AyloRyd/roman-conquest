import type { Dispatch, ReactNode } from 'react';
import { BALANCE, FACTIONS, POPULATION, REGIONS, UNIONS } from '../game/data';
import { besieged, canDraft, canMarch, force, crossing, fallback, frozen, idle, routes, draftCap, draftRoom, marching, marchSize, me, ownedBy, party, pressing, ready, recruits, standOrder, united, unionOf, yieldOf } from '../game/engine';
import { cutOff } from '../game/supply';
import { atWar, canPass, guestsIn, lawful, relation, sideName, sideOf, truceLeft } from '../game/diplomacy';
import { men, people } from '../game/men';
import type { Action, FactionId, GameState, RegionId, Side } from '../game/types';
import { CountryCard } from './CountryCard';
import { Assault, Deeds, Landings, Loan } from './Diplomacy';
import { Icon, type IconName } from './Icon';
import { Border } from './Staff';
import { Supply, type SupplyDesk } from './Supply';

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
  const heir = lawful(game, id);
  const mine = side === viewer;
  const rel = viewer && !mine && game.scenario !== 'egypt' ? relation(game, viewer, side) : null;
  const truce = viewer ? truceLeft(game, viewer, side) : 0;
  // в окружении может быть хозяин земли, а может — только армия, которая у него гостит
  const cut = [owner, ...guests.map(([f]) => f)].filter((f) => cutOff(game, f).has(id));
  const starving = !!viewer && cut.includes(viewer);
  return (
    <article className="paper land-card" style={{ '--flag': FACTIONS[owner].color } as React.CSSProperties}>
      <header>
        <h2>{REGIONS[id].name}</h2>
        <p>
          {mine ? 'твоя земля' : sideName(side)}
          {game.scenario !== 'egypt' && <CountryHint side={side} onOpen={onCountry} />}
        </p>
      </header>
      <dl>
        <div>
          <dt>Войска</dt>
          <dd>{guests.length || troops ? men(guests.reduce((sum, [, n]) => sum + n, troops)) : 'нет'}</dd>
        </div>
        <div>
          <dt>Рекруты в ход</dt>
          <dd>+{men(yieldOf(game, id))}</dd>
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
          <Tag icon="flag">по закону {heir === viewer ? 'твоя' : sideName(heir)}</Tag>
        )}
        {game.lent?.[id] && (
          <Tag icon="rings" kind="ally">
            на время от союзника: {FACTIONS[game.lent[id]!.from].name}
          </Tag>
        )}
        {union && <Tag icon="eagle" kind={united(game, id) ? 'gold' : ''}>{UNIONS[union].name}</Tag>}
        {cut.length > 0 && <Tag icon="warn" kind="war">в окружении{starving || (cut.length === 1 && cut[0] === owner) ? '' : `: ${cut.map(sideName).join(', ')}`}</Tag>}
        {frozen(game, id) && <Tag icon="snow">зима: при атаке −35% армии</Tag>}
        {guests.length > 0 && (
          <Tag icon="shield" kind="ally">
            обороняют вместе: {sideName(side)} {men(troops)}, {guests.map(([f, n]) => `${sideName(f)} ${men(n)}`).join(', ')}
          </Tag>
        )}
      </div>
      {starving && (
        <p className="route">
          Без линии снабжения{' '}
          {force(game, viewer, id) > 0 && (
            <>
              в конце хода здесь погибнет <b>{men(Math.ceil(force(game, viewer, id) * BALANCE.cutOffLoss))}</b>,{' '}
            </>
          )}
          атака и оборона слабее на {Math.round((1 - BALANCE.cutOffPower) * 100)}%.
        </p>
      )}
      {children}
    </article>
  );
}

/** Приказ своей земле на случай поражения. Отступать некуда — переключатель не работает: стоят насмерть. */
function Stand({ game, dispatch }: { game: GameState; dispatch: Dispatch<Action> }) {
  const id = game.selected ?? game.viewed;
  if (!id || game.classic || game.regions[id].owner !== me(game) || !game.regions[id].troops) return null;
  const to = fallback(game, id);
  const firm = !to || standOrder(game, id);
  return (
    <div className="stand">
      <div className="seg" role="group" aria-label="Если проиграем оборону">
        {[false, true].map((x) => (
          <button key={String(x)} disabled={!to} aria-pressed={firm === x} onClick={() => firm !== x && dispatch({ type: 'stand', region: id })}>
            <Icon name={x ? 'shield' : 'repeat'} /> {x ? 'Стоять насмерть' : 'Отступить'}
          </button>
        ))}
      </div>
      <p>{!to ? 'Отступать некуда: здесь будут стоять насмерть.' : firm ? 'При поражении армия погибнет вся, но враг потеряет больше.' : `При поражении половина армии уйдёт: «${REGIONS[to].name}».`}</p>
    </div>
  );
}

/** Чем кончится неудачная атака при нынешнем приказе. */
const defeat = (game: GameState) => (game.classic ? '' : pressing(game) ? ' Не возьмут землю — погибнут все, но и врагов убьют больше.' : ' Не возьмут землю — отойдут, половина уцелеет.');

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
          {defeat(game)}
        </p>
      </LandCard>
    );
  if (game.viewed)
    return (
      <LandCard game={game} viewer={viewer} id={game.viewed} onCountry={onCountry}>
        {game.mode === 'march' && viewer === me(game) && game.regions[game.viewed].owner !== viewer && force(game, viewer, game.viewed) > 0 && (
          <p className="route">
            {canMarch(game, game.viewed) ? (
              <>
                Твоя армия здесь может выступить: <b>{men(ready(game, game.viewed))}</b> Нажми на эту землю ещё раз, чтобы выбрать её.
              </>
            ) : (
              `${idle(game, game.viewed)}.`
            )}
          </p>
        )}
        {game.mode === 'deploy' && canDraft(game, game.viewed) && viewer === me(game) && (
          <p className="route">
            {draftCap(game.viewed) ? (
              <>
                {game.regions[game.viewed].owner !== viewer && 'Рейнский союз: рекруты с этой земли идут тебе. '}
                Здесь можно набрать ещё <b>{men(draftRoom(game, game.viewed))}</b> в этом ходу, всего {men(draftCap(game.viewed, besieged(game, game.viewed)))}:{' '}
                {besieged(game, game.viewed) ? 'в окружении встают только рекруты самой провинции.' : 'столько позволяет население.'}
              </>
            ) : (
              'В пустыне набирать некого, но войска сюда привести можно.'
            )}
          </p>
        )}
      </LandCard>
    );
  if (waiting) return <article className="paper note">{waiting}</article>;
  const f = me(game);
  if (game.mode === 'march' && game.party) {
    const { from, goals } = party(game);
    return (
      <Note title={from.length ? `Отмечено: ${from.length}, выступят ${men(from.reduce((sum, id) => sum + marchSize(game, id), 0))}` : 'Отметь свои провинции'} icon="sword">
        {!from.length ? (
          'Нажми по очереди земли, из которых выступят армии, а потом вражескую: они ударят вместе.'
        ) : (
          <>
            {from.map((id) => REGIONS[id].name).join(', ')}. {goals.length ? <>Нажми <span className="attack">красную</span> землю: армии сразу ударят вместе.{defeat(game)}</> : 'Общей цели у них нет: сними с кого-нибудь отметку.'}
          </>
        )}
      </Note>
    );
  }
  if (game.mode === 'march') {
    const able = ownedBy(game, f).filter((id) => canMarch(game, id)).length;
    return (
      <Note title={able ? 'Куда поведём армию?' : 'Все армии уже сходили'} icon="sword">
        {able ? (
          <>
            Готовы выступить армии в <b>{able}</b> землях. Нажми свою землю, потом соседнюю. Чтобы ударить из нескольких сразу, включи «Несколько провинций».
          </>
        ) : (
          'Заверши ход: отдохнувшие войска снова смогут идти.'
        )}
      </Note>
    );
  }
  return game.reserve > 0 ? (
    <Note title={`В резерве ${men(game.reserve)}`} icon="shako">
      Нажми свою {f === 'R' ? 'синюю ' : ''}землю, выбери ползунком, сколько рекрутов туда поставить, и нажми «Рекрутировать».
    </Note>
  ) : (
    <Note title="Резерв пуст" icon="shako">
      Новые рекруты придут в начале хода. Пора переключиться на поход.
    </Note>
  );
}

/** Своя земля или земля союзника по Рейнскому союзу, выбранная в наборе: в неё пойдут рекруты. */
const camped = (game: GameState) => (game.mode === 'deploy' && game.viewed && canDraft(game, game.viewed) ? game.viewed : null);

/** Ползунок количества: в наборе — сколько рекрутов встанет в выбранную землю, в походе — сколько выступит. Деление — один отряд, 10 тысяч. */
function Amount({ game, off, dispatch }: { game: GameState; off: boolean; dispatch: Dispatch<Action> }) {
  const march = game.mode === 'march';
  const ids = marching(game);
  const camp = camped(game);
  const most = march ? ids.reduce((sum, id) => sum + ready(game, id), 0) : camp ? Math.min(game.reserve, draftRoom(game, camp)) : 0;
  const now = march ? ids.reduce((sum, id) => sum + marchSize(game, id), 0) : game.step === 'all' ? most : Math.min(game.step, most);
  const idle = off || !most;
  return (
    <label className="amount">
      <span>
        {march ? 'Отправить' : 'Рекрутов'}
        <b>{idle ? (march ? 'выбери армию' : !game.reserve ? 'резерв пуст' : camp ? 'здесь больше не набрать' : 'выбери свою землю') : march && now === most ? `всех, ${men(most)}` : `${men(now)} из ${men(most)}`}</b>
      </span>
      <input
        type="range"
        min={1}
        max={Math.max(most, 2)}
        step={1}
        value={idle ? 1 : now}
        disabled={idle || most < 2}
        aria-label={march ? 'Сколько войск отправить' : 'Сколько рекрутов поставить'}
        aria-valuetext={men(now)}
        style={{ '--fill': `${idle ? 0 : most < 2 ? 100 : ((now - 1) / (most - 1)) * 100}%` } as React.CSSProperties}
        onChange={(e) => dispatch({ type: 'amount', amount: +e.target.value >= most ? 'all' : +e.target.value })}
      />
    </label>
  );
}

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
  /** Показ линии снабжения на карте. */
  supply: SupplyDesk;
  onSupply: (desk: SupplyDesk) => void;
  /** На планшете под запиской много места: показываем слабые места границы. */
  roomy?: boolean;
  /** Закладки рядом с «Концом хода»: на телефоне. */
  tabs?: ReactNode;
}

/** Чужая земля, карточка которой открыта в свой ход: с ней можно вести дипломатию. */
const foreign = (game: GameState, viewer: FactionId | null) =>
  game.viewed && viewer === me(game) && !game.over && game.scenario !== 'egypt' && game.regions[game.viewed].owner !== viewer ? sideOf(game, game.viewed) : null;

export function Orders({ game, dispatch, viewer = me(game), waiting, tabs, roomy, diplo, onToggleDiplo, country, supply, onSupply }: Props) {
  const off = !!waiting || game.over;
  const talks = !off && viewer === me(game) && country !== viewer;
  const side = diplo ? (talks ? country : null) : off ? null : foreign(game, viewer);
  /** Набор и поход — дело обычной карты. */
  const setMode = (mode: GameState['mode']) => {
    if (diplo) onToggleDiplo();
    if (!diplo || game.mode !== mode) dispatch({ type: 'mode', mode });
  };
  const march = game.mode === 'march';
  const open = !!(game.viewed ?? game.selected);
  const camp = off || diplo ? null : camped(game);
  const fresh = camp ? recruits(game, camp) : 0;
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
        {!diplo && !game.over && <Supply game={game} viewer={viewer} desk={supply} onDesk={onSupply} dispatch={dispatch} active={!off} />}
        {!diplo && !off && viewer === me(game) && <Assault game={game} dispatch={dispatch} />}
        {open && fleets}
        {!diplo && !off && viewer === me(game) && <Stand game={game} dispatch={dispatch} />}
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
        <Amount game={game} off={off || (diplo && !march)} dispatch={dispatch} />
        {!march && !diplo && !off && (
          <button className="quiet recruit" disabled={!fresh} onClick={() => camp && dispatch({ type: 'recruit', region: camp })}>
            <Icon name="shako" /> {fresh ? `Рекрутировать ${men(fresh)}` : 'Рекрутировать'}
          </button>
        )}
        {march && !diplo && !off && (
          <div className="switches">
            <button role="switch" aria-checked={!!game.party} onClick={() => dispatch({ type: 'party' })}>
              <i aria-hidden /> Несколько провинций
            </button>
            {!game.classic && (
              <button role="switch" aria-checked={pressing(game)} onClick={() => dispatch({ type: 'press' })}>
                <i aria-hidden /> Биться до конца
              </button>
            )}
          </div>
        )}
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
