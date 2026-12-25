import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { type Box, clamp, type Point, wheelFactor } from '../map/camera';

/** Во сколько раз можно приблизить небольшую карту. */
const CLOSEST = 12;
/** Палец или мышь сдвинулись дальше этого — карту тянут, а не нажимают. */
const SLOP = 6;

/** Карта в SVG, которую двигают, крутят колесом и щиплют. `whole` — самый дальний вид, `start` — с чего начинаем. */
export function useZoomBox(svg: RefObject<SVGSVGElement | null>, whole: Box, start: Box) {
  const [box, setBox] = useState(start);
  const pointers = useRef(new Map<number, Point>());
  const dragged = useRef(false);

  const fit = (next: Box): Box => {
    const w = clamp(next.w, whole.w / CLOSEST, whole.w);
    const h = (w * whole.h) / whole.w;
    return { w, h, x: clamp(next.x, whole.x, whole.x + whole.w - w), y: clamp(next.y, whole.y, whole.y + whole.h - h) };
  };
  /** factor > 1 — отдалить; точка `at` в долях окна остаётся на месте. */
  const zoom = (factor: number, at: Point = { x: 0.5, y: 0.5 }, shift: Point = { x: 0, y: 0 }) =>
    setBox((b) => {
      const w = clamp(b.w * factor, whole.w / CLOSEST, whole.w);
      const h = (w * whole.h) / whole.w;
      return fit({ x: b.x + at.x * (b.w - w) - shift.x * b.w, y: b.y + at.y * (b.h - h) - shift.y * b.h, w, h });
    });
  /** Точка экрана в долях самой карты: по бокам у SVG бывают поля. */
  const share = (p: Point): Point => {
    const { left, top, width, height } = svg.current!.getBoundingClientRect();
    const k = Math.min(width / whole.w, height / whole.h);
    return { x: (p.x - left - (width - whole.w * k) / 2) / (whole.w * k), y: (p.y - top - (height - whole.h * k) / 2) / (whole.h * k) };
  };

  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (e) => {
      e.preventDefault();
      if (e.deltaY) zoom(wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey), share({ x: e.clientX, y: e.clientY }));
    };
  });
  // React слушает колесо пассивно, а нам надо остановить прокрутку письма
  useEffect(() => {
    const el = svg.current!;
    const listen = (e: WheelEvent) => wheel.current(e);
    el.addEventListener('wheel', listen, { passive: false });
    return () => el.removeEventListener('wheel', listen);
  }, [svg]);

  const release = (e: PointerEvent) => void pointers.current.delete(e.pointerId);
  return {
    box,
    zoom,
    show: (next: Box) => setBox(fit(next)),
    /** Нажатие закончило сдвиг карты — это не выбор земли. */
    wasDrag: () => dragged.current,
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        if (!pointers.current.size) dragged.current = false;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      onPointerMove: (e: PointerEvent) => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev) return;
        const cur = { x: e.clientX, y: e.clientY };
        const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
        if (!dragged.current) {
          if (!other && Math.hypot(cur.x - prev.x, cur.y - prev.y) < SLOP) return;
          dragged.current = true;
        }
        // захват только во время сдвига: иначе обычное нажатие не дойдёт до земли
        svg.current!.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, cur);
        const [a, b] = [share(prev), share(cur)];
        if (!other) return zoom(1, undefined, { x: b.x - a.x, y: b.y - a.y });
        const o = share(other);
        const spread = (p: Point) => Math.hypot(p.x - o.x, p.y - o.y) || 0.01;
        zoom(spread(a) / spread(b), { x: (a.x + o.x) / 2, y: (a.y + o.y) / 2 }, { x: (b.x - a.x) / 2, y: (b.y - a.y) / 2 });
      },
      onPointerUp: release,
      onPointerCancel: release,
    },
  };
}
