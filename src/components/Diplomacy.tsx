import { type Dispatch, useMemo, useState } from 'react';
import { Flag } from './Flag';
import { BALANCE, CAPITALS, FACTIONS, REGIONS } from '../game/data';
import { assault, crossing, landingReady, marchSize, me, neighbors } from '../game/engine';
import { men, menShort } from '../game/men';
import { bloc, claims, defence, canPass, concessions, type Deed, forbidden, grounds, heir, landsOf, lawful, lendBar, livingSides, occupied, ownerOf, relation, sideName, sideOf, taker, termsAnswer, validDemand, validGive, warCamps } from '../game/diplomacy';
import type { Action, FactionId, GameState, Offer, RegionId, Side } from '../game/types';
import { Icon, type IconName } from './Icon';
import { Modal } from './Modal';
import { PeaceMap, type Plot } from './PeaceMap';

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
      {asking === 'peace' && <PeaceTalks game={game} viewer={viewer} side={side} onSend={(terms, all) => dispatch({ type: 'peace', side, ...terms, ...(all ? { all } : {}) })} onClose={() => setAsking(null)} />}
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
          onEscape={() => setAsking(null)}
        />
      )}
    </>
  );
}

interface TermsProps {
  game: GameState;
  viewer: FactionId;
  side: Side;
  /** Чужое предложение: на карте его условия, их можно поправить. */
  offer?: Offer;
  onSend: (terms: { demand: RegionId[]; give: RegionId[] }, all: boolean) => void;
  onAccept?: () => void;
  onClose: () => void;
}

