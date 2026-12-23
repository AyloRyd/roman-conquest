import { useState } from 'react';
import { Icon } from './Icon';
import { loadSnow, saveSnow } from '../game/storage';

const apply = (moving: boolean) => document.documentElement.classList.toggle('still-snow', !moving);
apply(loadSnow());

/** Переключатель в меню: снег над Россией остаётся, но не движется — так легче слабым компьютерам. Помнится на этом устройстве. */
export function SnowToggle() {
  const [moving, setMoving] = useState(loadSnow);
  const toggle = () => {
    apply(!moving);
    saveSnow(!moving);
    setMoving(!moving);
  };
  return (
    <button className="switch" role="switch" aria-checked={moving} onClick={toggle}>
      <Icon name="snow" />
      <span>
        <b>Анимация снега</b>
        <small>Выключи, если зимой игра тормозит</small>
      </span>
      <i aria-hidden="true" />
    </button>
  );
}
