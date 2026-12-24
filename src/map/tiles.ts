import { LIMITS, type Size, type View } from './camera';
import type { Bounds, Sheet } from './painter';
import type { Op } from './scene';
import type { LayerName, Picture, Studio } from './studio';

/** Сторона плитки в точках экрана. На плотных экранах плитки крупнее: их меньше, и видеокарте с ними легче. */
const SMALL = 512;
const LARGE = 1024;
/** Запас вокруг окна, где плитки готовим заранее, и где уже выбрасываем (доли размера окна). */
const AHEAD = 0.35;
const AHEAD_ROUGH = 0.12;
const KEEP = 0.9;
/** Во сколько раз можно растянуть или сжать готовую картинку, пока масштаб ещё меняется. */
const STRETCH = 1.6;
/** Столько же длится смена цвета земли. */
const FADE = 350;

interface Tile {
  i: number;
  j: number;
  el: HTMLCanvasElement | null;
  /** Ждёт художника. */
  asked: boolean;
  /** Нарисовано прежнее состояние партии. */
  stale: boolean;
}

/** Вся карта в одном масштабе, нарезанная на плитки. */
interface Level {
  root: HTMLDivElement;
  /** Пикселей экрана в единице карты. */
  scale: number;
  pen: number;
  /** Точек картинки в пикселе экрана. Пока масштаб меняется, хватает половины: в движении разницы не видно. */
  density: number;
  /** Сторона плитки в точках картинки. */
  size: number;
  tiles: Map<string, Tile>;
  /** Держим все плитки сразу: это мелкая карта под остальными. */
  whole: boolean;
}

/** Что показать в этом кадре. */
export interface Frame {
  view: View;
  /** Размер всего холста вместе с тем, что под панелью. */
  size: Size;
  /** Пикселей в единице карты. */
  scale: number;
  pen: number;
  /** Сдвиг карты в пикселях, уже по целым точкам экрана. */
  left: number;
  top: number;
}

const near = (a: number, b: number) => Math.abs(a / b - 1) < 1e-6;
/** Перо чуть другой толщины глазом не отличить: ради него плитки не перерисовываем. */
const samePen = (a: number, b: number) => Math.abs(a / b - 1) < 0.02;

/** Слой карты из готовых плиток. Двигает его видеокарта, а рисует фоновый поток: ни сдвиг, ни масштаб его не ждут. */
export class Tiles {
  private base: Level | null = null;
  private now: Level | null = null;
  private next: Level | null = null;
  private ops: Op[] = [];
  private marks: string[] = [];
  private el = document.createElement('div');
  private frame: Frame | null = null;

  /** `solid` — непрозрачный слой: под ним лежит вся карта в мелком масштабе, чтобы нигде не было пусто. */
  constructor(
    host: HTMLElement,
    private studio: Studio,
    private layer: LayerName,
    private solid: boolean,
  ) {
    this.el.className = 'tiles';
    host.append(this.el);
  }

  setOps(ops: Op[]) {
    const marks = ops.map((op) => JSON.stringify(op));
    const [was, now] = [new Set(this.marks), new Set(marks)];
    if (marks.length === this.marks.length && marks.every((mark, i) => mark === this.marks[i])) return;
    // перерисуем только плитки, где что-то поменялось
    const changed = [...this.ops.filter((_, i) => !now.has(this.marks[i])), ...ops.filter((_, i) => !was.has(marks[i]))];
    this.ops = ops;
    this.marks = marks;
    this.studio.setOps(this.layer, ops);
    for (const level of [this.base, this.now, this.next])
      for (const tile of level?.tiles.values() ?? []) if (changed.some((op) => this.touches(level!, tile, op))) tile.stale = true;
  }

  private boundsOf = (op: Op): Bounds[] | null => (op.paths.length && this.studio.bounds ? op.paths.map((name) => this.studio.bounds![name]) : null);
  /** Есть ли на плитке хоть часть этих контуров. */
  private touches({ scale, pen, size, density }: Level, { i, j }: Tile, op: Op) {
    const boxes = this.boundsOf(op);
    if (!boxes) return true;
    const side = size / density / scale;
    const line = op.stroke ? Math.max(1.1, ((op.width ?? 1) * pen) / scale) : 0;
    return boxes.some(([left, top, right, bottom]) => right + line > i * side && left - line < (i + 1) * side && bottom + line > j * side && top - line < (j + 1) * side);
  }

