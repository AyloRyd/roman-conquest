import { BALANCE, CAPITAL_CITY, FACTIONS, REGIONS, SCENARIOS, UNION_IDS, UNIONS } from '../game/data';
import { allied, atWar, defence, livingSides, relation, sideName, sideOf, truceLeft, troopsOf } from '../game/diplomacy';
import { capitalLost, coalitionTarget, fleetLost, goalsTaken, lands, monthAt, neighbors, ownedBy, scenario, turnsLeft } from '../game/engine';
import { men, menShort } from '../game/men';
import { chapterOf } from '../game/chapters';
import type { Step } from '../game/course';
import { aimMet, historyOf, onCourse, tasksOf, warsAhead } from '../game/history';
import type { FactionId, GameState, RegionId } from '../game/types';
import { Flag } from './Flag';
import { Icon, type IconName } from './Icon';

const REL: Record<'war' | 'peace' | 'ally', { icon: IconName; text: string }> = {
  war: { icon: 'sword', text: 'война' },
  peace: { icon: 'olive', text: 'мир' },
  ally: { icon: 'rings', text: 'союзник' },
};

/** Кто есть кто: цвет на карте, силы и отношения. Заодно легенда карты. */
export function Powers({ game, viewer, names = {} }: { game: GameState; viewer: FactionId | null; names?: Partial<Record<FactionId, string>> }) {
  const europe = game.scenario !== 'egypt';
  const powers = [...new Set(lands(game).map((id) => game.regions[id].owner))]
    .filter((f) => f !== 'NEU')
    .map((f) => ({ f, troops: troopsOf(game, f), count: ownedBy(game, f).length }))
    .sort((a, b) => Number(b.f === viewer) - Number(a.f === viewer) || b.troops - a.troops);
  const most = Math.max(1, ...powers.map((p) => p.troops));
  const minors = europe ? livingSides(game).filter((side) => !(side in FACTIONS)) : [];
  const groups = (['ally', 'war', 'peace'] as const)
    .map((kind) => ({ kind, list: viewer ? minors.filter((side) => relation(game, viewer, side) === kind) : [] }))
    .filter((group) => group.list.length);
  return (
    <div className="powers">
      <ul>
        {powers.map(({ f, troops, count }) => {
          const rel = viewer && europe && f !== viewer ? relation(game, viewer, f) : null;
          const truce = viewer && f !== viewer ? truceLeft(game, viewer, f) : 0;
          return (
            <li key={f} className={f === viewer ? 'mine' : ''}>
              <Flag side={f} />
              <b>
                {FACTIONS[f].name}
                {names[f] && <small> {names[f]}</small>}
              </b>
              {rel ? (
                <span className={`rel ${rel}`}>
                  <Icon name={REL[rel].icon} />
                  {truce > 0 ? `перемирие, ${truce}` : REL[rel].text}
                </span>
              ) : (
                f === viewer && <span className="rel me">это ты</span>
              )}
              <span className="force" aria-hidden="true">
                <i style={{ width: `${(troops / most) * 100}%`, background: FACTIONS[f].color }} />
              </span>
              <span className="nums">
                <span title="Войска">
                  <Icon name="shako" />
                  {menShort(troops)}
                </span>
                <span title="Земли">
                  <Icon name="map" />
                  {count}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {minors.length > 0 && (
        <div className="minors">
          <h5>
            <i className="swatch" style={{ background: FACTIONS.NEU.color }} />
            Малые государства
          </h5>
          {groups.length ? (
            groups.map(({ kind, list }) => (
              <p key={kind}>
                <span className={`rel ${kind}`}>
                  <Icon name={REL[kind].icon} />
                  {kind === 'ally' ? 'союзники' : REL[kind].text}
                </span>{' '}
                {list.map(sideName).join(', ')}
              </p>
            ))
          ) : (
            <p>{minors.map(sideName).join(', ')}</p>
          )}
        </div>
      )}
      <p className="hatch-note">
        <i className="swatch hatch" /> Штриховка на карте: земля занята чужими войсками
      </p>
    </div>
  );
}

/** Свои земли, рядом с которыми стоит враг сильнее гарнизона. */
function threats(game: GameState, f: FactionId) {
  return ownedBy(game, f)
    .map((id) => {
      const foe = neighbors(game, id)
        .filter((n) => atWar(game, f, sideOf(game, n)))
        .sort((a, b) => game.regions[b].troops - game.regions[a].troops)[0] as RegionId | undefined;
      return foe && { id, foe, own: defence(game, id, sideOf(game, foe)), theirs: game.regions[foe].troops };
    })
    .filter((t) => !!t && t.theirs > t.own)
    .map((t) => t!)
    .sort((a, b) => b.theirs - b.own - (a.theirs - a.own));
}

/** Слабые места границы: где враг сильнее гарнизона. */
export function Border({ game, f }: { game: GameState; f: FactionId }) {
  const weak = threats(game, f);
  return (
    <>
      <h5>
        <Icon name="warn" /> Слабые места границы {weak.length > 0 && <b>{weak.length}</b>}
      </h5>
      {weak.length === 0 ? (
        <p>Враг нигде не сильнее твоих гарнизонов.</p>
      ) : (
        <ul className="threats">
          {weak.slice(0, 5).map((t) => (
            <li key={t.id}>
              <span>
                <b>{REGIONS[t.id].name}</b> {menShort(t.own)}
              </span>
              <Icon name="sword" />
              <span>
                <b>{menShort(t.theirs)}</b> {REGIONS[t.foe].name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const Bar = ({ share, allied: more = 0 }: { share: number; allied?: number }) => (
  <span className="bar" aria-hidden="true">
    <i style={{ width: `${share * 100}%` }} />
    <i className="ally" style={{ width: `${more * 100}%` }} />
  </span>
);

/** Семилетняя и Наполеоновские войны: цель державы, идёт ли история своим чередом и что по ней делать дальше. */
function Course({ game, f }: { game: GameState; f: FactionId }) {
  const { aims, last } = historyOf(game);
  // в Наполеоновских войнах цель — к мирному договору; свернула история — остаётся вся Европа
  const aim = game.scenario === 'europe' && game.astray ? undefined : aims[f];
  const wars = game.astray ? [] : warsAhead(game, f, 3);
  const tasks = game.astray ? [] : tasksOf(game, f, 6, true).slice(0, 5);
  const when = (step: Pick<Step, 'turn'>) => (step.turn <= game.turn ? 'сейчас' : monthAt(game, step.turn));
  return (
    <>
      {aim && (
        <section>
          <h5>
            <Icon name="target" /> Цель к миру {aimMet(game, f) && <b>пока выполнена</b>}
          </h5>
          <p>{aim.text}.</p>
          <p>
            <Icon name="hourglass" /> Осталось ходов: {turnsLeft(game)} из {last}
          </p>
        </section>
      )}
      <section>
        <h5>
          <Icon name="book" /> {game.astray ? 'История пошла другим путём' : 'История идёт как в учебнике'}
        </h5>
        {game.astray ? (
          <p>{game.astray}. Теперь компьютер воюет по обстановке.</p>
        ) : wars.length + tasks.length ? (
          <ul className="goals">
            {wars.map(([, foe, from]) => (
              <li key={foe}>
                <Icon name="sword" /> Объявить войну: {sideName(foe)}
                <span>{when({ turn: from })}</span>
              </li>
            ))}
            {tasks.map(({ id, step }) => (
              <li key={id + step.turn}>
                <Icon name="flag" /> Взять: {REGIONS[id].name}
                <span>{when(step)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>В ближайшие полгода твоя держава новых земель не брала. Свернёшь с этого пути, и компьютер свернёт следом.</p>
        )}
      </section>
    </>
  );
}

/** Штаб: сколько осталось до победы, какие объединения близко и где граница слабее врага. */
export function Staff({ game, viewer }: { game: GameState; viewer: FactionId | null }) {
  const f = viewer ?? 'R';
  const total = lands(game).length;
  const own = ownedBy(game, f).length;
  const friends = lands(game).filter((id) => game.regions[id].owner !== f && allied(game, f, sideOf(game, id))).length;
  const { goals } = scenario(game);
  const wait = BALANCE.coalitionEvery - (game.turn % BALANCE.coalitionEvery || BALANCE.coalitionEvery);
  return (
    <div className="staff">
      {game.scenario !== 'egypt' && <Course game={game} f={f} />}
      {game.scenario === 'seven' || chapterOf(game.scenario) || (game.scenario === 'europe' && onCourse(game)) ? null : game.scenario === 'egypt' ? (
        <section>
          <h5>
            <Icon name="target" /> Цели похода <b>{goalsTaken(game)} из {goals.length}</b>
          </h5>
          <ul className="goals">
            {goals.map((id) => (
              <li key={id} className={game.regions[id].owner === 'R' ? 'done' : ''}>
                <Icon name={game.regions[id].owner === 'R' ? 'check' : 'flag'} />
                {REGIONS[id].name}
                <span>{game.regions[id].owner === 'R' ? 'взято' : `там ${men(game.regions[id].troops)}`}</span>
              </li>
            ))}
          </ul>
          <p>
            <Icon name="hourglass" /> Осталось ходов: {turnsLeft(game)} из {SCENARIOS.egypt.turns}
          </p>
          <p>
            <Icon name="ship" /> {fleetLost(game) ? 'Флота больше нет, подкреплений из Франции не будет' : `Флот цел: из Франции идёт +${men(BALANCE.egyptConvoy)} в ход`}
          </p>
        </section>
      ) : (
        <section>
          <h5>
            <Icon name="crown" /> Вся Европа <b>{own + friends} из {total}</b>
          </h5>
          <Bar share={own / total} allied={friends / total} />
          <p className="key">
            <i className="own" /> твои земли: {own} <i className="ally" /> союзников: {friends}
          </p>
        </section>
      )}

      {game.scenario === 'europe' && f === 'R' && (
        <section>
          <h5>
            <Icon name="eagle" /> Объединения земель
          </h5>
          {UNION_IDS.map((id) => {
            const { name, parts, extra, bonus, withAllies } = UNIONS[id];
            const left = parts.filter((p) => game.regions[p].owner !== 'R' && !(withAllies && allied(game, 'R', sideOf(game, p))));
            return (
              <div key={id} className="union">
                <span>
                  {name} <b>{left.length ? `${parts.length - left.length} из ${parts.length}` : 'провозглашён'}</b>
                </span>
                <Bar share={(parts.length - left.length) / parts.length} />
                <small>
                  {left.length ? `Не хватает: ${left.slice(0, 4).map((p) => REGIONS[p].name).join(', ')}${left.length > 4 ? ` и ещё ${left.length - 4}` : ''}. ` : ''}
                  {left.length ? `Даст` : 'Даёт'} +{men(bonus * scenario(game).pace)} рекрутов в ход
                  {extra && `. Не обязательны, но войдут, если их занять: ${extra.map((p) => REGIONS[p].name).join(', ')}`}
                </small>
              </div>
            );
          })}
        </section>
      )}

      {capitalLost(game, f) && (
        <section>
          <h5>
            <Icon name="castle" /> Столица потеряна
          </h5>
          <p>Рекрутов приходит вдвое меньше. Верни город {CAPITAL_CITY[f]}, и набор восстановится.</p>
        </section>
      )}

      <section>
        <Border game={game} f={f} />
      </section>

      {game.scenario === 'europe' && coalitionTarget(game) === f && (
        <section>
          <h5>
            <Icon name="bell" /> Коалиция против тебя
          </h5>
          <p>{wait === 0 ? 'Может собраться в конце этого хода.' : `Соберётся через ходов: ${wait}.`} Союз и перемирие удержат державу от вступления.</p>
        </section>
      )}
    </div>
  );
}
