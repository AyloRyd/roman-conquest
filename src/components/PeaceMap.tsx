import { useMemo, useRef, useState } from 'react';
import { MAP } from '../assets/map';
import { CAPITALS, FACTIONS, REGIONS } from '../game/data';
import { ownerOf, sideName } from '../game/diplomacy';
import type { RegionId, Side } from '../game/types';
import { useZoomBox } from '../hooks/useZoomBox';
import { type Box, LIMITS } from '../map/camera';
import { Icon } from './Icon';

/** Рамка вокруг земель: в контурах только прямые, поэтому хватает самих точек. */
function frame(ids: RegionId[]): Box {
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

/** Рамка в пропорциях другой: вся помещается, лишнее — по бокам. */
function widen(box: Box, like: Box): Box {
  const w = Math.max(box.w, (box.h * like.w) / like.h);
  const h = (w * like.h) / like.w;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** Земля на переговорах. */
export interface Plot {
  id: RegionId;
  /** Чья она сейчас и чьей станет по этим условиям. */
  now: Side;
  then: Side;
  /** Её требует другая сторона. */
  wanted?: boolean;
}

interface Props {
  plots: Plot[];
  /** Что показать вблизи сразу: твои земли и граница с врагом. */
  focus: RegionId[];
  onToggle: (id: RegionId) => void;
}

const colorOf = (side: Side) => FACTIONS[ownerOf(side)].color;

/** Карта переговоров: земли обеих сторон, нажатие передаёт землю или оставляет её хозяину. */
export function PeaceMap({ plots, focus, onToggle }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const ids = plots.map(({ id }) => id).sort().join();
  const whole = useMemo(() => frame(ids.split(',') as RegionId[]), [ids]);
  const [near] = useState(() => widen(frame(focus), whole));
  const { box, zoom, show, wasDrag, handlers } = useZoomBox(svg, whole, near.w < whole.w ? near : whole);
  // сколько единиц карты в пикселе: подписи на любом экране одного размера
  const unit = Math.max(box.w / Math.min(innerWidth - 56, 672), box.h / (innerHeight * 0.44));
  const moved = plots.filter(({ now, then }) => now !== then);
  const marked = [...moved, ...plots.filter((p) => p.wanted)].map(({ id }) => id);
  const seen = plots.filter(({ id }) => {
    const [x, y] = REGIONS[id].pos;
    return x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h;
  });
  const capitals = new Set<RegionId | undefined>(Object.values(CAPITALS));
  return (
    <div className="peace-box">
      <svg ref={svg} className="peace-map" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="group" aria-label="Чьей станет каждая земля" {...handlers}>
        <defs>
          <pattern id="handed" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform={`scale(${unit}) rotate(45)`}>
            <rect width="3" height="8" fill="#fff" fillOpacity="0.55" />
          </pattern>
        </defs>
        <path d={MAP.land} className="abroad" />
        {plots.map(({ id, now, then, wanted }) => (
          <path
            key={id}
            d={MAP.reg[id].d}
            fill={colorOf(then)}
            role="button"
            tabIndex={0}
            aria-pressed={now !== then}
            aria-label={`${REGIONS[id].name}: ${now === then ? `остаётся, ${sideName(now)}` : `${sideName(now)} → ${sideName(then)}`}${wanted ? ', эту землю требуют' : ''}`}
            onClick={() => !wasDrag() && onToggle(id)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onToggle(id);
            }}
          >
            <title>{`${REGIONS[id].name} (${sideName(now)})`}</title>
          </path>
        ))}
        {moved.map(({ id }) => (
          <path key={id} d={MAP.reg[id].d} fill="url(#handed)" className="mark" />
        ))}
        {plots.map(({ id, wanted }) => wanted && <path key={id} d={MAP.reg[id].d} className="mark wanted" />)}
        <path d={MAP.lakes} className="lake" />
        <g fontSize={11 * unit} strokeWidth={3 * unit}>
          {names(seen.map(({ id }) => id), marked, 11 * unit).map(({ id, x, y }) => (
            <text key={id} x={x} y={y}>
              {capitals.has(id) ? '★ ' : ''}
              {REGIONS[id].name}
            </text>
          ))}
        </g>
      </svg>
      <div className="peace-zoom">
        <button type="button" aria-label="Приблизить" disabled={box.w <= whole.w / 11.9} onClick={() => zoom(1 / 1.6)}>
          <Icon name="plus" />
        </button>
        <button type="button" aria-label="Отдалить" disabled={box.w >= whole.w * 0.999} onClick={() => zoom(1.6)}>
          <Icon name="minus" />
        </button>
        <button type="button" aria-label="Показать все земли" onClick={() => show(whole)}>
          <Icon name="fit" />
        </button>
      </div>
    </div>
  );
}
