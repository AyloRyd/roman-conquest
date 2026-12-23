import { type Dispatch, useState } from 'react';
import { BALANCE, FACTIONS, REGIONS, STATE_OF, STATES } from '../game/data';
import { assault, marchSize } from '../game/engine';
import { men, menShort } from '../game/men';
import { allied, canPass, type Deed, forbidden, lawful, relation, sideName, sideOf, truceLeft, warCamps } from '../game/diplomacy';
import type { Action, FactionId, GameState, Offer, RegionId, Side } from '../game/types';
import { Modal } from './Modal';

const RELATION = { war: '⚔️ война', peace: '🕊️ мир', ally: '🤝 союзник' };
const LABEL: Record<Deed, string> = {
  declare: '⚔️ Объявить войну',
  peace: '🕊️ Предложить мир',
  ally: '🤝 Предложить союз',
  break: '💔 Разорвать союз',
  passage: '🚪 Попросить проход',
  close: '🚪 Закрыть проход',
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
          {relation(game, viewer, side) === 'peace' && canPass(game, viewer, side) && ' · 🚪 пропускает твои войска'}
          {relation(game, viewer, side) === 'peace' && canPass(game, side, viewer) && ' · 🚪 ты пропускаешь их войска'}
          {truce > 0 && ` · перемирие, осталось ходов: ${truce}`}
        </>
      )}
    </>
  );
}

/** Кнопки дипломатии под карточкой чужой земли: только то, что сейчас возможно. */
export function Deeds({ game, viewer, side, dispatch }: { game: GameState; viewer: FactionId; side: Side; dispatch: Dispatch<Action> }) {
  const [asking, setAsking] = useState<'declare' | 'break' | null>(null);
  const deeds = (['declare', 'peace', 'ally', 'passage', 'close', 'break'] as Deed[]).filter((deed) => !forbidden(game, deed, viewer, side));
  // отказ и отправленное предложение объясняем строкой: кнопки на это время нет
  const now = relation(game, viewer, side);
  const kinds: Deed[] = now === 'war' ? ['peace'] : now === 'ally' ? [] : canPass(game, viewer, side) ? ['ally'] : ['ally', 'passage'];
  const notes = kinds.map((kind) => forbidden(game, kind, viewer, side)).filter((text) => text !== null);
  const name = sideName(side);

  const camps = asking === 'declare' ? warCamps(game, viewer, side) : null;
  const join = (list: Side[]) => list.slice(1).map(sideName).join(', ');
  return (
    <>
      {notes.map((note) => (
        <p key={note} className="deed-note">
          {note}
        </p>
      ))}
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

/** Общая атака: все свои армии, которые достают до вражеской земли. Лишние можно отключить. */
export function Assault({ game, dispatch }: { game: GameState; dispatch: Dispatch<Action> }) {
  const plan = assault(game);
  if (!plan) return null;
  const total = plan.from.reduce((sum, id) => sum + marchSize(game, id), 0);
  return (
    <div className="assault">
      <div className="sources">
        {plan.near.map((id) => (
          <button key={id} aria-pressed={plan.from.includes(id)} className={plan.from.includes(id) ? 'on' : ''} onClick={() => dispatch({ type: 'aside', region: id })}>
            {REGIONS[id].name} {menShort(marchSize(game, id))}
          </button>
        ))}
      </div>
      <button className="strike" disabled={!plan.from.length} onClick={() => dispatch({ type: 'assault' })}>
        ⚔️ {plan.from.length > 1 ? 'Ударить вместе' : 'Атаковать'} · {men(total)}
      </button>
    </div>
  );
}

/** Предложения других игроков: ответить можно и не в свой ход. */
export function Offers({ offers, names, onAnswer }: { offers: Offer[]; names: Partial<Record<FactionId, string>>; onAnswer: (offer: number, accept: boolean) => void }) {
  return offers.map((o) => (
    <section key={o.id} className="offer" role="alert">
      <p>
        {o.kind === 'peace' ? '🕊️' : o.kind === 'ally' ? '🤝' : '🚪'} <b>{FACTIONS[o.from].name}</b>
        {names[o.from] && ` (${names[o.from]})`} {o.kind === 'passage' ? 'просит пропустить войска через твои земли' : o.kind === 'peace' ? `предлагает мир. Каждый оставит себе занятое, перемирие ходов: ${BALANCE.truceTurns}` : 'предлагает союз'}.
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