  private open(scale: number, pen: number, { rough = false, whole = false } = {}): Level {
    const root = document.createElement('div');
    root.className = 'level';
    this.el.append(root);
    const density = rough ? Math.max(1, devicePixelRatio / 2) : devicePixelRatio;
    return { root, scale, pen, density, size: devicePixelRatio >= 1.5 && !rough ? LARGE : SMALL, tiles: new Map(), whole };
  }
  private close(level: Level | null) {
    level?.root.remove();
    level?.tiles.clear();
  }

  /** Плитки, которые закрывают окно с запасом `extra`. */
  private range({ scale, size: tile, density }: Level, { size, scale: s, left, top }: Frame, extra: number) {
    const side = (tile / density) * (s / scale);
    const [ex, ey] = [size.w * extra, size.h * extra];
    return { i0: Math.floor((left - ex) / side), i1: Math.ceil((left + size.w + ex) / side) - 1, j0: Math.floor((top - ey) / side), j1: Math.ceil((top + size.h + ey) / side) - 1 };
  }
  private *visible(level: Level, frame: Frame) {
    const { i0, i1, j0, j1 } = this.range(level, frame, 0);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) yield level.tiles.get(`${i},${j}`);
  }
  private ready = (level: Level, frame: Frame) => [...this.visible(level, frame)].every((tile) => tile && !tile.stale && !tile.asked);

  /** Заводит недостающие плитки и убирает далёкие. */
  private stock(level: Level, frame: Frame) {
    const side = level.size / level.density / level.scale;
    const need = level.whole
      ? {
          i0: Math.floor(Math.min(LIMITS.left, frame.view.x) / side),
          i1: Math.ceil(Math.max(LIMITS.right, frame.view.x + frame.size.w / frame.scale) / side) - 1,
          j0: Math.floor(Math.min(LIMITS.top, frame.view.y) / side),
          j1: Math.ceil(Math.max(LIMITS.bottom, frame.view.y + frame.size.h / frame.scale) / side) - 1,
        }
      : this.range(level, frame, level.density < devicePixelRatio ? AHEAD_ROUGH : AHEAD);
    for (let i = need.i0; i <= need.i1; i++)
      for (let j = need.j0; j <= need.j1; j++) {
        const key = `${i},${j}`;
        if (level.tiles.has(key)) continue;
        const tile: Tile = { i, j, el: null, asked: false, stale: true };
        // на прозрачном слое пустые плитки не нужны
        if (!this.solid && !this.ops.some((op) => this.touches(level, tile, op))) tile.stale = false;
        level.tiles.set(key, tile);
      }
    if (level.whole) return;
    const keep = this.range(level, frame, KEEP);
    for (const [key, { i, j, el }] of level.tiles)
      if (i < keep.i0 || i > keep.i1 || j < keep.j0 || j > keep.j1) {
        el?.remove();
        level.tiles.delete(key);
      }
  }

  private place({ root, scale }: Level, { scale: s, left, top }: Frame) {
    root.style.transform = near(s, scale) ? `translate(${-left}px, ${-top}px)` : `translate(${-left}px, ${-top}px) scale(${s / scale})`;
  }

  /** Все плитки заново: сменилась плотность экрана. */
  reset() {
    for (const level of [this.base, this.now, this.next]) this.close(level);
    this.base = this.now = this.next = null;
  }

  /** Показывает слой в окне `frame`. `still` — масштаб больше не меняется, пора рисовать начисто; `overview` — вид всей карты. */
  show(frame: Frame, still: boolean, overview: { scale: number; pen: number }) {
    this.frame = frame;
    const { scale, pen } = frame;
    if (this.solid && (!this.base || (still && !near(this.base.scale, overview.scale)))) {
      // пока новая мелкая карта рисуется, на экране остаётся прежняя
      if (this.base && !this.now) {
        this.now = this.base;
        this.now.whole = false;
      } else this.close(this.base);
      this.base = this.open(overview.scale, overview.pen, { whole: true });
      this.el.prepend(this.base.root);
    }
    if (this.fits(this.now)) {
      this.close(this.next);
      this.next = null;
    } else if (!this.fits(this.base) && !this.fits(this.next)) {
      const shown = (this.now ?? this.base)?.scale ?? 0;
      const far = Math.max(shown / scale, scale / shown) > STRETCH;
      // пока масштаб меняется, картинку только растягиваем; новую готовим, если старая совсем не подходит
      if (still || (far && !this.next)) {
        this.close(this.next);
        this.next = this.open(scale, pen, { rough: !still });
        // почти прозрачный, а не спрятанный: плитки уходят видеокарте по одной, а не все разом в миг показа
        this.next.root.style.opacity = '0.001';
      }
    }
    for (const level of [this.base, this.now, this.next]) {
      if (!level) continue;
      this.place(level, frame);
      this.stock(level, frame);
    }
    this.swap();
  }
  private fits(level: Level | null) {
    return !!level && !!this.frame && near(level.scale, this.frame.scale) && samePen(level.pen, this.frame.pen) && level.density === devicePixelRatio;
  }

  /** Новый масштаб показываем разом, когда готовы все видимые плитки. */
  private swap() {
    if (!this.frame) return;
    if (this.base && this.fits(this.base) && this.ready(this.base, this.frame)) {
      this.close(this.now);
      this.close(this.next);
      this.now = this.next = null;
    }
    if (!this.next || !this.ready(this.next, this.frame)) return;
    this.close(this.now);
    this.now = this.next;
    this.now.root.style.opacity = '';
    this.next = null;
  }

  /** Самая нужная плитка: сначала видимые и ближние к середине, потом запас, потом мелкая карта под ними. Чем меньше число, тем срочнее. */
  private wanted(): { level: Level; tile: Tile; rank: number } | null {
    const { frame } = this;
    if (!frame) return null;
    let best: { level: Level; tile: Tile; rank: number } | null = null;
    for (const level of [this.next, this.now, this.base]) {
      if (!level) continue;
      const side = (level.size / level.density) * (frame.scale / level.scale);
      for (const tile of level.tiles.values()) {
        if (!tile.stale || tile.asked) continue;
        const dx = Math.abs((tile.i + 0.5) * side - frame.left - frame.size.w / 2) - side / 2;
        const dy = Math.abs((tile.j + 0.5) * side - frame.top - frame.size.h / 2) - side / 2;
        const inside = dx < frame.size.w / 2 && dy < frame.size.h / 2;
        const rank = Math.hypot(dx, dy) + (inside ? 0 : 1e4) + (level === this.base && this.now ? 1e5 : 0);
        if (!best || rank < best.rank) best = { level, tile, rank };
      }
    }
    return best;
  }
  /** Насколько срочно слою нужна плитка; Infinity — всё готово. */
  get urgency() {
    return this.wanted()?.rank ?? Infinity;
  }

  /** Отдаёт художнику одну плитку. */
  order(done: () => void) {
    const best = this.wanted();
    if (!best) return;
    const { level, tile } = best;
    const { scale, pen, density, size } = level;
    tile.asked = true;
    tile.stale = false;
    const side = size / density / scale;
    const empty = !this.solid && !this.ops.some((op) => this.touches(level, tile, op));
    const finish = (picture: Picture | null) => {
      tile.asked = false;
      if (level.tiles.get(`${tile.i},${tile.j}`) === tile) this.hang(level, tile, picture);
      else if (picture && !(picture instanceof HTMLCanvasElement)) picture.close();
      this.swap();
      done();
    };
    if (empty) return finish(null);
    const sheet: Sheet = { x: tile.i * side, y: tile.j * side, scale: scale * density, pen: pen * density, size };
    this.studio.paint(this.layer, sheet, finish);
  }

  /** Вешает готовую плитку на место. */
  private hang({ root, size, density }: Level, tile: Tile, picture: Picture | null) {
    const old = tile.el;
    tile.el = null;
    if (!picture) return old?.remove();
    let el: HTMLCanvasElement;
    if (picture instanceof HTMLCanvasElement) el = picture;
    else {
      el = document.createElement('canvas');
      el.width = el.height = size;
      el.getContext('bitmaprenderer', { alpha: !this.solid })!.transferFromImageBitmap(picture);
    }
    const side = size / density;
    el.style.cssText = `left:${tile.i * side}px;top:${tile.j * side}px;width:${side}px;height:${side}px`;
    root.append(el);
    tile.el = el;
    if (!old) return;
    if (!this.solid) return old.remove();
    // земля сменила хозяина: новый цвет проступает поверх старого
    el.classList.add('fresh');
    setTimeout(() => old.remove(), FADE);
  }

  destroy() {
    this.reset();
    this.el.remove();
  }
}
