import MapWorker from './worker?worker&inline';
import { type Bounds, Painter, type Sheet } from './painter';
import { type Op, OUTLINES } from './scene';

export type LayerName = 'ground' | 'lit';
export type Order =
  | { kind: 'outlines'; outlines: Record<string, string> }
  | { kind: 'ops'; layer: LayerName; ops: Op[] }
  | { kind: 'tile'; id: number; layer: LayerName; sheet: Sheet };
export type Answer = { kind: 'bounds'; bounds: Record<string, Bounds> } | { kind: 'tile'; id: number; picture: ImageBitmap };
/** Готовая плитка: картинка из фонового потока или холст, нарисованный здесь же. */
type Picture = ImageBitmap | HTMLCanvasElement;

/** Сколько художников нанять: треть ядер, остальное — странице и браузеру. */
const HANDS = Math.min(3, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 3)));

/** Мастерская плиток: одна на всю страницу, контуры карты разбираются только раз. */
class Studio {
  /** Фоновые потоки и сколько плиток у каждого в работе. */
  private workers: { worker: Worker; load: number }[] = [];
  private painter: Painter | null = null;
  private last = 0;
  private orders = new Map<number, { layer: LayerName; sheet: Sheet; done: (picture: Picture) => void }>();
  private ops: Record<LayerName, Op[]> = { ground: [], lit: [] };
  /** Границы контуров; null — ещё не посчитаны. */
  bounds: Record<string, Bounds> | null = null;

  constructor() {
    try {
      // старым Safari рисовать в фоне нечем
      if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('нет OffscreenCanvas');
      for (let i = 0; i < HANDS; i++) {
        const hand = { worker: new MapWorker(), load: 0 };
        hand.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
          if (data.kind === 'bounds') this.bounds = data.bounds;
          else {
            hand.load--;
            this.finish(data.id, data.picture);
          }
        };
        hand.worker.onerror = () => this.goLocal();
        this.workers.push(hand);
      }
      this.tellAll({ kind: 'outlines', outlines: OUTLINES });
    } catch {
      this.goLocal();
    }
  }

  private tellAll(order: Order) {
    for (const { worker } of this.workers) worker.postMessage(order);
  }

  private finish(id: number, picture: Picture) {
    const order = this.orders.get(id);
    this.orders.delete(id);
    order?.done(picture);
  }

  /** Фонового потока нет или он сломался: рисуем на странице, по плитке за раз. */
  private goLocal() {
    for (const { worker } of this.workers) worker.terminate();
    this.workers = [];
    this.painter ??= new Painter(OUTLINES);
    this.bounds = this.painter.bounds;
    for (const id of this.orders.keys()) this.paintHere(id);
  }
  private paintHere(id: number) {
    setTimeout(() => {
      const order = this.orders.get(id);
      if (!order) return;
      const { size } = order.sheet;
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      this.painter!.paint(canvas.getContext('2d')!, this.ops[order.layer], order.sheet);
      this.finish(id, canvas);
    });
  }

  /** Что теперь нарисовано на слое. */
  setOps(layer: LayerName, ops: Op[]) {
    this.ops[layer] = ops;
    this.tellAll({ kind: 'ops', layer, ops });
  }

  /** Можно заказать ещё плитку: у каждого художника одна в работе, и одна на всех про запас. Больше — и срочная ждала бы дольше. */
  get free() {
    return this.orders.size <= Math.max(this.workers.length, 1);
  }

  paint(layer: LayerName, sheet: Sheet, done: (picture: Picture) => void) {
    const id = ++this.last;
    this.orders.set(id, { layer, sheet, done });
    const hand = this.workers.reduce<(typeof this.workers)[number] | null>((best, next) => (best && best.load <= next.load ? best : next), null);
    if (!hand) return this.paintHere(id);
    hand.load++;
    const order: Order = { kind: 'tile', id, layer, sheet };
    hand.worker.postMessage(order);
  }
}

let studio: Studio | null = null;
export const getStudio = () => (studio ??= new Studio());
export type { Picture, Studio };
