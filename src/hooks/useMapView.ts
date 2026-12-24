import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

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

/** Запас вокруг экрана (доля его размера): слои нарисованы шире окна, чтобы сдвигать их, не перерисовывая. */
const PAD = 0.4;
/** Запас в целых пикселях, чтобы контуры ложились на экран так же, как без него. */
const padOf = (size: Size) => [Math.round(PAD * size.w), Math.round(PAD * size.h)] as const;
/** Сколько ждать после последнего движения, прежде чем нарисовать слой заново в новом масштабе. */
const SETTLE = 130;

/** Слой карты: что на нём сейчас нарисовано. */
interface Layer {
  el: SVGSVGElement | HTMLElement;
  drawn: View;
  /** Размер окна, под который слой нарисован. */
  size: Size;
}

/** Помещается ли окно `v` размером `size` в то, что нарисовано на слое. */
function covers({ drawn, size: was }: Layer, v: View, size: Size) {
  if (was.w !== size.w) return false;
  const k = drawn.w / was.w;
  const [px, py] = padOf(was).map((p) => p * k);
  return v.x >= drawn.x - px && v.y >= drawn.y - py && v.x + v.w <= drawn.x + drawn.w + px && v.y + (v.w * size.h) / size.w <= drawn.y + was.h * k + py;
}

/** Рисует слой заново для окна `v`. */
function draw(layer: Layer, v: View, size: Size) {
  const { el } = layer;
  const [dx, dy] = padOf(size);
  const k = v.w / size.w;
  layer.drawn = v;
  layer.size = size;
  el.style.transform = '';
  if (el instanceof SVGSVGElement) el.setAttribute('viewBox', `${v.x - dx * k} ${v.y - dy * k} ${v.w + 2 * dx * k} ${(size.h + 2 * dy) * k}`);
  else {
    // слой снега: где у него ноль карты и сколько пикселей в её единице
    el.style.setProperty('--u', String(1 / k));
    el.style.setProperty('--x', `${dx - v.x / k}px`);
    el.style.setProperty('--y', `${dy - v.y / k}px`);
  }
}

/** Двигает готовую картинку слоя: это делает видеокарта, контуры заново не рисуются. */
function shift({ el, drawn }: Layer, v: View, size: Size) {
  const k = v.w / size.w;
  if (v === drawn) el.style.transform = '';
  else if (v.w === drawn.w) {
    // по целым точкам экрана: между ними готовая картинка мылится
    const snap = (units: number) => Math.round((units / k) * devicePixelRatio) / devicePixelRatio;
    el.style.transform = `translate(${snap(drawn.x - v.x)}px, ${snap(drawn.y - v.y)}px)`;
  } else el.style.transform = `translate(${(drawn.x - v.x) / k}px, ${(drawn.y - v.y) / k}px) scale(${drawn.w / v.w})`;
}

/** Кружки войск: на обзорной карте мельче (земель много), при приближении — обычного размера. */
const markerScale = (v: View, size: Size) => (v.w / size.w) * Math.min(1, Math.max(0.55, 1 - ((v.w - 420) / 500) * 0.45));
/** Ширина видимой части карты: 700 и шире — обзор, уже — приближение; шаг 0.05, чтобы не перерисовывать земли зря. */
const lineScale = (v: View) => Math.round(Math.min(1, Math.max(0.3, v.w / 700)) * 20) / 20;

/**
 * Масштаб и перемещение карты: палец, щипок, колесо, кнопки. `focus` — что показать в начале и по кнопке «Вся карта».
 *
 * Карта — стопка слоёв внутри `box`. Слои `[data-layer="land"]` (земли, подсветка, снег) тяжёлые: пока карту двигают,
 * они едут готовой картинкой, а рисуются заново, когда движение кончилось или запас вышел. Слой `[data-layer="marks"]`
 * (кружки, линии) при сдвиге тоже едет картинкой, а при смене масштаба рисуется сразу: размер кружков на экране постоянный.
 * Всё это мимо React: он узнаёт только о толщине линий.
 */
