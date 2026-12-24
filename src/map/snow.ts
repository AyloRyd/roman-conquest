import mask from '../assets/snow-mask.webp';
import type { Frame } from './tiles';

/** Область маски на карте: числа из tools/map/snow_mask.py. */
const AREA = { x: 380, y: -950, w: 1400, h: 1650 };
/** Хлопья двух слоёв: сторона плитки в единицах карты, кружки [x, y, r], прозрачность, сдвиг за цикл и его длина в мс. */
const FLAKES = [
  { side: 44, dots: [[10, 30, 1.3], [31, 12, 1.1], [36, 38, 1.2]], alpha: 0.63, move: [-44, 88], time: 5000 },
  { side: 60, dots: [[8, 10, 2.6], [38, 22, 2.1], [22, 44, 2.4], [52, 52, 1.8]], alpha: 0.9, move: [60, 120], time: 3200 },
];
/** Плотнее снег рисовать незачем: хлопья и так размытые. */
const DENSITY = 1.5;

/** Падающий снег над Россией: гуще всего над ней и тает к соседям. Только для красоты — зима бьёт одну Россию. */
export class Snow {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private mask = new Image();
  private cells: CanvasPattern[] = [];
  private cellScale = 0;
  private dpr = 1;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(host: HTMLElement, onReady: () => void) {
    this.canvas.className = 'snow';
    host.append(this.canvas);
    this.mask.onload = onReady;
    this.mask.src = mask;
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(devicePixelRatio, DENSITY);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  /** Снег идёт: нужен новый кадр, даже если карта стоит. */
  get falling() {
    return !this.calm.matches && !document.documentElement.classList.contains('still-snow');
  }

  /** Рисует снег в этом кадре. Россия за краем экрана — не рисует и возвращает false. */
  draw({ scale, left, top, size }: Frame, now: number) {
    const { ctx, dpr } = this;
    const [x, y] = [AREA.x * scale - left, AREA.y * scale - top];
    const seen = x < size.w && y < size.h && x + AREA.w * scale > 0 && y + AREA.h * scale > 0;
    this.canvas.hidden = !seen;
    if (!seen || !this.mask.complete || !this.mask.naturalWidth) return false;
    // клетку с хлопьями перерисовываем, только когда масштаб сильно изменился
    const want = 2 ** Math.round(Math.log2(scale * dpr));
    if (want !== this.cellScale) {
      this.cellScale = want;
      this.cells = FLAKES.map(({ side, dots }) => {
        const cell = document.createElement('canvas');
        cell.width = cell.height = Math.max(8, Math.round(side * want));
        const g = cell.getContext('2d')!;
        g.scale(cell.width / side, cell.width / side);
        g.fillStyle = '#fff';
        for (const [cx, cy, r] of dots) {
          g.beginPath();
          g.arc(cx, cy, r, 0, Math.PI * 2);
          g.fill();
        }
        return ctx.createPattern(cell, 'repeat')!;
      });
    }
    const time = this.falling ? now : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, -left * dpr, -top * dpr);
    FLAKES.forEach(({ side, alpha, move, time: cycle }, i) => {
      const p = (time % cycle) / cycle;
      const k = side / Math.max(8, Math.round(side * this.cellScale));
      this.cells[i].setTransform(new DOMMatrix().translate(move[0] * p, move[1] * p).scale(k));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.cells[i];
      ctx.fillRect(left / scale, top / scale, size.w / scale, size.h / scale);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.mask, AREA.x, AREA.y, AREA.w, AREA.h);
    ctx.globalCompositeOperation = 'source-over';
    return true;
  }

  destroy() {
    this.mask.onload = null;
    this.canvas.remove();
  }
}