/** Переговоры на карте: земли обеих сторон, нажатие передаёт землю или оставляет её хозяину. По умолчанию — сразу со всем альянсом врага. */
export function PeaceTalks({ game, viewer, side, offer, onSend, onAccept, onClose }: TermsProps) {
  const alliance = useMemo(() => bloc(game, viewer, side), [game, viewer, side]);
  /** Вся страна занята: отвечать за земли ей нечем, решает победитель. */
  const fallen = !landsOf(game, side).length;
  const [whole, setWhole] = useState(!fallen);
  /** Мне предложили мир всему нашему альянсу: на моей стороне стола — он весь, а на той — один. */
  const invited = !!offer && !offer.counter;
  const all = offer ? !!offer.all : whole && alliance.length > 1;
  const foes = useMemo(() => (all && !invited ? alliance : [side]), [all, invited, alliance, side]);
  const camp = useMemo(() => (all && invited ? bloc(game, side, viewer) : [viewer]), [all, invited, game, side, viewer]);
  // условия всегда проверяем от лица того, кто мирится со всем лагерем
  const [asker, givers] = invited ? [side, camp] : [viewer, foes];
  const human = foes.every((x) => game.players.includes(x as FactionId) && landsOf(game, x).length);
  const wish = useMemo(() => (offer || human ? { lands: [], need: 0 } : claims(game, foes, viewer)), [offer, human, game, foes, viewer]);
  const wanted = offer ? (offer.demand ?? []) : wish.lands;
  /** Земли, которые сменят хозяина. Своих правок ещё нет — то, чего просит другая сторона. */
  const [edited, setEdited] = useState<RegionId[] | null>(null);
  const [hint, setHint] = useState('');
  const moving = edited ?? [...wanted, ...(offer?.give ?? [])];
  const ours = moving.filter((id) => camp.includes(sideOf(game, id)));
  const theirs = moving.filter((id) => foes.includes(sideOf(game, id)));
  /** То же от лица asker. */
  const [ask, get] = invited ? [ours, theirs] : [theirs, ours];
  const possible = validDemand(game, givers, ask) && validGive(game, asker, givers, get);
  const answer = human || !possible || (offer && !edited) ? null : termsAnswer(game, foes, viewer, theirs, ours);
  const extra = human || offer ? 0 : concessions(game, foes, viewer, ours.length);

  const plots = useMemo(() => {
    const landing = new Set(moving);
    const next = (id: RegionId, now: Side) => (!landing.has(id) ? now : now === asker ? heir(game, givers, id) : taker(game, asker, id));
    return [...camp, ...foes].flatMap((now) => landsOf(game, now).map((id): Plot => ({ id, now, then: next(id, now), wanted: wanted.includes(id) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- списки собираются заново каждый раз, сравниваем их содержимое
  }, [game, camp, foes, asker, givers, moving.join(), wanted.join()]);
  const focus = useMemo(() => {
    const own = landsOf(game, viewer);
    const taken = fallen ? occupied(game, viewer, side) : [];
    if (taken.length) return taken;
    const near = own.flatMap((id) => neighbors(game, id)).filter((id) => foes.includes(sideOf(game, id)));
    return near.length ? [...own, ...near] : [...own, ...foes.flatMap((x) => landsOf(game, x))];
  }, [game, viewer, side, fallen, foes]);

  const toggle = (id: RegionId) => {
    const off = moving.includes(id);
    // отдают занятое и своё законное: столицу на стол не положить
    if (!off && sideOf(game, id) === asker && !validGive(game, asker, givers, [id]))
      return setHint(CAPITALS[asker as FactionId] === id ? 'Столицу отдать нельзя' : `«${REGIONS[id].name}» отдать нельзя`);
    setHint('');
    setEdited(off ? moving.filter((x) => x !== id) : [...moving, id]);
  };
  const kept = wish.lands.filter((id) => !ours.includes(id));
  const lands = (ids: RegionId[]) => ids.map((id) => REGIONS[id].name).join(', ');
  const same = !!offer && [...moving].sort().join() === [...wanted, ...(offer.give ?? [])].sort().join();
  const line = (title: string, ids: RegionId[]) =>
    ids.length > 0 && (
      <p>
        <b>{title}:</b> {lands(ids)}
      </p>
    );
  return (
    <Modal
      face={side}
      roomy
      title={foes.length > 1 ? 'Мир со всем альянсом' : `Мир: ${sideName(side)}`}
      button={same ? 'Принять' : offer ? 'Предложить свои условия' : 'Предложить мир'}
      disabled={!possible}
      onOk={() => {
        if (same) onAccept?.();
        else onSend({ demand: theirs, give: ours }, all);
        onClose();
      }}
      extra={{ label: offer ? 'Закрыть' : 'Отмена', onClick: onClose }}
      onEscape={onClose}
    >
      {!offer && alliance.length > 1 && (
        <div className="scope" role="group" aria-label="С кем мириться">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={whole === value}
              onClick={() => {
                setWhole(value);
                setEdited(null);
                setHint('');
              }}
            >
              {value ? 'Весь альянс' : `Только ${sideName(side)}`}
            </button>
          ))}
        </div>
      )}
      <ul className="peace-key">
        {[...camp, ...foes].map((x) => (
          <li key={x}>
            <i style={{ background: FACTIONS[ownerOf(x)].color }} /> {x === viewer ? 'ты' : sideName(x)}
          </li>
        ))}
        <li>
          <i className="handed" /> сменит хозяина
        </li>
        {wanted.length > 0 && (
          <li>
            <i className="wanted" /> {offer && offer.to !== viewer ? 'требование' : 'требуют у тебя'}
          </li>
        )}
      </ul>
      <PeaceMap key={foes.join() + camp.join()} plots={plots} focus={focus} onToggle={toggle} />
      <p className="soft">Нажми на землю: чужую — чтобы забрать, свою — чтобы отдать или отказаться отдавать. Карту можно двигать и приближать.</p>
      <div className="terms">
        {!moving.length && !fallen && <p>Каждый останется при том, что держит сейчас.</p>}
        {fallen && line('Останется у тебя', occupied(game, viewer, side).filter((id) => !ours.includes(id)))}
        {line(foes.length > 1 ? 'Заберёшь у альянса' : 'Заберёшь', theirs)}
        {line('Вернёшь занятое', ours.filter((id) => lawful(game, id) !== sideOf(game, id)))}
        {line(camp.length > 1 ? 'Отдаст ваш альянс' : 'Отдашь своё', ours.filter((id) => lawful(game, id) === sideOf(game, id)))}
        {line('Ты отказываешься отдать', kept)}
        {wanted.length > 0 && !game.players.includes(side as FactionId) && (
          <p className="soft">Чего они хотят. {grounds(game, foes, viewer, wanted).map((x) => `${x.title}: ${lands(x.lands)}.`).join(' ')}</p>
        )}
        {!offer && (
          <p className="soft">
            {human
              ? 'Другой игрок сам решит, соглашаться ли, и может прислать свои условия.'
              : fallen && foes.length === 1
                ? 'Страна занята целиком и согласна на мир. Верни ей хотя бы одну землю, и она снова появится на карте.'
                : wish.need
                ? `Они не проигрывают и за мир требуют земли, хватит ${wish.need} из ${wish.lands.length}. От остальных можно отказаться.`
                : extra
                  ? `Кроме занятых, сейчас уступят земель: до ${extra}. Твои по закону вернут сверх этого.`
                  : 'Кроме занятых, сейчас они ничего уступать не готовы.'}
            {!human && foes.some((x) => game.players.includes(x as FactionId)) && ' Живым игрокам в альянсе тоже нужно согласиться.'}
          </p>
        )}
        <p className="soft">Перемирие ходов: {BALANCE.truceTurns}.</p>
      </div>
      {(hint || !possible) && (
        <p className="verdict no" role="status">
          <Icon name="close" /> {hint || (validDemand(game, givers, ask) ? 'Столько земель отдать нельзя' : 'Последнюю землю страны забрать нельзя')}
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
export function Offers({ game, viewer, names, onAnswer }: { game: GameState; viewer: FactionId; names: Partial<Record<FactionId, string>>; onAnswer: (offer: number, accept: boolean, counter?: { demand: RegionId[]; give: RegionId[] }) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const lands = (ids: RegionId[]) => ids.map((id) => REGIONS[id].name).join(', ');
  const list = game.offers.filter((o) => o.to === viewer);
  const shown = list.find((o) => o.id === open && !o.agreed);
  return (
    <>
      {list.map((o) => (
        <section key={o.id} className="offer" role="alert">
          <p>
            <Icon name={LABEL[o.kind].icon} /> <b>{FACTIONS[o.from].name}</b>
            {names[o.from] && ` (${names[o.from]})`}{' '}
            {o.kind === 'passage'
              ? 'просит пропустить войска через твои земли'
              : o.kind === 'peace'
                ? `${o.counter ? 'отвечает своими условиями мира' : `предлагает мир${o.all ? ' всему вашему альянсу' : ''}`}. ${o.give?.length ? 'Перемирие' : 'Каждый оставит себе занятое, перемирие'} ходов: ${BALANCE.truceTurns}`
                : 'предлагает союз'}
            .{o.demand?.length ? <b className="demand"> Требует отдать: {lands(o.demand)}.</b> : null}
            {o.give?.length ? <b> Отдаёт: {lands(o.give)}.</b> : null}
          </p>
          {o.agreed ? (
            <p>Ты согласен, ждём остальных.</p>
          ) : (
            <div className="deeds">
              <button className="peace" onClick={() => onAnswer(o.id, true)}>
                Принять
              </button>
              {o.kind === 'peace' && (
                <button className="passage" onClick={() => setOpen(o.id)}>
                  <Icon name="map" /> На карте
                </button>
              )}
              <button className="break" onClick={() => onAnswer(o.id, false)}>
                Отказать
              </button>
            </div>
          )}
        </section>
      ))}
      {shown && <PeaceTalks key={shown.id} game={game} viewer={viewer} side={shown.from} offer={shown} onSend={(terms) => onAnswer(shown.id, false, terms)} onAccept={() => onAnswer(shown.id, true)} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Цвета режима «Дипломатия»: кто кому кто. Смотрим глазами любой страны, не только своей. */
export const STANCE = { me: '#3d68d8', ally: '#43a06a', war: '#d0464d', peace: '#b3aea3', pass: '#7f7a70' };
export const stance = (game: GameState, viewer: Side, id: RegionId): keyof typeof STANCE => {
  const side = sideOf(game, id);
  const now = relation(game, viewer, side);
  // мир с правом прохода темнее обычного: сюда можно вести войска
  return side === viewer ? 'me' : now === 'peace' && canPass(game, viewer, side) ? 'pass' : now;
};
