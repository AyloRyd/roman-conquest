import { REGIONS } from '../game/data';
import type { RegionId } from '../game/types';
import type { Post } from './armies';
import { between, type Box, clampView, fitBox, groupScale, labelScale, maxWidth, MIN_WIDTH, moveView, clamp, overviewLabel, overviewScale, penOf, type Point, type Size, type View, wheelFactor, WORLD } from './camera';
import { type Line, Pins } from './pins';
import type { Look } from './sheet';
import { type Op, OUTLINES } from './scene';
import { Snow, SNOW_EVERY } from './snow';
import { getStudio } from './studio';
import { type Frame, Tiles } from './tiles';

/** Что показать на карте. */
export interface Scene {
  ground: Op[];
  lit: Op[];
  /** Ярлыки провинций; null — чистая карта, без войск и линий. */
  posts: Post[] | null;
  /** Метки целых краёв: их видно издалека. */
  groups: Post[];
  /** Нажатие на метку края выбирает страну, а не приближает. */
  pick: boolean;
  routes: Line[];
  orders: Line[];
  snow: boolean;
  /** Земли, на которые можно нажать. */
  active: RegionId[];
}
/** На что навели или нажали: земля или, если есть `lands`, метка целого края. */
type Target = Pick<Post, 'id' | 'lands'>;
/** Сколько пикселей карты закрыто панелью справа и снизу. */
export interface Inset {
  right: number;
  bottom: number;
}

const TAP_SLOP = 8;
/** Сколько масштаб должен постоять, чтобы нарисовать карту начисто. */
const SETTLE = 120;
/** За столько мс проходит две трети пути: масштаб колесом и кнопками, выбег после броска. */
const ZOOM_EASE = 70;
const FLING_EASE = 300;
/** Скорость броска в пикселях за мс: медленнее — палец просто остановился. */
const FLING_MIN = 0.08;
const FLING_MAX = 4;
/** Переход к другому окну: «Вся карта», спрятали панель. Столько же едет сама панель (field.css). */
export const GLIDE = 300;
/** Метки краёв крупнее ярлыков провинций: их мало. */
const GROUP_SIZE = 1.25;
/** Край приближаем с запасом вокруг и сразу настолько, чтобы он раскрылся. */
const MARGIN = 45;
const CLOSER = 1.15;

const smooth = (t: number) => 1 - (1 - t) ** 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/** Контуры земель для нажатий: разбираем по одному, когда понадобятся. */
const shapes = new Map<string, Path2D>();
const shapeOf = (id: string) => {
  let shape = shapes.get(id);
  if (!shape) shapes.set(id, (shape = new Path2D(OUTLINES[id])));
  return shape;
};
let probe: CanvasRenderingContext2D | null = null;

/**
 * Карта на экране: жесты, масштаб и слои. Снизу вверх: земли (плитки), подсветка (плитки), снег, линии и ярлыки.
 * Живёт мимо React: он только говорит, что показать. Один кадр — один вызов `tick`, тяжёлого рисования в нём нет.
 */
export class MapView {
  private studio = getStudio();
  private ground: Tiles;
  private lit: Tiles;
  private snow: Snow;
  /** Следующий кадр снега над неподвижной картой. */
  private flurry = 0;
  private pins: Pins;
  private scene: Scene | null = null;

  /** Весь холст, вместе с тем, что под панелью, и его открытая часть. */
  private full: Size = { w: 0, h: 0 };
  private inset: Inset = { right: 0, bottom: 0 };
  private view: View | null = null;
  private dpr = devicePixelRatio;

  private raf = 0;
  private last = 0;
  private dirty = false;
  private settle = 0;
  /** Масштаб не меняется: можно рисовать начисто. */
  private still = true;

