import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

interface View {
  x: number;
  y: number;
  w: number;
}
interface Size {
  w: number;
  h: number;
}
interface Point {
  x: number;
  y: number;
}

type Box = { x: number; y: number; w: number; h: number };
const MIN_WIDTH = 260;
const TAP_SLOP = 8;

const fitWidth = (size: Size, box: Box) => Math.max(box.w, (box.h * size.w) / size.h);
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// карта двигается чуть дальше Европы — до Аравии и Персидского залива
const WORLD: Box = { x: 20, y: 80, w: 960, h: 960 };

function clampView(v: View, size: Size): View {
  const w = clamp(v.w, MIN_WIDTH, fitWidth(size, WORLD) * 1.15);
  const h = (w * size.h) / size.w;
  // если карта целиком влезает в экран, держим её по центру
  const axis = (pos: number, len: number, min: number, max: number) =>
    len > max - min ? (min + max - len) / 2 : clamp(pos, min, max - len);
  return { x: axis(v.x, w, -150, 1300), y: axis(v.y, h, -150, 1200), w };
}

function fitBox(size: Size, box: Box): View {
  const w = fitWidth(size, box);
  return { x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - (w * size.h) / size.w / 2, w };
}

/** Масштаб и перемещение карты: палец, щипок, колесо, кнопки. `focus` — что показать в начале и по кнопке «Вся карта». */
export function useMapView(svg: RefObject<SVGSVGElement | null>, onTap: (target: Element) => void, focus: Box = WORLD) {
  /** На вертикальном экране в Европе начинаем с запада: там Роман. */
  const startingView = (size: Size): View =>
    size.w < size.h && focus === WORLD ? { x: 0, y: 470 - (700 * size.h) / size.w / 2, w: 700 } : fitBox(size, focus);
  const [size, setSize] = useState<Size>({ w: 1, h: 1 });
  const [view, setView] = useState<View | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; target: Element; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = svg.current!;
    let last: Size | null = null;
    /** Экран повернули или окно растянули: тот же масштаб и та же середина. Когда меняется только высота, карта стоит на месте. */
    const keep = (v: View, prev: Size | null, next: Size): View => {
      if (!prev || prev.w === next.w) return v;
      const k = v.w / prev.w;
      return { x: v.x + (k * (prev.w - next.w)) / 2, y: v.y + (k * (prev.h - next.h)) / 2, w: k * next.w };
    };
    const measure = () => {
      const r = el.getBoundingClientRect();
      // уже 120 карта бывает только на миг, пока экран поворачивается: такой размер сбил бы масштаб
      if (r.width < 120 || !r.height) return;
      const next = { w: r.width, h: r.height };
      const prev = last;
      last = next;
      setSize(next);
      setView((v) => clampView(v ? keep(v, prev, next) : startingView(next), next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [svg]);

  /** Сдвиг на (dx, dy) пикселей и масштаб вокруг точки экрана. */
  const transform = useCallback(
    (dx: number, dy: number, factor = 1, at?: Point) =>
      setView((v) => {
        if (!v) return v;
        const center = at ?? { x: size.w / 2, y: size.h / 2 };
        const k = v.w / size.w;
        const w = clamp(v.w * factor, MIN_WIDTH, fitWidth(size, WORLD) * 1.15);
        const k2 = w / size.w;
        return clampView({ x: v.x - dx * k + center.x * (k - k2), y: v.y - dy * k + center.y * (k - k2), w }, size);
      }),
    [size],
  );

  useEffect(() => {
    const el = svg.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      transform(0, 0, e.deltaY > 0 ? 1.15 : 1 / 1.15, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [svg, transform]);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const point = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, point);
    if (pointers.current.size === 1) gesture.current = { start: point, target: e.target as Element, moved: false };
    else if (gesture.current) gesture.current.moved = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!prev || !g) return;
    const cur = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, cur);
    if (other) {
      const r = e.currentTarget.getBoundingClientRect();
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(cur.x - other.x, cur.y - other.y);
      const middle = { x: (cur.x + other.x) / 2 - r.left, y: (cur.y + other.y) / 2 - r.top };
      transform((cur.x - prev.x) / 2, (cur.y - prev.y) / 2, before / Math.max(after, 1), middle);
      return;
    }
    if (!g.moved && Math.hypot(cur.x - g.start.x, cur.y - g.start.y) > TAP_SLOP) g.moved = true;
    if (g.moved) transform(cur.x - prev.x, cur.y - prev.y);
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) return;
    const g = gesture.current;
    gesture.current = null;
    if (g && !g.moved && e.type === 'pointerup') onTap(g.target);
  };

  const v = view ?? { x: 0, y: 0, w: 1000 };
  return {
    viewBox: `${v.x} ${v.y} ${v.w} ${(v.w * size.h) / size.w}`,
    /** Сколько единиц карты в одном пикселе экрана. */
    unit: v.w / size.w,
    zoomIn: () => transform(0, 0, 1 / 1.4),
    zoomOut: () => transform(0, 0, 1.4),
    fit: () => setView(clampView(fitBox(size, focus), size)),
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd },
  };
}
