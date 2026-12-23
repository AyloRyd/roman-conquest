import { type Dispatch, useState } from 'react';
import { BALANCE, FACTIONS, REGIONS } from '../game/data';
import { assault, marchSize } from '../game/engine';
import { men, menShort } from '../game/men';
import { allied, canPass, type Deed, forbidden, relation, sideName, sideOf, warCamps } from '../game/diplomacy';
import type { Action, FactionId, GameState, Offer, RegionId, Side } from '../game/types';
import { Icon, type IconName } from './Icon';
import { Modal } from './Modal';

const LABEL: Record<Deed, { icon: IconName; text: string }> = {
  declare: { icon: 'sword', text: 'Объявить войну' },
  peace: { icon: 'olive', text: 'Предложить мир' },
  ally: { icon: 'rings', text: 'Предложить союз' },
  break: { icon: 'broken', text: 'Разорвать союз' },
  passage: { icon: 'gate', text: 'Попросить проход' },
  close: { icon: 'gate', text: 'Закрыть проход' },
};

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
              <Icon name={LABEL[deed].icon} />
              {LABEL[deed].text}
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
          button={asking === 'declare' ? 'Объявить войну' : 'Разорвать союз'}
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
            {REGIONS[id].name} <b>{menShort(marchSize(game, id))}</b>
          </button>
        ))}
      </div>
      <button className="strike" disabled={!plan.from.length} onClick={() => dispatch({ type: 'assault' })}>
        <Icon name="sword" /> {plan.from.length > 1 ? 'Ударить вместе' : 'Атаковать'}: {men(total)}
      </button>
    </div>
  );
}

/** Предложения других игроков: ответить можно и не в свой ход. */
export function Offers({ offers, names, onAnswer }: { offers: Offer[]; names: Partial<Record<FactionId, string>>; onAnswer: (offer: number, accept: boolean) => void }) {
  return offers.map((o) => (
    <section key={o.id} className="offer" role="alert">
      <p>
        <Icon name={LABEL[o.kind].icon} /> <b>{FACTIONS[o.from].name}</b>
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
