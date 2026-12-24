import type { ReactNode } from 'react';
import type { Side } from '../game/types';
import { Portrait } from './Portrait';

/** Полосы флага: сверху вниз или слева направо; доли можно задать свои. */
const bands = (colors: string[], upright = false, sizes = colors.map(() => 1)) => {
  const total = sizes.reduce((a, b) => a + b, 0);
  let at = 0;
  return colors.map((fill, i) => {
    const from = (at / total) * 60;
    at += sizes[i];
    const size = (sizes[i] / total) * 60 + 0.3; // внахлёст, чтобы не было щелей
    return upright ? <rect key={i} x={from} width={size} height="60" fill={fill} /> : <rect key={i} y={from} width="60" height={size} fill={fill} />;
  });
};
const field = (fill: string) => <rect width="60" height="60" fill={fill} />;
const cross = (color: string, width: number, x = 30) => <path d={`M${x} 0v60M0 30h60`} stroke={color} strokeWidth={width} />;
const eagle = (fill: string) => (
  <path fill={fill} d="M30 14c3 0 5 2 5 5l-1 5c5 0 9-3 12-8 3 9 0 18-9 21l3 8-7-3-3 7-3-7-7 3 3-8c-9-3-12-12-9-21 3 5 7 8 12 8l-1-5c0-3 2-5 5-5z" />
);
const crescent = (fill: string, hole: string) => (
  <>
    <circle cx="26" cy="30" r="14" fill={fill} />
    <circle cx="31" cy="30" r="11" fill={hole} />
    <path fill={fill} d="M42 23l1.8 4.8 5.2.2-4.1 3.2 1.4 5-4.3-2.9-4.3 2.9 1.4-5-4.1-3.2 5.2-.2z" />
  </>
);
const lozenges = (
  <>
    {field('#fff')}
    <path d="M0 15l15-15M0 45l45-45M15 60l45-45M45 60l15-15" stroke="#4a94d0" strokeWidth="11" />
  </>
);

/** Флаги 1803 года на поле 60×60, упрощённые так, чтобы читались в маленьком кружке. */
const FLAGS: Record<Side, ReactNode> = {
  R: bands(['#21409a', '#fff', '#d8232f'], true),
  GBR: (
    <>
      {field('#1f3a7d')}
      <path d="M0 0l60 60M60 0L0 60" stroke="#fff" strokeWidth="11" />
      <path d="M0 0l60 60M60 0L0 60" stroke="#c8202f" strokeWidth="4" />
      {cross('#fff', 19)}
      {cross('#c8202f', 11)}
    </>
  ),
  AUT: bands(['#1c1a17', '#f3c300']),
  PRU: (
    <>
      {field('#fff')}
      {eagle('#1c1a17')}
      {bands(['#1c1a17', 'transparent', '#1c1a17'], false, [1, 7, 1])}
    </>
  ),
  RUS: bands(['#fff', '#2350a5', '#d32a2f']),
  ESP: bands(['#c4161c', '#f7c419', '#c4161c'], false, [1, 2, 1]),
  OTT: (
    <>
      {field('#c8172b')}
      {crescent('#fff', '#c8172b')}
    </>
  ),
  SWE: (
    <>
      {field('#1f5fa8')}
      {cross('#f9cb1c', 11, 24)}
    </>
  ),
  POR: (
    <>
      {field('#fff')}
      <path d="M17 13h26v20c0 9-6 14-13 17-7-3-13-8-13-17z" fill="#c8202f" />
      <path d="M23 19h14v14c0 5-3 8-7 10-4-2-7-5-7-10z" fill="#fff" />
      <path d="M30 21v18M25 28h10" stroke="#2450a0" strokeWidth="4.5" strokeDasharray="4 3" />
    </>
  ),
  SAR: (
    <>
      {field('#fff')}
      {cross('#c8202f', 12)}
    </>
  ),
  CIS: (
    <>
      {field('#c8202f')}
      <path d="M30 4l26 26-26 26L4 30z" fill="#fff" />
      <path d="M20 20h20v20H20z" fill="#1d8a4a" />
    </>
  ),
  TUS: bands(['#2a6fb8', '#fff', '#2a6fb8', '#fff', '#2a6fb8']),
  PAP: bands(['#a3202a', '#f0b91d'], true),
  NAP: (
    <>
      {field('#fff')}
      <path d="M19 15h22v18c0 7-5 11-11 14-6-3-11-7-11-14z" fill="#2a5db0" stroke="#d9a520" strokeWidth="3" />
      <path d="M30 21l2 5 5 .3-4 3.2 1.5 5-4.5-2.8-4.5 2.8 1.5-5-4-3.2 5-.3z" fill="#f3c300" />
    </>
  ),
  NED: bands(['#b3202c', '#fff', '#24489c']),
  SWI: bands(['#1d8a4a', '#d8232f', '#f3c300']),
  DEN: (
    <>
      {field('#c8172b')}
      {cross('#fff', 10, 24)}
    </>
  ),
  HAN: bands(['#f3c300', '#fff']),
  MEC: bands(['#2a5db0', '#f3c300', '#c8202f']),
  WES: bands(['#2a5db0', '#fff']),
  THU: bands(['#fff', '#c8202f']),
  SAX: bands(['#fff', '#1d8a4a']),
  BAV: lozenges,
  BAD: bands(['#c8202f', '#f3c300', '#c8202f'], true),
  WUR: bands(['#1c1a17', '#c8202f']),
};

/** Полотнище без обрезки: для карты, где круг вырезает она сама. */
export const FlagCloth = ({ side }: { side: Side }) => <>{FLAGS[side] ?? field('#8b8574')}</>;

/** Флаг в кружке. Размер задаёт CSS-переменная --size. */
export const Flag = ({ side }: { side: Side }) => (
  <span className="flag" aria-hidden="true">
    <svg viewBox="0 0 60 60">
      <FlagCloth side={side} />
    </svg>
  </span>
);

/** Лицо державы: у Романа портрет, у остальных флаг. */
export const Face = ({ side }: { side: Side }) => (side === 'R' ? <Portrait /> : <Flag side={side} />);
