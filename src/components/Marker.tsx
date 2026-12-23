import face from '../assets/face.jpg?inline';
import { FACTIONS, REGIONS } from '../game/data';
import { menShort } from '../game/men';
import type { FactionId, RegionId, RegionState } from '../game/types';
import { BicorneShape } from './Bicorne';
import { type IconName, PATHS } from './Icon';

/** Значок на карте с белой обводкой, чтобы читался на любой земле. */
const Sign = ({ name, x, y, size, color }: { name: IconName; x: number; y: number; size: number; color: string }) => (
  <g className="marker-icon" transform={`translate(${x - size / 2},${y - size / 2}) scale(${size / 24})`}>
    <path d={PATHS[name]} stroke="#fff" strokeWidth="6" />
    <path d={PATHS[name]} stroke={color} strokeWidth="2.4" />
  </g>
);

interface Props {
  id: RegionId;
  region: RegionState;
  /** Союзные армии в этой земле: число общее, а рядом — точки их цветов. */
  guests: [FactionId, number][];
  /** Единиц карты в пикселе: кружки не меняют размер при масштабировании. */
  unit: number;
  dim: boolean;
  snow: boolean;
  /** Подпись земли: только при приближении, на обзоре их слишком много. */
  label: boolean;
  /** Столица Романа. */
  capital: boolean;
}

export function Marker({ id, region, guests, unit: k, dim, snow, label: showName, capital }: Props) {
  const { name, pos } = REGIONS[id];
  const { dark } = FACTIONS[region.owner];
  const portrait = capital && region.owner === 'R';
  const r = 15 * k;
  const font = 13 * k;
  const label = 11 * k;
  const outer = portrait ? r * 1.55 : r;

  const troops = menShort(guests.reduce((sum, [, n]) => sum + n, region.troops));
  // число солдат: кружок, а для длинных чисел («160к», «1,2м») — пилюля
  const count = (radius: number) => {
    const size = troops.length > 3 ? font * 0.8 : font * 0.9;
    const half = Math.max(radius, troops.length * size * 0.31 + radius * 0.45);
    return (
      <>
        <rect x={-half} y={-radius} width={half * 2} height={radius * 2} rx={radius} fill={dark} stroke="#fff" strokeWidth={2 * k} />
        <text y={size * 0.36} textAnchor="middle" fontSize={size} fontWeight="bold" fill="#fff">
          {troops}
        </text>
      </>
    );
  };

  return (
    <g data-id={id} transform={`translate(${pos[0]},${pos[1]})`} opacity={dim ? 0.55 : 1}>
      <circle r={r * 1.9} fill="transparent" />
      <circle r={outer + 2.5 * k} cy={1.5 * k} fill="#000" opacity={0.22} />
      {portrait ? (
        <>
          <circle r={outer + 2.5 * k} fill="#d4ad55" />
          <image href={face} x={-outer} y={-outer} width={outer * 2} height={outer * 2} clipPath="url(#round)" />
          <g transform={`translate(${outer * 0.8},${outer * 0.75})`}>{count(r * 0.95)}</g>
        </>
      ) : (
        count(r)
      )}
      {portrait && (
        // треуголка Романа поверх портрета
        <g transform={`translate(${-outer * 1.35},${-outer * 1.95}) scale(${(outer * 2.7) / 210})`} pointerEvents="none">
          <BicorneShape />
        </g>
      )}
      {capital && !portrait && (
        <Sign name="crown" x={-outer * 0.95} y={-outer * 0.95} size={font * 1.4} color="#7a5510" />
      )}
      {guests.map(([f], i) => (
        <circle key={f} cx={(i - (guests.length - 1) / 2) * 11 * k} cy={-outer - 1 * k} r={5 * k} fill={FACTIONS[f].color} stroke="#fff" strokeWidth={1.5 * k} />
      ))}
      {snow && (
        <Sign name="snow" x={r * 1.6} y={-r * 0.9} size={font * 1.3} color="#23609c" />
      )}
      {showName && (
        <text className="marker-name" y={outer + label * 1.25} textAnchor="middle" fontSize={label} strokeWidth={3 * k}>
          {name}
        </text>
      )}
    </g>
  );
}
