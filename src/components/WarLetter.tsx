import { useEffect, useRef, useState } from 'react';
import { atWar, sideName, troopsOf } from '../game/diplomacy';
import { men } from '../game/men';
import type { FactionId, GameState } from '../game/types';
import { Flag } from './Flag';
import { Modal } from './Modal';
import { warsOn } from './Toast';

/** Письмо о том, что игроку объявили войну: остаётся на экране, пока его не закроют. */
export function WarLetter({ game, viewer }: { game: GameState; viewer: FactionId | null }) {
  const [wars, setWars] = useState<ReturnType<typeof warsOn>>([]);
  const seen = useRef<number | null>(null);
  const { notice } = game;
  useEffect(() => {
    // партия приходит заново и на чужие ходы: одно уведомление читаем один раз
    if (!notice || notice.id === seen.current) return;
    seen.current = notice.id;
    const fresh = warsOn(notice, viewer);
    if (fresh.length) setWars((old) => [...old, ...fresh]);
  }, [notice, viewer]);

  // пока письмо лежало, с кем-то могли и помириться
  const foes = viewer ? [...new Set(wars.flatMap((w) => w.foes))].filter((x) => atWar(game, viewer, x)) : [];
  if (!foes.length || game.over) return null;
  return (
    <Modal
      face={foes[0]}
      title={wars.some((w) => w.attacked) ? 'Тебе объявили войну!' : 'Ты вступил в войну вслед за союзником'}
      text={wars.map((w) => w.text).join('\n')}
      button="К оружию!"
      onOk={() => setWars([])}
      onEscape={() => setWars([])}
    >
      <ul className="foes" aria-label="Новые враги">
        {foes.map((x) => (
          <li key={x}>
            <Flag side={x} /> <b>{sideName(x)}</b> {men(troopsOf(game, x))}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
