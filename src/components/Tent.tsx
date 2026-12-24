import type { ReactNode } from 'react';
import wide from '../assets/tent/drape.webp';
import narrow from '../assets/tent/drape-narrow.webp';
import { AtlasSource, AtlasView } from './Atlas';

/** Бархатная пола шатра: синяя, в золотых пчёлах, подхвачена шнуром с кистями. Рисует её tools/art/curtains.py. На узком экране — узкая. */
const Drape = ({ side }: { side: 'left' | 'right' }) => (
  <picture>
    <source media="(max-width: 859px), (orientation: portrait), (max-height: 519px)" srcSet={narrow} />
    <img className={`drape drape-${side}`} src={wide} alt="" draggable={false} />
  </picture>
);

/** Вид из шатра Романа: карта Европы в проёме. Общий фон меню и комнаты. */
export const Tent = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`tent ${className}`}>
    <AtlasSource />
    <div className="tent-view">
      <AtlasView view="150 330 560 440" />
    </div>
    <Drape side="left" />
    <Drape side="right" />
    <div className="valance" />
    {children}
  </div>
);
