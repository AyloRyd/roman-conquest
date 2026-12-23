import type { ReactNode } from 'react';
import { AtlasSource, AtlasView } from './Atlas';

const FOLDS = 9;
/** Край полотнища: у верха широкое, посередине подхвачено шнуром, книзу расходится. y и результат — от 0 до 1. */
const edge = (y: number) => {
  const tie = 0.56;
  if (y < tie) return 1 - 0.7 * Math.pow(Math.sin(((y / tie) * Math.PI) / 2), 2.2);
  return 0.3 + 0.3 * Math.pow((y - tie) / (1 - tie), 0.7);
};
const steps = Array.from({ length: 41 }, (_, i) => i / 40);
const line = (share: number) => steps.map((y) => `${(edge(y) * share * 200).toFixed(1)},${(y * 1000).toFixed(0)}`);
const folds = Array.from({ length: FOLDS }, (_, i) => `M${line(i / FOLDS).join('L')}L${line((i + 1) / FOLDS).reverse().join('L')}Z`);

/** Полосатая пола шатра, подхваченная красным шнуром. */
const Drape = ({ side }: { side: 'left' | 'right' }) => (
  <svg className={`drape drape-${side}`} viewBox="0 0 200 1000" preserveAspectRatio="none" aria-hidden="true">
    {folds.map((d, i) => (
      <path key={d} d={d} fill={i % 2 ? '#eef1ee' : '#2c4f8f'} />
    ))}
    {folds.map((d, i) => i % 3 === 2 && <path key={d} d={d} fill="#0b1d1a" opacity="0.16" />)}
    <path d={`M${line(1).join('L')}`} fill="none" stroke="#b8302c" strokeWidth="7" vectorEffect="non-scaling-stroke" />
    <path d="M-4 545q36 34 72 12v18q-36 24-72-10z" fill="#b8302c" />
    <path d="M58 566l-6 74h22l-5-74z" fill="#dcae4a" />
  </svg>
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
