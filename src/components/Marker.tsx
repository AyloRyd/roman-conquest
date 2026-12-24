import { memo } from 'react';
import face from '../assets/face.jpg?inline';
import { FACTIONS, REGIONS } from '../game/data';
import { menShort } from '../game/men';
import type { FactionId, RegionId, RegionState, Side } from '../game/types';
import { BicorneShape } from './Bicorne';
import { flagUrl } from './Flag';
import { type IconName, PATHS } from './Icon';

/** Значок на карте с белой обводкой, чтобы читался на любой земле. */
const Sign = ({ name, x, y, size, color }: { name: IconName; x: number; y: number; size: number; color: string }) => (
  <g className="marker-icon" transform={`translate(${x - size / 2},${y - size / 2}) scale(${size / 24})`}>
    <path d={PATHS[name]} stroke="#fff" strokeWidth="6" />
    <path d={PATHS[name]} stroke={color} strokeWidth="2.4" />
  </g>
);

const same = (a: Props, b: Props) =>
  a.id === b.id && a.region.owner === b.region.owner && a.region.troops === b.region.troops && a.dim === b.dim && a.snow === b.snow && a.seat === b.seat && a.held === b.held && String(a.guests) === String(b.guests);

interface Props {
  id: RegionId;
  region: RegionState;
  /** Союзные армии в этой земле: число общее, а рядом — точки их цветов. */
  guests: [FactionId, number][];
  dim: boolean;
  snow: boolean;
  /** Чья это столица; у малых государств флаг меньше. */
  seat?: Side;
  /** Столица держится: её хозяин на месте. Нет — флаг серый. */
  held: boolean;
}

/** Всё в пикселях экрана: место и масштаб кружка (`data-at`) ставит useMapView. */
export const Marker = memo(function Marker({ id, region, guests, dim, snow, seat, held }: Props) {
  const { name, pos } = REGIONS[id];
  const { dark } = FACTIONS[region.owner];
  const portrait = seat === 'R' && held;
  const power = !!seat && seat in FACTIONS;
  const r = 15;
  const font = 13;
  const label = 11;
  const outer = portrait ? r * 1.55 : seat ? r * (power ? 1.35 : 0.95) : r;

  const troops = menShort(guests.reduce((sum, [, n]) => sum + n, region.troops));
  // число солдат: кружок, а для длинных чисел («160к», «1,2м») — пилюля
  const count = (radius: number) => {
    const size = troops.length > 3 ? font * 0.8 : font * 0.9;
    const half = Math.max(radius, troops.length * size * 0.31 + radius * 0.45);
    return (
      <>
        <rect x={-half} y={-radius} width={half * 2} height={radius * 2} rx={radius} fill={dark} stroke="#fff" strokeWidth={2} />
        <text y={size * 0.36} textAnchor="middle" fontSize={size} fontWeight="bold" fill="#fff">
          {troops}
        </text>
      </>
    );
  };

  return (
    <g data-id={id} data-at={pos.join()} opacity={dim ? 0.55 : 1}>
      <circle r={r * 1.9} fill="transparent" />
      <circle r={outer + 2.5} cy={1.5} fill="#000" opacity={0.22} />
      {portrait ? (
        <>
          <circle r={outer + 2.5} fill="#d4ad55" />
          <image href={face} x={-outer} y={-outer} width={outer * 2} height={outer * 2} clipPath="url(#round)" />
          <g transform={`translate(${outer * 0.8},${outer * 0.75})`}>{count(r * 0.95)}</g>
        </>
      ) : (
        !seat && count(r)
      )}
      {seat && !portrait && (
        <>
          <circle r={outer + 2} fill={held ? '#d4ad55' : '#fff'} />
          <image href={flagUrl(seat)} x={-outer} y={-outer} width={outer * 2} height={outer * 2} opacity={held ? 1 : 0.55} filter={held ? undefined : 'url(#grey)'} />
          <g transform={`translate(${outer * 0.8},${outer * 0.8})`}>{count(r * (power ? 0.9 : 0.72))}</g>
        </>
      )}
      {portrait && (
        // треуголка Романа поверх портрета
        <g transform={`translate(${-outer * 1.35},${-outer * 1.95}) scale(${(outer * 2.7) / 210})`} pointerEvents="none">
          <BicorneShape />
        </g>
      )}
      {guests.map(([f], i) => (
        <circle key={f} cx={(i - (guests.length - 1) / 2) * 11} cy={-outer - 1} r={5} fill={FACTIONS[f].color} stroke="#fff" strokeWidth={1.5} />
      ))}
      {snow && (
        <Sign name="snow" x={r * 1.6} y={-r * 0.9} size={font * 1.3} color="#23609c" />
      )}
      <text className="marker-name" y={outer + label * 1.25} textAnchor="middle" fontSize={label} strokeWidth={3}>
        {name}
      </text>
    </g>
  );
}, same);
