import { type Dispatch, useState } from 'react';
import { BALANCE, FACTIONS, STATE_OF, STATES } from '../game/data';
import { allied, type Deed, forbidden, lawful, relation, sideName, sideOf, truceLeft, warCamps } from '../game/diplomacy';
import type { Action, FactionId, GameState, Offer, RegionId, Side } from '../game/types';
import { Modal } from './Modal';

const RELATION = { war: '⚔️ война', peace: '🕊️ мир', ally: '🤝 союзник' };
const LABEL: Record<Deed, string> = {
  declare: '⚔️ Объявить войну',
  peace: '🕊️ Предложить мир',
  ally: '🤝 Предложить союз',
  break: '💔 Разорвать союз',
};

/** Чья земля по закону и что между её хозяином и игроком. */
export function Relations({ game, viewer, id }: { game: GameState; viewer: FactionId | null; id: RegionId }) {
  const side = sideOf(game, id);
  const heir = lawful(id);
  const truce = viewer ? truceLeft(game, viewer, side) : 0;
  return (
    <>
      {heir !== side && (
        <>
          <br />🏴 По закону: {heir === viewer ? 'твоя' : STATES[STATE_OF[id]].home === 'NEU' ? STATES[heir].name : FACTIONS[heir as FactionId].name}
        </>
      )}
      {viewer && side !== viewer && game.scenario !== 'egypt' && (
        <>
          <br />
          <b className={`rel ${relation(game, viewer, side)}`}>{RELATION[relation(game, viewer, side)]}</b>
          {truce > 0 && ` · перемирие, осталось ходов: ${truce}`}
        </>
      )}
    </>
  );
}

/** Кнопки дипломатии под карточкой чужой земли: только то, что сейчас возможно. */
export function Deeds({ game, viewer, side, dispatch }: { game: GameState; viewer: FactionId; side: Side; dispatch: Dispatch<Action> }) {
  const [asking, setAsking] = useState<'declare' | 'break' | null>(null);
  const deeds = (['declare', 'peace', 'ally', 'break'] as Deed[]).filter((deed) => !forbidden(game, deed, viewer, side));
  // отказ и отправленное предложение объясняем строкой: кнопки на это время нет
  const pending = forbidden(game, relation(game, viewer, side) === 'war' ? 'peace' : 'ally', viewer, side);
  const note = relation(game, viewer, side) !== 'ally' && pending;
  const name = sideName(side);

  const camps = asking === 'declare' ? warCamps(game, viewer, side) : null;
  const join = (list: Side[]) => list.slice(1).map(sideName).join(', ');
  return (
    <>
      {note && <p className="deed-note">{note}</p>}
      {deeds.length > 0 && (
        <div className="deeds">
          {deeds.map((deed) => (
            <button key={deed} className={deed} onClick={() => (deed === 'declare' || deed === 'break' ? setAsking(deed) : dispatch({ type: deed, side }))}>
              {LABEL[deed]}
            </button>
          ))}
        </div>
      )}
      {asking && (
        <Modal
          title={asking === 'declare' ? `Объявить войну: ${name}?` : `Разорвать союз: ${name}?`}
          text={
            camps
              ? `Война начнётся сразу, атаковать можно в этот же ход.${camps.defenders.length > 1 ? `\n\nНа их стороне: ${join(camps.defenders)}.` : ''}${camps.attackers.length > 1 ? `\n\nНа твоей стороне: ${join(camps.attackers)}.` : ''}`
              : 'После разрыва между вами будет мир. Войну можно объявить отдельно.'
          }
          button={asking === 'declare' ? '⚔️ К оружию!' : '💔 Разорвать'}
          onOk={() => {
            dispatch({ type: asking, side });
            setAsking(null);
          }}
          extra={{ label: 'Отмена', onClick: () => setAsking(null) }}
        />
      )}
    </>
  );
}

/** Предложения других игроков: ответить можно и не в свой ход. */
export function Offers({ offers, names, onAnswer }: { offers: Offer[]; names: Partial<Record<FactionId, string>>; onAnswer: (offer: number, accept: boolean) => void }) {
  return offers.map((o) => (
    <section key={o.id} className="offer" role="alert">
      <p>
        {o.kind === 'peace' ? '🕊️' : '🤝'} <b>{FACTIONS[o.from].name}</b>
        {names[o.from] && ` (${names[o.from]})`} предлагает {o.kind === 'peace' ? `мир. Каждый оставит себе занятое, перемирие ходов: ${BALANCE.truceTurns}` : 'союз'}.
      </p>
      <div className="deeds">
        <button className="peace" onClick={() => onAnswer(o.id, true)}>
          Принять
        </button>
        <button className="break" onClick={() => onAnswer(o.id, false)}>
          Отказать
        </button>
      </div>
    </section>
  ));
}

/** Цвета режима «Дипломатия»: кто мне кто. */
export const STANCE = { me: '#3d68d8', ally: '#43a06a', war: '#d0464d', peace: '#b3aea3' };
export const stance = (game: GameState, viewer: FactionId, id: RegionId): keyof typeof STANCE => {
  const side = sideOf(game, id);
  return side === viewer ? 'me' : allied(game, viewer, side) ? 'ally' : (relation(game, viewer, side) as 'war' | 'peace');
};
