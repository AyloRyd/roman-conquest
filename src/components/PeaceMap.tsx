import { useMemo } from 'react';
import { MAP } from '../assets/map';
import { CAPITALS, FACTIONS, REGIONS } from '../game/data';
import type { FactionId, RegionId, Side } from '../game/types';
import { LIMITS } from '../map/camera';

/** Рамка вокруг земель: в контурах только прямые, поэтому хватает самих точек. */
function frame(ids: RegionId[]) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const id of ids)
    for (const [, x, y] of MAP.reg[id].d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) {
      left = Math.min(left, +x);
      right = Math.max(right, +x);
      top = Math.min(top, +y);
      bottom = Math.max(bottom, +y);
    }
  [left, right] = [Math.max(left, LIMITS.left), Math.min(right, LIMITS.right)];
  [top, bottom] = [Math.max(top, LIMITS.top), Math.min(bottom, LIMITS.bottom)];
  const pad = Math.max(right - left, bottom - top) * 0.05 + 4;
  return { x: left - pad, y: top - pad, w: right - left + pad * 2, h: bottom - top + pad * 2 };
}

/** Названия, которые не налезают друг на друга; отмеченные земли первыми. */
function names(ids: RegionId[], chosen: RegionId[], font: number) {
  const kept: { id: RegionId; x: number; y: number; w: number }[] = [];
  for (const id of [...ids].sort((a, b) => +chosen.includes(b) - +chosen.includes(a))) {
    const [x, y] = REGIONS[id].pos;
    const w = REGIONS[id].name.length * font * 0.58;
    if (!kept.some((k) => Math.abs(k.x - x) < (k.w + w) / 2 && Math.abs(k.y - y) < font * 1.15)) kept.push({ id, x, y, w });
  }
  return kept;
}

interface Props {
  viewer: FactionId;
  side: Side;
  /** Земли страны: и те, что у неё, и те, что ты занял. */
  lands: RegionId[];
  /** Что останется у тебя. */
  chosen: RegionId[];
  onToggle: (id: RegionId) => void;
}

/** Карта страны, с которой мирятся: нажатием отмечают земли, которые заберут. */
export function PeaceMap({ viewer, side, lands, chosen, onToggle }: Props) {
  const box = useMemo(() => frame(lands), [lands]);
  // сколько единиц карты в пикселе: подписи на любом экране одного размера
  const unit = Math.max(box.w / Math.min(innerWidth - 56, 672), box.h / (innerHeight * 0.44));
  const theirs = side in FACTIONS ? FACTIONS[side as FactionId].color : FACTIONS.NEU.color;
  const capital = CAPITALS[side as FactionId];
  return (
    <svg className="peace-map" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="group" aria-label="Какие земли забрать">
      <path d={MAP.land} className="abroad" />
      {lands.map((id) => {
        const mine = chosen.includes(id);
        return (
          <path
            key={id}
            d={MAP.reg[id].d}
            fill={mine ? FACTIONS[viewer].color : theirs}
            strokeWidth={unit}
            role="button"
            tabIndex={0}
            aria-pressed={mine}
            aria-label={REGIONS[id].name}
            onClick={() => onToggle(id)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onToggle(id);
            }}
          >
            <title>{REGIONS[id].name}</title>
          </path>
        );
      })}
      <path d={MAP.lakes} className="lake" />
      <g fontSize={11 * unit} strokeWidth={3 * unit}>
        {names(lands, chosen, 11 * unit).map(({ id, x, y }) => (
          <text key={id} x={x} y={y}>
            {id === capital ? '★ ' : ''}
            {REGIONS[id].name}
          </text>
        ))}
      </g>
    </svg>
  );
}
