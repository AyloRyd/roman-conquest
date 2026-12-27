import { memo } from 'react';
import { MAP } from '../assets/map';
import { CHAPTER_IDS, type ChapterId } from '../game/chapters';
import { FACTIONS, REGION_IDS, SCENARIOS, startingRegions } from '../game/data';
import type { FactionId, ScenarioId } from '../game/types';

/** Карта эпохи: в Египетском походе границы те же, что в 1803 году. */
type Era = Exclude<ScenarioId, 'egypt'>;
export const eraOf = (id: ScenarioId): Era => (id === 'egypt' ? 'europe' : id);
const each = <T,>(make: (id: ChapterId) => T) => Object.fromEntries(CHAPTER_IDS.map((id) => [id, make(id)])) as Record<ChapterId, T>;
const START = { europe: startingRegions(), seven: startingRegions('seven'), ...each((id) => startingRegions(id)) };
const BORDERS = { europe: MAP.states, seven: MAP.states7, ...each((id) => MAP.eras[id].states) };

/** Неподвижная карта Европы для меню и комнаты. `lit` — какие державы в цвете, остальные блёклые. */
const Lands = memo(({ lit, era = 'europe' }: { lit?: FactionId[]; era?: Era }) => (
  <>
    <path d={MAP.land} fill="#d5d3c4" />
    {REGION_IDS.map((id) => {
      const { owner } = START[era][id];
      const on = !lit || lit.includes(owner);
      return <path key={id} d={MAP.reg[id].d} fill={on ? FACTIONS[owner].color : '#c3c4b6'} stroke={on ? FACTIONS[owner].color : '#c3c4b6'} strokeWidth="0.8" />;
    })}
    {Object.keys(SCENARIOS[era].states).map((state) => (
      <path key={state} d={BORDERS[era][state]} fill="none" stroke="#2b2a1d" strokeWidth="1.8" strokeLinejoin="round" />
    ))}
    <path d={MAP.lakes} fill="#a9cbe0" />
  </>
));

export const Atlas = ({ view, lit, era, fit = 'slice' }: { view: string; lit?: FactionId[]; era?: Era; fit?: 'slice' | 'meet' }) => (
  <svg className="atlas" viewBox={view} preserveAspectRatio={`xMidYMid ${fit}`} aria-hidden="true">
    <Lands lit={lit} era={era} />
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
