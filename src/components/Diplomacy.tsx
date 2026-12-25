import { type Dispatch, useMemo, useState } from 'react';
import { Flag } from './Flag';
import { BALANCE, FACTIONS, REGIONS } from '../game/data';
import { assault, crossing, landingReady, marchSize, me } from '../game/engine';
import { men, menShort } from '../game/men';
import { defence, canPass, concessions, type Deed, forbidden, landsOf, lendBar, livingSides, occupied, relation, sideName, sideOf, termsAnswer, validDemand, validGive, warCamps } from '../game/diplomacy';
import type { Action, FactionId, GameState, Offer, RegionId, Side } from '../game/types';
import { Icon, type IconName } from './Icon';
import { Modal } from './Modal';
import { PeaceMap } from './PeaceMap';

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
  const [asking, setAsking] = useState<'declare' | 'break' | 'peace' | null>(null);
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
            <button key={deed} className={deed} onClick={() => (deed === 'declare' || deed === 'break' || deed === 'peace' ? setAsking(deed) : dispatch({ type: deed, side }))}>
              <Icon name={LABEL[deed].icon} />
              {LABEL[deed].text}
            </button>
          ))}
        </div>
      )}
      {asking === 'peace' && <Terms game={game} viewer={viewer} side={side} dispatch={dispatch} onClose={() => setAsking(null)} />}
      {asking && asking !== 'peace' && (
        <Modal
          face={side}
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

/** Условия мира на карте страны: занятые земли отмечены сразу, отметку можно снять или поставить на другие. */
function Terms({ game, viewer, side, dispatch, onClose }: { game: GameState; viewer: FactionId; side: Side; dispatch: Dispatch<Action>; onClose: () => void }) {
  const { held, lands } = useMemo(() => {
    const held = occupied(game, viewer, side);
    return { held, lands: [...landsOf(game, side), ...held] };
  }, [game, viewer, side]);
  const [chosen, setChosen] = useState(held);
  const demand = chosen.filter((id) => !held.includes(id) && lands.includes(id));
  const give = held.filter((id) => !chosen.includes(id));
  const human = game.players.includes(side as FactionId);
  const possible = validDemand(game, side, demand) && validGive(game, viewer, side, give);
  const answer = human || !possible ? null : termsAnswer(game, side, viewer, demand, give);
  const extra = human ? 0 : concessions(game, side, viewer, give.length);
  const list = (ids: RegionId[]) => ids.map((id) => REGIONS[id].name).join(', ');
  return (
    <Modal
      face={side}
      roomy
      title={`Мир: ${sideName(side)}`}
      button="Предложить мир"
      disabled={!possible}
      onOk={() => {
        dispatch({ type: 'peace', side, demand, give });
        onClose();
      }}
      extra={{ label: 'Отмена', onClick: onClose }}
    >
      <p>Нажимай на земли, которые хочешь забрать. Занятые тобой уже отмечены: сними отметку, и земля вернётся. Перемирие ходов: {BALANCE.truceTurns}.</p>
      <PeaceMap viewer={viewer} side={side} lands={lands} chosen={chosen} onToggle={(id) => setChosen((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))} />
      <div className="terms">
        {!chosen.length && <p>Ты ничего не забираешь.</p>}
        {held.length > give.length && (
          <p>
            <b>Останутся у тебя:</b> {list(held.filter((id) => !give.includes(id)))}
          </p>
        )}
        {demand.length > 0 && (
          <p>
            <b>Потребуешь ещё:</b> {list(demand)}
          </p>
        )}
        {give.length > 0 && (
          <p>
            <b>Вернёшь:</b> {list(give)}
          </p>
        )}
        <p className="soft">{human ? 'Другой игрок сам решит, соглашаться ли.' : extra ? `Кроме занятых, сейчас уступят земель: до ${extra}. Твои по закону вернут сверх этого.` : 'Кроме занятых, сейчас они ничего уступать не готовы.'}</p>
      </div>
      {!possible && (
        <p className="verdict no" role="status">
          <Icon name="close" /> Последнюю землю {validDemand(game, side, demand) ? 'отдать' : 'забрать'} нельзя
        </p>
      )}
      {answer && (
        <p className={`verdict ${answer.yes ? 'yes' : 'no'}`} role="status">
          <Icon name={answer.yes ? 'check' : 'close'} /> {answer.yes ? 'Согласятся' : 'Откажут'}
          {answer.why && `: ${answer.why}`}
        </p>
      )}
    </Modal>
  );
}

/** Отдать свою землю союзнику на время или вернуть её. */
export function Loan({ game, viewer, dispatch }: { game: GameState; viewer: FactionId; dispatch: Dispatch<Action> }) {
  const [open, setOpen] = useState<RegionId | null>(null);
  const id = game.selected ?? game.viewed;
  if (!id || game.scenario === 'egypt' || game.over) return null;
  if (game.lent?.[id]?.from === viewer && game.regions[id].owner === game.lent[id]!.to)
    return (
      <div className="deeds">
        <button className="peace" onClick={() => dispatch({ type: 'reclaim', region: id })}>
          <Icon name="repeat" /> Вернуть землю себе
        </button>
      </div>
    );
  const friends = livingSides(game).filter((side) => !lendBar(game, viewer, id, side)) as FactionId[];
  if (!friends.length) return null;
  return (
    <div className="deeds">
      {open === id ? (
        friends.map((f) => (
          <button key={f} className="ally" onClick={() => dispatch({ type: 'lend', region: id, to: f })}>
            <Flag side={f} /> {FACTIONS[f].name}
          </button>
        ))
      ) : (
        <button className="passage" onClick={() => setOpen(id)}>
          <Icon name="rings" /> Отдать союзнику на время
        </button>
      )}
    </div>
  );
}

/** Общая атака: все свои армии, которые достают до вражеской земли. Лишние можно отключить. */
export function Assault({ game, dispatch }: { game: GameState; dispatch: Dispatch<Action> }) {
  const plan = assault(game);
  if (!plan) return null;
  const bySea = (id: RegionId) => !!crossing(game, id, plan.to);
  const sum = (ids: RegionId[]) => ids.reduce((all, id) => all + marchSize(game, id), 0);
  const later = sum(plan.from.filter(bySea));
  const landed = plan.fleet.reduce((all, l) => all + l.troops, 0);
  const now = sum(plan.from.filter((id) => !bySea(id))) + landed;
  return (
    <div className="assault">
      <div className="sources">
        {plan.near.map((id) => (
          <button key={id} aria-pressed={plan.from.includes(id)} className={plan.from.includes(id) ? 'on' : ''} onClick={() => dispatch({ type: 'aside', region: id })}>
            {bySea(id) && <Icon name="ship" />} {REGIONS[id].name} <b>{menShort(marchSize(game, id))}</b>
          </button>
        ))}
        {landed > 0 && (
          <span className="on">
            <Icon name="ship" /> десант у берега <b>{menShort(landed)}</b>
          </span>
        )}
      </div>
      {later > 0 && (
        <p className="by-sea">
          Морем: {menShort(later)}. {now ? 'Они только выйдут в море и высадятся' : 'Десант выйдет в море и высадится'} на следующем ходу, противник его увидит.
        </p>
      )}
      <button className="strike" disabled={!now && !later} onClick={() => dispatch({ type: 'assault' })}>
        <Icon name={now ? 'sword' : 'ship'} /> {!now ? 'Отправить десант' : plan.from.length + plan.fleet.length > 1 ? 'Ударить' : 'Атаковать'}: {men(now || later)}
      </button>
    </div>
  );
}

/** Десанты в море: свои можно высадить или вернуть, о чужих к твоим берегам — предупреждение. */
export function Landings({ game, viewer, dispatch }: { game: GameState; viewer: FactionId; dispatch: Dispatch<Action> }) {
  const mine = me(game) === viewer && !game.over;
  // открыта земля — только десанты, которые её касаются: карточку они не вытесняют
  const open = game.viewed ?? game.selected;
  return (game.landings ?? [])
    .filter((l) => (l.owner === viewer || game.regions[l.to].owner === viewer) && (!open || l.to === open || l.from === open))
    .map((l) => {
      const own = l.owner === viewer;
      const ready = own && mine && landingReady(game, l);
      return (
        <section key={l.id} className={own ? 'landing' : 'landing foe'}>
          <p>
            <Icon name="ship" />
            <span>
              <b>{own ? 'Десант' : `Чужой десант, ${FACTIONS[l.owner].name}`}</b> ({menShort(l.troops)}): {REGIONS[l.from].name} → {REGIONS[l.to].name}.{' '}
              {!own ? 'Высадится на своём следующем ходу.' : ready ? `Там в обороне ${menShort(defence(game, l.to, viewer))}. Не решишь — высадится в конце хода.` : 'Высадится на следующем ходу.'}
            </span>
          </p>
          {own && mine && (
            <div className="deeds">
              {ready && (
                <button className="declare" onClick={() => dispatch({ type: 'land', landing: l.id })}>
                  Высадить
                </button>
              )}
              <button onClick={() => dispatch({ type: 'recall', landing: l.id })}>Вернуть домой</button>
            </div>
          )}
        </section>
      );
    });
}

/** Предложения других игроков: ответить можно и не в свой ход. */
export function Offers({ offers, names, onAnswer }: { offers: Offer[]; names: Partial<Record<FactionId, string>>; onAnswer: (offer: number, accept: boolean) => void }) {
  return offers.map((o) => (
    <section key={o.id} className="offer" role="alert">
      <p>
        <Icon name={LABEL[o.kind].icon} /> <b>{FACTIONS[o.from].name}</b>
        {names[o.from] && ` (${names[o.from]})`} {o.kind === 'passage' ? 'просит пропустить войска через твои земли' : o.kind === 'peace' ? `предлагает мир. ${o.give?.length ? 'Перемирие' : 'Каждый оставит себе занятое, перемирие'} ходов: ${BALANCE.truceTurns}` : 'предлагает союз'}.
        {o.demand?.length ? <b className="demand"> Требует отдать: {o.demand.map((id) => REGIONS[id].name).join(', ')}.</b> : null}
        {o.give?.length ? <b> Вернёт тебе: {o.give.map((id) => REGIONS[id].name).join(', ')}.</b> : null}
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

/** Цвета режима «Дипломатия»: кто кому кто. Смотрим глазами любой страны, не только своей. */
export const STANCE = { me: '#3d68d8', ally: '#43a06a', war: '#d0464d', peace: '#b3aea3', pass: '#7f7a70' };
export const stance = (game: GameState, viewer: Side, id: RegionId): keyof typeof STANCE => {
  const side = sideOf(game, id);
  const now = relation(game, viewer, side);
  // мир с правом прохода темнее обычного: сюда можно вести войска
  return side === viewer ? 'me' : now === 'peace' && canPass(game, viewer, side) ? 'pass' : now;
};
