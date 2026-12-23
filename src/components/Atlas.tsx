import { memo } from 'react';
import { MAP } from '../assets/map';
import { FACTIONS, REGION_IDS, startingRegions, STATES } from '../game/data';
import type { FactionId } from '../game/types';

const START = startingRegions();

/** Неподвижная карта Европы 1803 года для меню и комнаты. `lit` — какие державы в цвете, остальные блёклые. */
const Lands = memo(({ lit }: { lit?: FactionId[] }) => (
  <>
    <path d={MAP.land} fill="#d5d3c4" />
    {REGION_IDS.map((id) => {
      const { owner } = START[id];
      const on = !lit || lit.includes(owner);
      return <path key={id} d={MAP.reg[id].d} fill={on ? FACTIONS[owner].color : '#c3c4b6'} stroke={on ? FACTIONS[owner].color : '#c3c4b6'} strokeWidth="0.8" />;
    })}
    {Object.keys(STATES).map((state) => (
      <path key={state} d={MAP.states[state]} fill="none" stroke="#2b2a1d" strokeWidth="1.8" strokeLinejoin="round" />
    ))}
    <path d={MAP.lakes} fill="#a9cbe0" />
  </>
));

export const Atlas = ({ view, lit, fit = 'slice' }: { view: string; lit?: FactionId[]; fit?: 'slice' | 'meet' }) => (
  <svg className="atlas" viewBox={view} preserveAspectRatio={`xMidYMid ${fit}`} aria-hidden="true">
    <Lands lit={lit} />
  </svg>
);

/** Одна карта на страницу и сколько угодно её видов: контуры тяжёлые, рисовать их каждый раз заново незачем. */
export const AtlasSource = () => (
  <svg className="atlas-source" aria-hidden="true">
    <defs>
      <g id="atlas">
        <Lands />
      </g>
    </defs>
  </svg>
);
export const AtlasView = ({ view }: { view: string }) => (
  <svg className="atlas" viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <use href="#atlas" />
  </svg>
);
