import type { Op } from './scene';

/** Границы контура: левый, верхний, правый и нижний край в единицах карты. */
export type Bounds = [number, number, number, number];
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Плитка карты: левый верхний угол в единицах карты, точек экрана в единице, толщина пера и сторона в точках экрана. */
export interface Sheet {
  x: number;
  y: number;
  scale: number;
  pen: number;
  size: number;
}

export const makeCanvas = (w: number, h: number): OffscreenCanvas | HTMLCanvasElement =>
  typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);

const NOWHERE: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
const wider = (a: Bounds, x: number, y: number): Bounds => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)];

/** Кусок контура: чтобы обводить только то, что попало на плитку. */
interface Piece {
  path: Path2D;
  bounds: Bounds;
}
interface Outline {
  whole: Path2D;
  bounds: Bounds;
  pieces: Piece[];
}
/** Точек в куске. */
const PIECE = 60;

/** Разбирает контур «M x,y L x,y … Z». `solid` — длинные линии можно резать; у пунктира от этого сбился бы шаг. */
function parse(d: string, solid: boolean): Outline {
  const pieces: Piece[] = [];
  let bounds = NOWHERE;
  for (const part of d.split('M')) {
    if (!part) continue;
    const n = part.match(/-?[\d.]+/g)!.map(Number);
    if (part.endsWith('Z')) n.push(n[0], n[1]);
    const step = solid ? PIECE * 2 : n.length;
    for (let from = 0; from < n.length - 2 || !from; from += step) {
      const path = new Path2D();
      let box = NOWHERE;
      for (let i = from; i <= Math.min(from + step, n.length - 2); i += 2) {
        path.lineTo(n[i], n[i + 1]);
        box = wider(box, n[i], n[i + 1]);
      }
      pieces.push({ path, bounds: box });
      bounds = wider(wider(bounds, box[0], box[1]), box[2], box[3]);
    }
  }
  return { whole: new Path2D(d), bounds, pieces };
}

/** Весь мир одним листом: вместе с контуром суши (evenodd) остаётся море. */
const EVERYWHERE = 'M-9000,-9000L9000,-9000L9000,9000L-9000,9000Z';
/** Щели между землями не шире этого, в единицах карты; граница той же ширины их закрывает сама. */
const CRACK = 1.1;

/** Рисует плитки карты. Работает в фоновом потоке, а где его нет — прямо на странице. */
export class Painter {
  private outlines = new Map<string, Outline>();
  private sea: Path2D;
  readonly bounds: Record<string, Bounds> = {};
  private patterns = new Map<string, CanvasPattern>();
  private patternScale = 0;

  constructor(outlines: Record<string, string>) {
    for (const [name, d] of Object.entries(outlines)) {
      const outline = parse(d, !name.startsWith('in:'));
      this.outlines.set(name, outline);
      this.bounds[name] = outline.bounds;
    }
    this.sea = new Path2D(EVERYWHERE + outlines.land);
  }

  /** Узор, привязанный к карте: клетка рисуется сразу в нужном масштабе, поэтому не мылится. */
  private pattern(ctx: Context, name: 'sea' | 'hatch', scale: number) {
    if (this.patternScale !== scale) this.patterns.clear();
    this.patternScale = scale;
    let pattern = this.patterns.get(name);
    if (pattern) return pattern;
    const unit = name === 'sea' ? 40 : 9;
    const side = Math.max(4, Math.ceil(unit * scale));
    const cell = makeCanvas(side, side);
    const g = cell.getContext('2d') as Context;
    g.scale(side / unit, side / unit);
    if (name === 'sea') {
      g.fillStyle = '#a9cbe0';
      g.fillRect(0, 0, 40, 40);
      g.strokeStyle = '#93b9d1';
      g.lineWidth = 2;
      g.stroke(new Path2D('M4 22q6-5 12 0t12 0'));
    } else {
      g.fillStyle = 'rgba(0,0,0,.16)';
      g.fillRect(0, 0, 3, 9);
    }
    pattern = ctx.createPattern(cell, 'repeat')!;
    pattern.setTransform(new DOMMatrix().rotate(name === 'hatch' ? 45 : 0).scale(unit / side));
    this.patterns.set(name, pattern);
    return pattern;
  }

  paint(ctx: Context, ops: Op[], { x, y, scale, pen, size }: Sheet) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    const span = size / scale;
    const seen = ([left, top, right, bottom]: Bounds, by: number) => right + by > x && left - by < x + span && bottom + by > y && top - by < y + span;
    for (const op of ops) {
      // под толстой границей щелей и так не видно
      if (op.crack && CRACK * scale < 2.2 * pen) continue;
      const style = op.fill === 'sea' || op.fill === 'hatch' ? this.pattern(ctx, op.fill, scale) : op.fill;
      if (style) ctx.fillStyle = style;
      ctx.globalAlpha = op.alpha ?? 1;
      if (op.fill === 'sea') ctx.fill(this.sea, 'evenodd');
      // тоньше точки экрана линия только бледнеет, а щели между землями снова становятся видны
      const width = op.crack ? CRACK : Math.max((op.width ?? 1) * pen, 0.75) / scale;
      const near = op.paths.map((name) => this.outlines.get(name)!).filter((outline) => seen(outline.bounds, width));
      if (op.fill) for (const { whole } of near) ctx.fill(whole);
      if (!op.stroke) continue;
      ctx.strokeStyle = op.stroke;
      ctx.lineWidth = width;
      ctx.setLineDash(op.dash ? op.dash.map((v) => (v * pen) / scale) : []);
      ctx.lineJoin = op.crack ? 'bevel' : 'round';
      // куски линии стыкуются круглыми концами
      ctx.lineCap = op.crack || op.dash ? 'butt' : 'round';
      for (const { pieces } of near) for (const { path, bounds } of pieces) if (seen(bounds, width)) ctx.stroke(path);
    }
    ctx.globalAlpha = 1;
  }
}