  private corner: Point = { x: 0, y: 0 };
  private pointers = new Map<number, Point>();
  private gesture: { start: Point; moved: boolean } | null = null;
  private trail: { t: number; x: number; y: number }[] = [];
  private aim: { w: number; at: Point | undefined } | null = null;
  private fling: Point | null = null;
  private glide: { from: View; to: View; start: number } | null = null;
  private hover: RegionId | null = null;
  private observer: ResizeObserver;
  private off = new AbortController();
  /** Издалека видны целые края, а не провинции. */
  private far = true;
  /** Карту ещё никто не видел: ширина панели становится известна чуть позже самой карты. */
  private unseen = true;

  constructor(
    private box: HTMLElement,
    private focus: Box,
    /** null — нажали на море или на землю вне игры. */
    private onTap: (id: RegionId | null) => void,
  ) {
    this.ground = new Tiles(box, this.studio, 'ground', true);
    this.lit = new Tiles(box, this.studio, 'lit', false);
    this.snow = new Snow(box, this.redraw);
    this.pins = new Pins(box, this.redraw);
    this.observer = new ResizeObserver(this.measure);
    this.observer.observe(box);
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (e: HTMLElementEventMap[K]) => void, passive = true) =>
      box.addEventListener(type, run, { passive, signal: this.off.signal });
    on('wheel', this.onWheel, false);
    on('pointerdown', this.onDown);
    on('pointermove', this.onMove);
    on('pointerup', this.onUp);
    on('pointercancel', this.onUp);
    on('pointerleave', () => this.setHover(null));
  }

  destroy() {
    this.off.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.raf);
    clearTimeout(this.settle);
    clearTimeout(this.flurry);
    this.raf = -1;
    for (const layer of [this.ground, this.lit, this.snow, this.pins]) layer.destroy();
  }

  set(scene: Scene) {
    this.scene = scene;
    this.ground.setOps(scene.ground);
    this.lit.setOps(scene.lit);
    this.pins.set(scene.posts ?? [], scene.posts ? scene.groups : []);
    if (this.hover && !scene.active.includes(this.hover)) this.hover = null;
    if (this.view) this.paint(performance.now());
    else this.measure();
  }

  /** Панель спрятали или показали: карта стоит на месте, а потом мягко доезжает, если так лучше видно. */
  setInset(inset: Inset) {
    const { right, bottom } = this.inset;
    if (right === inset.right && bottom === inset.bottom) return;
    const was = this.open;
    this.inset = inset;
    if (!this.view) return;
    if (this.unseen) {
      this.view = null;
      return this.measure();
    }
    const held = { ...this.view, w: (this.view.w / was.w) * this.open.w };
    this.view = held;
    this.aim = null;
    this.goTo(clampView(held, this.open));
  }

  /** Открытая часть карты. */
  private get open(): Size {
    return { w: Math.max(this.full.w - this.inset.right, 1), h: Math.max(this.full.h - this.inset.bottom, 1) };
  }

  private measure = () => {
    const r = this.box.getBoundingClientRect();
    // уже 120 карта бывает только на миг, пока экран поворачивается: такой размер сбил бы масштаб
    if (r.width < 120 || !r.height) return;
    const next = { w: r.width, h: r.height };
    if (this.full.w === next.w && this.full.h === next.h && this.dpr === devicePixelRatio && this.view) return;
    const [was, world] = [this.open, overviewScale(this.full)];
    this.full = next;
    const { open } = this;
    if (this.dpr !== devicePixelRatio) {
      this.dpr = devicePixelRatio;
      this.ground.reset();
      this.lit.reset();
    }
    this.pins.resize(next.w, next.h);
    this.snow.resize(next.w, next.h);
    const v = this.view;
    if (!v) {
      // на вертикальном экране в Европе начинаем с запада: там Роман
      const start = open.w < open.h && this.focus === WORLD ? { x: 0, y: 470 - (700 * open.h) / open.w / 2, w: 700 } : fitBox(open, this.focus);
      this.view = clampView(start, open);
      this.wake();
    } else {
      // экран повернули или окно растянули: тот же масштаб и та же середина. Когда меняется только высота, карта стоит на месте
      const k = v.w / was.w;
      const turned = was.w !== open.w;
      this.view = clampView({ x: v.x + (turned ? (k * (was.w - open.w)) / 2 : 0), y: v.y + (turned ? (k * (was.h - open.h)) / 2 : 0), w: k * open.w }, open);
      this.glide = null;
      if (turned || world !== overviewScale(next)) this.stir();
    }
    this.paint(performance.now());
  };

  /* ---------- кадр ---------- */

  private redraw = () => {
    this.dirty = true;
    this.wake();
  };
  private wake() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    this.unseen = false;
    // после простоя считаем, что прошёл обычный кадр
    const dt = now - this.last > 100 ? 16 : Math.max(now - this.last, 1);
    this.last = now;
    const moving = this.animate(now, dt);
    if (this.dirty) this.paint(now);
    else if (this.scene?.snow) this.snowfall(now);
    if (moving) this.wake();
  };

  /** Ведёт начатые движения; false — всё остановилось. */
  private animate(now: number, dt: number) {
    if (this.glide) {
      const { from, to, start } = this.glide;
      const t = Math.min(Math.max(now - start, 0) / GLIDE, 1);
      if (t >= 1) this.glide = null;
      this.move(between(from, to, smooth(t)));
    }
    if (this.aim && this.view) {
      const { w, at } = this.aim;
      const rest = Math.abs(Math.log(w / this.view.w));
      const factor = rest < 0.002 ? w / this.view.w : (w / this.view.w) ** (1 - Math.exp(-dt / ZOOM_EASE));
      if (rest < 0.002) this.aim = null;
      this.move(moveView(this.view, this.open, 0, 0, factor, at));
    }
    if (this.fling && this.view) {
      const { x, y } = this.fling;
      const was = this.view;
      this.move(moveView(was, this.open, x * dt, y * dt));
      const slow = Math.exp(-dt / FLING_EASE);
      // упёрлись в край — дальше по этой оси не едем
      const next = { x: this.view.x === was.x ? 0 : x * slow, y: this.view.y === was.y ? 0 : y * slow };
      this.fling = Math.hypot(next.x, next.y) < 0.015 ? null : next;
    }
    return !!(this.glide || this.aim || this.fling);
  }

  private move(next: View) {
    const zoomed = !this.view || Math.abs(next.w / this.view.w - 1) > 1e-9;
    this.view = next;
    if (zoomed) this.stir();
    this.redraw();
  }
  /** Масштаб меняется: пока он не постоит, тянем готовые картинки. */
  private stir() {
    this.still = false;
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      this.still = true;
      this.redraw();
    }, SETTLE);
  }

  private frame(): Frame {
    const v = this.view!;
    const { open } = this;
    const scale = open.w / v.w;
    // по целым точкам экрана: между ними готовая картинка мылится
    const snap = (px: number) => (this.still ? Math.round(px * devicePixelRatio) / devicePixelRatio : px);
    return { view: v, size: this.full, scale, pen: penOf(scale, this.full), left: snap(v.x * scale), top: snap(v.y * scale) };
  }

  // толщина линий и ярлыки считаются от всего холста: спрятали панель — они не меняются
  private sizeAt = (scale: number) => labelScale(scale, this.full);

  /** Ярлыки краёв и провинций в этом кадре. */
  private looks({ scale }: Frame): { far: boolean; groups: Look; lands: Look } {
    const base = { nameSize: overviewLabel(this.full), still: this.still };
    const large = (at: number) => this.sizeAt(at) * GROUP_SIZE;
    return {
      far: this.far,
      groups: { ...base, size: large(scale), sizeAt: large },
      lands: { ...base, size: this.sizeAt(scale), sizeAt: this.sizeAt },
    };
  }

  private paint(now: number) {
    const { scene } = this;
    if (!scene || !this.view) return;
    this.dirty = false;
    const frame = this.frame();
    const world = overviewScale(this.full);
    const overview = { scale: world, pen: penOf(world, this.full) };
    this.ground.show(frame, this.still, overview);
    this.lit.show(frame, this.still, overview);
    this.pump();
    const calm = this.still && !this.busy;
    // раскрылись чуть позже, чем сворачиваемся: на самой границе метки не мигают
    const split = groupScale(this.full);
    this.far = frame.scale < split * (this.far ? 1 : 0.94);
    const hover = calm && this.hover ? shapeOf(this.hover) : null;
    const { routes, orders } = scene;
    if (this.pins.draw(frame, now, { ...this.looks(frame), split, routes, orders, hover, jump: reduced.matches })) this.redraw();
    this.snowfall(now, frame);
  }

  private snowfall(now: number, frame = this.frame()) {
    if (!this.scene?.snow) this.snow.canvas.hidden = true;
    else if (this.snow.draw(frame, now) && this.snow.falling) {
      clearTimeout(this.flurry);
      this.flurry = window.setTimeout(() => this.wake(), SNOW_EVERY - 8);
    }
  }

  /** Отдаёт фоновому потоку следующие плитки: сначала то, что на виду. */
  private pump = () => {
    if (this.off.signal.aborted) return;
    while (this.studio.free) {
      const [ground, lit] = [this.ground.urgency, this.lit.urgency];
      if (ground === Infinity && lit === Infinity) return;
      // подсветка — ответ на нажатие, она вперёд
      (lit - 5000 <= ground ? this.lit : this.ground).order(this.pump);
    }
  };

  /* ---------- жесты ---------- */

  /** Палец на карте или карта сама ещё едет. */
  private get busy() {
    return !!(this.gesture?.moved || this.glide || this.aim || this.fling);
  }
  private stop() {
    this.aim = this.fling = null;
    if (this.glide && this.view) this.view = clampView(this.view, this.open);
    this.glide = null;
  }
  /** Точка окна карты. Где карта на странице, узнаём в начале жеста: посреди него она не сдвинется. */
  private at = (e: { clientX: number; clientY: number }): Point => {
    if (!this.pointers.size) this.corner = this.box.getBoundingClientRect();
    return { x: e.clientX - this.corner.x, y: e.clientY - this.corner.y };
  };

  private goTo(to: View) {
    this.aim = this.fling = null;
    if (reduced.matches) return this.move(to);
    this.glide = { from: this.view!, to, start: performance.now() };
    this.redraw();
  }
  private zoomTo(factor: number, at?: Point) {
    if (!this.view) return;
    this.fling = null;
    if (this.glide) this.stop();
    this.aim = { w: clamp((this.aim?.w ?? this.view.w) * factor, MIN_WIDTH, maxWidth(this.open)), at };
    if (reduced.matches) {
      this.move(moveView(this.view, this.open, 0, 0, this.aim.w / this.view.w, at));
      this.aim = null;
    }
    this.wake();
  }
  zoomIn = () => this.zoomTo(1 / 1.4);
  zoomOut = () => this.zoomTo(1.4);
  fit = () => this.view && this.goTo(clampView(fitBox(this.open, this.focus), this.open));

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.deltaY) this.zoomTo(wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey), this.at(e));
  };

  private onDown = (e: PointerEvent) => {
    const point = { x: e.clientX, y: e.clientY };
    this.at(e);
    this.pointers.set(e.pointerId, point);
    // палец ловит карту на ходу: это остановка, а не нажатие на землю
    const caught = !!this.fling;
    if (this.pointers.size === 1) this.gesture = { start: point, moved: caught };
    else if (this.gesture) this.gesture.moved = true;
    this.stop();
    this.trail = [];
    this.box.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    const g = this.gesture;
    if (!prev || !g || !this.view) {
      if (e.pointerType === 'mouse' && !e.buttons) this.setHover(this.under(this.at(e), 0));
      return;
    }
    const cur = { x: e.clientX, y: e.clientY };
    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    this.pointers.set(e.pointerId, cur);
    if (other) {
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(cur.x - other.x, cur.y - other.y);
      const middle = this.at({ clientX: (cur.x + other.x) / 2, clientY: (cur.y + other.y) / 2 });
      this.move(moveView(this.view, this.open, (cur.x - prev.x) / 2, (cur.y - prev.y) / 2, before / Math.max(after, 1), middle));
      return;
    }
    if (!g.moved && Math.hypot(cur.x - g.start.x, cur.y - g.start.y) > TAP_SLOP) g.moved = true;
    if (!g.moved) return;
    this.trail = [...this.trail.filter((p) => e.timeStamp - p.t < 100), { t: e.timeStamp, ...cur }];
    this.move(moveView(this.view, this.open, cur.x - prev.x, cur.y - prev.y));
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size) {
      // после щипка остался один палец: разгон считаем заново
      this.trail = [];
      return;
    }
    const g = this.gesture;
    this.gesture = null;
    if (!g) return;
    if (g.moved) this.throwMap(e.timeStamp);
    else if (e.type === 'pointerup') this.tap(this.under(this.at(e), e.pointerType === 'mouse' ? 3 : 8));
    this.redraw();
  };

  /** Карту бросили на ходу: она ещё немного едет. */
  private throwMap(now: number) {
    const [first, last] = [this.trail[0], this.trail.at(-1)];
    if (!first || !last || now - last.t > 50 || last.t - first.t < 10 || reduced.matches) return;
    const time = last.t - first.t;
    const v = { x: (last.x - first.x) / time, y: (last.y - first.y) / time };
    const speed = Math.hypot(v.x, v.y);
    if (speed < FLING_MIN) return;
    const k = Math.min(1, FLING_MAX / speed);
    this.fling = { x: v.x * k, y: v.y * k };
  }

  /** Нажали на землю или на метку края: край приближаем, и он раскрывается на провинции. */
  private tap(target: Target | null) {
    if (target?.lands && !this.scene?.pick) this.closeUp(target.lands);
    else this.onTap(target?.id ?? null);
  }
  private closeUp(lands: RegionId[]) {
    const { open } = this;
    const spots = lands.map((id) => REGIONS[id].pos);
    const [xs, ys] = [0, 1].map((axis) => spots.map((pos) => pos[axis]));
    const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
    const to = fitBox(open, { x, y, w: Math.max(...xs) + MARGIN - x, h: Math.max(...ys) + MARGIN - y });
    // большой край целиком не раскроется: показываем его середину
    const w = Math.min(to.w, open.w / (groupScale(this.full) * CLOSER));
    const h = (w * open.h) / open.w;
    this.goTo(clampView({ x: to.x + (to.w - w) / 2, y: to.y + ((to.w * open.h) / open.w - h) / 2, w }, open));
  }

  private setHover(target: Target | null) {
    this.box.style.cursor = target ? 'pointer' : '';
    const id = target && !target.lands ? target.id : null;
    if (this.hover === id) return;
    this.hover = id;
    this.redraw();
  }

  /** Что в этой точке окна: сначала ярлык, потом сама земля, потом ярлык рядом. В метку края попасть легче: она одна на всю страну. */
  private under(p: Point, slack: number): Target | null {
    const { scene } = this;
    if (!scene?.posts || !this.view) return null;
    const frame = this.frame();
    const looks = this.looks(frame);
    const label = this.pins.hit(p.x, p.y, frame, looks, looks.far ? slack : 0);
    if (label) return label;
    const [x, y] = [(p.x + frame.left) / frame.scale, (p.y + frame.top) / frame.scale];
    probe ??= document.createElement('canvas').getContext('2d')!;
    const { bounds } = this.studio;
    for (const id of scene.active) {
      const b = bounds?.[id];
      if (b && (x < b[0] || y < b[1] || x > b[2] || y > b[3])) continue;
      if (probe.isPointInPath(shapeOf(id), x, y)) return { id };
    }
    return slack ? this.pins.hit(p.x, p.y, frame, looks, slack) : null;
  }
}
