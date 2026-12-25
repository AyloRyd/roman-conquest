import mask from '../assets/snow-mask.webp';
import type { Frame } from './tiles';

/** Область маски на карте: числа из tools/map/snow_mask.py. */
const AREA = { x: 380, y: -950, w: 1400, h: 1650 };
/** Столько единиц карты в одной точке маски: снег тает к соседям плавно, точнее не нужно. */
const COARSE = 10;
/**
 * Снежинки двух слоёв, дальние и ближние. Одна на клетку: сторона клетки и радиус в пикселях экрана,
 * прозрачность, скорость вниз и вбок в клетках за секунду.
 */
const FLAKES = [
  { side: 26, r: 1, alpha: 0.7, fall: 0.9, drift: -0.25 },
  { side: 40, r: 1.6, alpha: 0.95, fall: 1, drift: 0.3 },
];
/** Сторона картинки со снежинкой в точках. */
const DOT = 16;
/** Кадр снега раз в столько мс: для медленных хлопьев чаще не нужно, а процессор отдыхает. */
export const SNOW_EVERY = 40;

/** Случайное, но всегда одно и то же число от 0 до 1 для клетки. */
const dice = (i: number, j: number) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};

/** Падающий снег над Россией: гуще всего над ней и тает к соседям. Только для красоты — зима бьёт одну Россию. */
export class Snow {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private mask = new Image();
  /** Одна готовая снежинка: картинку видеокарта штампует тысячами, а контуры считала бы по одному. */
  private dot = document.createElement('canvas');
  /** Густота снега по клеткам маски, от 0 до 255; null — картинка ещё едет. */
  private thick: Uint8Array | null = null;
  private cols = Math.ceil(AREA.w / COARSE);
  private rows = Math.ceil(AREA.h / COARSE);
  private dpr = 1;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(host: HTMLElement, onReady: () => void) {
    this.canvas.className = 'snow';
    host.append(this.canvas);
    this.dot.width = this.dot.height = DOT;
    const g = this.dot.getContext('2d')!;
    g.fillStyle = '#fff';
    g.arc(DOT / 2, DOT / 2, DOT / 2 - 1, 0, Math.PI * 2);
    g.fill();
    this.mask.onload = () => {
      this.read();
      onReady();
    };
    this.mask.src = mask;
  }

  /** Маску читаем один раз: дальше густота — просто число из таблицы. */
  private read() {
    const small = document.createElement('canvas');
    small.width = this.cols;
    small.height = this.rows;
    const g = small.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(this.mask, 0, 0, this.cols, this.rows);
    const { data } = g.getImageData(0, 0, this.cols, this.rows);
    this.thick = Uint8Array.from({ length: this.cols * this.rows }, (_, i) => data[i * 4 + 3]);
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  /** Снег идёт: нужен новый кадр, даже если карта стоит. */
  get falling() {
    return !this.calm.matches && !document.documentElement.classList.contains('still-snow');
  }

  /** Рисует снег в этом кадре. Россия за краем экрана — не рисует и возвращает false. */
  draw({ scale, left, top, size }: Frame, now: number) {
    const { ctx, dpr, thick, cols, rows } = this;
    // видимая часть России в пикселях карты
    const [x0, y0] = [Math.max(AREA.x * scale, left), Math.max(AREA.y * scale, top)];
    const [x1, y1] = [Math.min((AREA.x + AREA.w) * scale, left + size.w), Math.min((AREA.y + AREA.h) * scale, top + size.h)];
    const seen = x0 < x1 && y0 < y1;
    this.canvas.hidden = !seen;
    if (!seen || !thick) return false;
    const time = this.falling ? now / 1000 : 0;
    // клетки привязаны к карте, а на экране почти одного размера: при большом изменении масштаба сетка меняется
    const zoom = scale / 2 ** Math.round(Math.log2(scale));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    FLAKES.forEach(({ side, r, alpha, fall, drift }, layer) => {
      const cell = side * zoom;
      const [dx, dy] = [time * drift, time * fall];
      const [i0, i1] = [Math.floor(x0 / cell - dx) - 1, Math.ceil(x1 / cell - dx)];
      const [j0, j1] = [Math.floor(y0 / cell - dy) - 1, Math.ceil(y1 / cell - dy)];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const a = dice(i + layer * 5003, j);
          const x = (i + a + dx) * cell;
          const y = (j + dice(j, i + layer * 7001) + dy) * cell;
          const [col, row] = [Math.floor((x / scale - AREA.x) / COARSE), Math.floor((y / scale - AREA.y) / COARSE)];
          if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
          const thickness = thick[row * cols + col] / 255;
          if (thickness < 0.05) continue;
          const size = r * (0.8 + 0.4 * a) * (DOT / (DOT - 2));
          ctx.globalAlpha = thickness * alpha;
          ctx.drawImage(this.dot, x - size, y - size, size * 2, size * 2);
        }
    });
    ctx.globalAlpha = 1;
    return true;
  }

  destroy() {
    this.mask.onload = null;
    this.canvas.remove();
  }
}
