import { CAPITAL_CITY, FACTIONS, POPULATION } from '../game/data';
import { canPass, landsOf, livingSides, ownerOf, relation, sideName, truceLeft, troopsOf } from '../game/diplomacy';
import { capitalLost, recruitsOf } from '../game/engine';
import { men, people } from '../game/men';
import type { FactionId, GameState, Side } from '../game/types';
import { Flag } from './Flag';
import { Tag } from './Orders';

/** Названия через запятую: державы впереди, длинный хвост — числом. */
const names = (sides: Side[]) => {
  const sorted = [...sides].sort((a, b) => Number(b in FACTIONS) - Number(a in FACTIONS)).map(sideName);
  return sorted.length > 6 ? `${sorted.slice(0, 5).join(', ')} и ещё ${sorted.length - 5}` : sorted.join(', ');
};

/** Карточка всей страны: режим «Дипломатия». */
export function CountryCard({ game, viewer, side }: { game: GameState; viewer: FactionId | null; side: Side }) {
  const lands = landsOf(game, side);
  const owner = ownerOf(side);
  const power = owner !== 'NEU';
  const mine = side === viewer;
  const rel = viewer && !mine ? relation(game, viewer, side) : null;
  const truce = viewer && !mine ? truceLeft(game, viewer, side) : 0;
  const others = livingSides(game).filter((other) => other !== side);
  const friends = others.filter((other) => relation(game, side, other) === 'ally');
  const foes = others.filter((other) => relation(game, side, other) === 'war');
  return (
    <article className="paper land-card" style={{ '--flag': FACTIONS[owner].color } as React.CSSProperties}>
      <header className="country">
        <Flag side={side} />
        <h2>{sideName(side)}</h2>
        {mine && <p>это ты</p>}
      </header>
      <dl className={power ? 'four' : undefined}>
        <div>
          <dt>Войска</dt>
          <dd>{men(troopsOf(game, side))}</dd>
        </div>
        {power && (
          <div>
            <dt>Рекруты</dt>
            <dd>+{men(recruitsOf(game, owner))}</dd>
          </div>
        )}
        <div>
          <dt>Земли</dt>
          <dd>{lands.length}</dd>
        </div>
        <div>
          <dt>Население</dt>
          <dd>{people(lands.reduce((sum, id) => sum + POPULATION[id], 0))}</dd>
        </div>
      </dl>
      <div className="tags">
        {rel === 'war' && <Tag icon="sword" kind="war">война с тобой</Tag>}
        {rel === 'ally' && <Tag icon="rings" kind="ally">твой союзник</Tag>}
        {rel === 'peace' && <Tag icon="olive">{truce > 0 ? `перемирие, осталось ходов: ${truce}` : 'мир с тобой'}</Tag>}
        {rel === 'peace' && canPass(game, viewer!, side) && <Tag icon="gate" kind="ally">пропускает твои войска</Tag>}
        {rel === 'peace' && canPass(game, side, viewer!) && <Tag icon="gate">ты пропускаешь их войска</Tag>}
        {power && CAPITAL_CITY[owner] && (
          <Tag icon="castle" kind={capitalLost(game, owner) ? 'war' : ''}>
            столица {CAPITAL_CITY[owner]}
            {capitalLost(game, owner) && ' потеряна'}
          </Tag>
        )}
        {friends.length > 0 && <Tag icon="rings">союзники: {names(friends)}</Tag>}
        {foes.length > 0 && <Tag icon="sword">воюет: {names(foes)}</Tag>}
      </div>
    </article>
  );
}
