import { type Dispatch, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { forbidden, sideName } from '../game/diplomacy';
import { menShort } from '../game/men';
import type { Action, FactionId, GameState, Side, Terms } from '../game/types';
import { camps, warsOf } from '../game/war';
import { PeaceTalks } from './Diplomacy';
import { Flag } from './Flag';
import { Icon } from './Icon';
import { Modal } from './Modal';

/** Меньше процента — всё равно 1: земля-то занята. */
const percent = (share: number) => `${Math.max(1, Math.round(share * 100))}%`;

interface Props {
  game: GameState;
  viewer: FactionId;
  /** Сейчас мой ход: можно предлагать мир. */
  active: boolean;
  dispatch: Dispatch<Action>;
}

/** Островок в углу карты и окно со всеми войнами: силы, занятые и потерянные земли, мир. */
export function Wars({ game, viewer, active, dispatch }: Props) {
  const [open, setOpen] = useState(false);
  const [talk, setTalk] = useState<Side | null>(null);
  const wars = useMemo(() => warsOf(game, viewer), [game, viewer]);
  if (!wars.length) return null;
  const all = camps(game, viewer);
  const close = () => setOpen(false);
  /** Ответ врага появится над картой, поэтому окно закрываем. */
  const send = (terms: Terms, whole: boolean) => {
    if (talk) dispatch({ type: 'peace', side: talk, ...terms, ...(whole ? { all: true } : {}) });
    close();
  };
  return (
    <>
      <button className="wars-tab" onClick={() => setOpen(true)}>
        <Icon name="sword" /> Войны <b>{wars.length}</b>
      </button>
      {open &&
        createPortal(
          <Modal face={viewer} roomy title="Твои войны" button="Закрыть" onOk={close} onEscape={close}>
            <p>
              Вместе с союзниками у тебя {menShort(all.ours)} солдат, у всех врагов {menShort(all.theirs)}.
            </p>
            <ul className="wars">
              {wars.map(({ side, since, mine, theirs, won, lost, fallen }) => {
                const no = forbidden(game, 'peace', viewer, side);
                return (
                  <li key={side}>
                    <Flag side={side} />
                    <div>
                      <h3>{sideName(side)}</h3>
                      <small>
                        с хода {since}
                        {fallen && ', земель у врага не осталось'}
                      </small>
                    </div>
                    <div className="land">
                      {won > 0 && (
                        <span className="won">
                          <b>+{percent(won)}</b>
                          <small>ты занял</small>
                        </span>
                      )}
                      {lost > 0 && (
                        <span className="lost">
                          <b>−{percent(lost)}</b>
                          <small>ты потерял</small>
                        </span>
                      )}
                      {!won && !lost && (
                        <span>
                          <b>0%</b>
                          <small>без перемен</small>
                        </span>
                      )}
                    </div>
                    <div className="troops">
                      <span>
                        Ты: <b>{menShort(mine)}</b>
                      </span>
                      <span>
                        Враг: <b>{menShort(theirs)}</b>
                      </span>
                      <span className="scale" aria-hidden="true">
                        <i style={{ width: `${(mine / Math.max(1, mine + theirs)) * 100}%` }} />
                      </span>
                    </div>
                    {active && !no && (
                      <button className="quiet" onClick={() => setTalk(side)}>
                        <Icon name="olive" /> Предложить мир
                      </button>
                    )}
                    {active && no && <p className="note">{no}</p>}
                  </li>
                );
              })}
            </ul>
            {!active && !game.over && <p className="soft">Мир можно предложить в свой ход.</p>}
          </Modal>,
          document.getElementById('root')!,
        )}
      {open &&
        talk &&
        wars.some((w) => w.side === talk) &&
        createPortal(
          <PeaceTalks game={game} viewer={viewer} side={talk} onSend={send} onClose={() => setTalk(null)} />,
          document.getElementById('root')!,
        )}
    </>
  );
}