export function useMapView(box: RefObject<HTMLElement | null>, onTap: (target: Element) => void, focus: Box = WORLD) {
  /** На вертикальном экране в Европе начинаем с запада: там Роман. */
  const startingView = (size: Size): View =>
    size.w < size.h && focus === WORLD ? { x: 0, y: 470 - (700 * size.h) / size.w / 2, w: 700 } : fitBox(size, focus);
  const [z, setZ] = useState(1);
  const size = useRef<Size>({ w: 1, h: 1 });
  /** Окно, под которое сделаны слои: от чуть другой высоты (открылась карточка земли) они не меняются. */
  const sheet = useRef<Size>({ w: 1, h: 1 });
  const view = useRef<View | null>(null);
  const layers = useRef(new Map<Element, Layer>());
  const placed = useRef(new WeakMap<Element, number>());
  const frame = useRef(0);
  const settle = useRef(0);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Point; target: Element; moved: boolean } | null>(null);

  /** Показывает слои в текущем окне. `sharp` — нарисовать всё начисто. */
  const paint = (sharp: boolean) => {
    const v = view.current;
    const el = box.current;
    if (!v || !el) return;
    const s = size.current;
    const base = sheet.current;
    const known = layers.current;
    for (const node of el.querySelectorAll<SVGSVGElement | HTMLElement>('[data-layer]')) {
      let layer = known.get(node);
      const marks = node.dataset.layer === 'marks';
      const fresh = !layer;
      if (!layer) known.set(node, (layer = { el: node, drawn: v, size: base }));
      const same = layer.drawn.w === v.w;
      if (fresh || layer.size !== base || !covers(layer, v, s) || (!same && (marks || sharp))) draw(layer, v, base);
      else shift(layer, v, s);
      if (!marks) continue;
      const k = markerScale(v, s);
      node.classList.toggle('near', v.w < 560);
      for (const mark of node.querySelectorAll('[data-at]')) {
        if (placed.current.get(mark) === k) continue;
        placed.current.set(mark, k);
        mark.setAttribute('transform', `translate(${mark.getAttribute('data-at')}) scale(${k})`);
      }
    }
    for (const node of known.keys()) if (!node.isConnected) known.delete(node);
    if (sharp) setZ(lineScale(v));
  };
  const show = (now = false) => {
    clearTimeout(settle.current);
    if (now) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      return paint(true);
    }
    frame.current ||= requestAnimationFrame(() => {
      frame.current = 0;
      paint(false);
    });
    settle.current = window.setTimeout(() => paint(true), SETTLE);
  };

  // React добавил слой или кружок — ставим его на место до показа кадра
  useLayoutEffect(() => paint(false));

  useLayoutEffect(() => {
    const el = box.current!;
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
      if (last?.w === next.w && last.h === next.h) return;
      const v = view.current;
      view.current = clampView(v ? keep(v, last, next) : startingView(next), next);
      size.current = last = next;
      const was = sheet.current;
      if (was.w !== next.w || next.h > was.h || next.h < was.h * 0.6) {
        sheet.current = next;
        const [px, py] = padOf(next);
        const css = { '--left': -px, '--top': -py, '--width': next.w + 2 * px, '--height': next.h + 2 * py };
        for (const [name, value] of Object.entries(css)) el.style.setProperty(name, `${value}px`);
      }
      show(true);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      clearTimeout(settle.current);
    };
  }, [box]);

  /** Сдвиг на (dx, dy) пикселей и масштаб вокруг точки экрана. */
  const transform = (dx: number, dy: number, factor = 1, at?: Point, now = false) => {
    const v = view.current;
    if (!v) return;
    const s = size.current;
    const center = at ?? { x: s.w / 2, y: s.h / 2 };
    const k = v.w / s.w;
    const w = clamp(v.w * factor, MIN_WIDTH, fitWidth(s, WORLD) * 1.15);
    const k2 = w / s.w;
    view.current = clampView({ x: v.x - dx * k + center.x * (k - k2), y: v.y - dy * k + center.y * (k - k2), w }, s);
    show(now);
  };

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      transform(0, 0, e.deltaY > 0 ? 1.15 : 1 / 1.15, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box]);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    const point = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, point);
    if (pointers.current.size === 1) gesture.current = { start: point, target: e.target as Element, moved: false };
    else if (gesture.current) gesture.current.moved = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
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

  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) return;
    const g = gesture.current;
    gesture.current = null;
    if (g && !g.moved && e.type === 'pointerup') onTap(g.target);
  };

  return {
    /** Множитель толщины контуров. */
    z,
    zoomIn: () => transform(0, 0, 1 / 1.4, undefined, true),
    zoomOut: () => transform(0, 0, 1.4, undefined, true),
    fit: () => {
      view.current = clampView(fitBox(size.current, focus), size.current);
      show(true);
    },
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd },
  };
}
