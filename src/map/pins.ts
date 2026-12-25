import type { Post } from './armies';
import { LABEL_FONT, type Look, Sheet } from './sheet';
import type { Frame } from './tiles';

/** Линия на карте: морской путь или стрелка похода. */
export interface Line {
  points: (readonly [number, number])[];
  /** Цвет похода; нет — обычный морской путь. */
  color?: string;
  /** Десант: полоска толще обычной, тёмно-синяя по краям и голубая внутри. */
  landing?: boolean;
}

/** Толщина стрелки похода. */
const ORDER = 3.5;
const LANDING = { edge: '#12296b', core: '#7cc4ff' };

/** За столько мс метка края разлетается на провинции. */
const SPLIT = 260;
const ease = (t: number) => t * t * (3 - 2 * t);
/** Дело на потом, когда карта стоит; Safari так не умеет — тогда просто чуть позже. */
const idle: (run: () => void) => void = 'requestIdleCallback' in window ? (run) => requestIdleCallback(run, { timeout: 1500 }) : (run) => setTimeout(run, 300);

/** Что показать поверх земель в этом кадре. */
export interface Overlay {
  /** Издалека — метки целых краёв, вблизи — ярлыки провинций. */
  far: boolean;
  groups: Look;
  lands: Look;
  /** Масштаб, в котором края раскрываются. */
  split: number;
  routes: Line[];
  orders: Line[];
  hover: Path2D | null;
  /** Сразу, без разлёта. */
  jump: boolean;
}

/** Верхний слой карты: морские пути, стрелки и ярлыки войск. */
export class Pins {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private lands: Sheet;
  private groups: Sheet;
  private dpr = devicePixelRatio;
  /** Насколько края раскрылись: 0 — видны метки краёв, 1 — ярлыки провинций; null — карту ещё не рисовали. */
  private way: number | null = null;
  private last = 0;
  /** Ярлыки провинций готовятся заранее. */
  private warming = false;
  private warm = false;
  private gone = false;

  constructor(
    host: HTMLElement,
    private onReady: () => void,
  ) {
    this.canvas.className = 'pins';
    host.append(this.canvas);
    const ready = () => {
      this.warm = false;
      this.onReady();
    };
    this.lands = new Sheet(ready, true);
    this.groups = new Sheet(ready, false);
    void document.fonts?.load(LABEL_FONT).then(() => {
      this.lands.remeasure();
      this.groups.remeasure();
      ready();
    });
  }

  resize(w: number, h: number) {
    this.canvas.width = Math.round(w * devicePixelRatio);
    this.canvas.height = Math.round(h * devicePixelRatio);
    if (this.dpr !== devicePixelRatio) {
      this.lands.reset();
      this.groups.reset();
    }
    this.dpr = devicePixelRatio;
    this.warm = false;
  }

  /** Новое состояние партии: ярлыки провинций и метки краёв. */
  set(lands: Post[], groups: Post[]) {
    this.lands.set(lands);
    this.groups.set(groups);
    this.warm = false;
  }

  /** Рисует кадр; true — метки ещё разлетаются, нужен следующий. */
  draw(frame: Frame, now: number, { far, groups, lands, split, routes, orders, hover, jump }: Overlay): boolean {
    const { ctx } = this;
    const dpr = devicePixelRatio;
    const { scale, left, top } = frame;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (hover) {
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, -left * dpr, -top * dpr);
      ctx.fillStyle = 'rgba(255,255,255,.13)';
      ctx.fill(hover);
    }
    ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    const stroke = (lines: Line[], width: number, alpha: number, dash: number[]) => {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.lineCap = dash.length ? 'butt' : 'round';
      ctx.setLineDash(dash);
      for (const { points, color } of lines) {
        ctx.strokeStyle = color ?? '#1f5d96';
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x * scale, y * scale);
        ctx.stroke();
      }
    };
    stroke(routes, 2, 0.55, [6, 5]);
    stroke(orders.filter((line) => !line.landing), ORDER, 0.9, []);
    const landings = orders.filter((line) => line.landing).map(({ points }) => points);
    stroke(landings.map((points) => ({ points, color: LANDING.edge })), ORDER * 1.2, 1, []);
    stroke(landings.map((points) => ({ points, color: LANDING.core })), ORDER * 0.6, 1, []);

    const goal = far && !this.groups.empty ? 0 : 1;
    // долгий кадр не съедает разлёт целиком
    const step = Math.min(now - this.last, 34) / SPLIT;
    this.last = now;
    if (this.way === null || jump) this.way = goal;
    else this.way = goal ? Math.min(this.way + step, 1) : Math.max(this.way - step, 0);
    const way = ease(this.way);
    // сначала метки краёв: от них разлетаются ярлыки
    if (way < 1) this.groups.prepare(scale, groups);
    if (way > 0) this.lands.draw(ctx, frame, lands, way, (id) => this.groups.spotOf(id, frame));
    if (way < 1) this.groups.draw(ctx, frame, groups, 1 - way);
    if (goal === 0) this.warmUp(split, lands);
    return this.way !== goal;
  }

  /** Пока видны края, готовим ярлыки провинций: приближение не должно споткнуться о двести картинок. */
  private warmUp(split: number, look: Look) {
    if (this.warm || this.warming) return;
    this.warming = true;
    idle(() => {
      this.warming = false;
      if (this.gone) return;
      this.warm = true;
      this.lands.prepare(split, { ...look, size: look.sizeAt(split), still: true });
    });
  }

  /** Ярлык, на который попали; `slack` — на сколько пикселей можно промахнуться. */
  hit(x: number, y: number, frame: Frame, { far, groups, lands }: Pick<Overlay, 'far' | 'groups' | 'lands'>, slack: number): Post | null {
    return far && !this.groups.empty ? this.groups.hit(x, y, frame, groups.size, slack) : this.lands.hit(x, y, frame, lands.size, slack);
  }

  destroy() {
    this.gone = true;
    this.canvas.remove();
    this.onReady = () => {};
  }
}
