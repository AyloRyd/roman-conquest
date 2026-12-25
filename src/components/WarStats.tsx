import { FACTIONS, REGIONS } from '../game/data';
import { sideName } from '../game/diplomacy';
import { men, menShort } from '../game/men';
import type { FactionId, GameState } from '../game/types';
import { type Contact, type Fighter, type War } from '../game/war';
import { Flag } from './Flag';
import { Modal } from './Modal';

const sum = (list: Fighter[], key: 'recruited' | 'troops') => list.reduce((all, x) => all + x[key], 0);

/** Во сколько раз одних больше, чем других: «у вас в 1,8 раза больше». */
function ratio(ours: number, theirs: number) {
  if (ours === theirs) return 'поровну';
  if (!theirs) return 'врага там нет';
  if (!ours) return 'ваших там нет';
  const times = Math.max(ours, theirs) / Math.min(ours, theirs);
  const who = ours > theirs ? 'у вас' : 'у врага';
  return times < 1.05 ? 'почти поровну' : `${who} в ${times.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} раза больше`;
}

/** Полоса соотношения: я, союзники, враг. */
function Balance({ mine, allies, theirs }: Omit<Contact, 'id'>) {
  const all = Math.max(1, mine + allies + theirs);
  return (
    <span className="balance" aria-hidden="true">
      <i className="me" style={{ width: `${(mine / all) * 100}%` }} />
      <i className="ally" style={{ width: `${(allies / all) * 100}%` }} />
      <i className="foe" style={{ width: `${(theirs / all) * 100}%` }} />
    </span>
  );
}

function Camp({ title, list, viewer }: { title: string; list: Fighter[]; viewer: FactionId }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">Набрано</th>
          <th scope="col">Сейчас</th>
        </tr>
      </thead>
      <tbody>
        {list.map(({ side, since, recruited, troops }) => (
          <tr key={side}>
            <th scope="row">
              <Flag side={side} />
              <span>
                {side === viewer ? `${sideName(side)} (ты)` : sideName(side)}
                <small>воюет с хода {since}</small>
              </span>
            </th>
            <td>{menShort(recruited)}</td>
            <td>{menShort(troops)}</td>
          </tr>
        ))}
      </tbody>
      {list.length > 1 && (
        <tfoot>
          <tr>
            <th scope="row">Вся коалиция</th>
            <td>{menShort(sum(list, 'recruited'))}</td>
            <td>{menShort(sum(list, 'troops'))}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/** Статистика войны: сколько набрали обе коалиции и соотношение сил там, где они стоят друг против друга. */
export function WarStats({ game, viewer, war, onClose }: { game: GameState; viewer: FactionId; war: War; onClose: () => void }) {
  const { ours, theirs, fronts } = war;
  const [me, ...friends] = ours;
  return (
    <Modal face={viewer} roomy title="Статистика войны" button="Закрыть" onOk={onClose} onEscape={onClose}>
      <div className="war-stats">
        <dl>
          <div>
            <dt>Набрал ты</dt>
            <dd>{men(me.recruited)}</dd>
          </div>
          <div>
            <dt>Твоя коалиция</dt>
            <dd>{men(sum(ours, 'recruited'))}</dd>
          </div>
          <div>
            <dt>Враги</dt>
            <dd>{men(sum(theirs, 'recruited'))}</dd>
          </div>
        </dl>
        <p className="soft">
          Рекруты, поставленные в земли с начала войны{(game.counted ?? 1) > 1 ? ` (партия начата раньше, счёт идёт с хода ${game.counted})` : ''}. Сейчас ход {game.turn}.
        </p>

        <h3>Силы на фронтах</h3>
        <p className="war-key">
          <i className="me" /> ты {friends.length > 0 && <><i className="ally" /> союзники </>}
          <i className="foe" /> враг
        </p>
        {fronts.length === 0 && <p>Пока вы нигде не стоите друг против друга.</p>}
        {fronts.map((front) => (
          <details key={front.name}>
            <summary>
              <b>{front.name}</b>
              <span>{ratio(front.mine + front.allies, front.theirs)}</span>
              <Balance {...front} />
              <span className="sums">
                {menShort(front.mine)}
                {front.allies > 0 && ` + ${menShort(front.allies)}`} <em>против</em> {menShort(front.theirs)}
              </span>
            </summary>
            <ul>
              {front.contacts.map((c) => (
                <li key={c.id}>
                  <span>
                    <i style={{ background: FACTIONS[game.regions[c.id].owner].color }} /> {REGIONS[c.id].name}
                  </span>
                  <span>
                    {menShort(c.mine + c.allies)} <em>против</em> {menShort(c.theirs)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <p className="soft">Считаются войска в соседних с врагом землях, по суше и по морским путям. Одна армия может стоять сразу на двух фронтах.</p>

        <h3>Кто сколько набрал</h3>
        <Camp title={friends.length ? 'Твоя коалиция' : 'Твоя сторона'} list={ours} viewer={viewer} />
        <Camp title="Враги" list={theirs} viewer={viewer} />
      </div>
    </Modal>
  );
}
