import type { Post } from './armies';
import { LABEL_FONT, type Look, Sheet } from './sheet';
import type { Frame } from './tiles';

/** Линия на карте: морской путь или стрелка похода. */
export interface Line {
  points: (readonly [number, number])[];
  /** Цвет десанта в пути; нет — обычный морской путь. */
  color?: string;
  /** Стрелка похода: белый пунктир с галочкой на конце, одинаковый для атаки и переброски. */
  arrow?: boolean;
  /** Линия снабжения: работает, готовый кусок, ещё строится; `mark` — отмеченная игроком земля. */
  supply?: 'on' | 'part' | 'gap' | 'mark';
}
const SUPPLY = { on: '#f2c230', part: '#f08a24', gap: '#f08a24', mark: '#fff' };

/** Галочка на конце стрелки: длина её крыльев и угол между крылом и линией. */
const HEAD = { long: 8, angle: 0.6 };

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
    // под стрелкой морской путь не рисуем: два пунктира смешались бы
    const taken = new Set(orders.filter((line) => line.arrow).flatMap(({ points }) => points.slice(1).flatMap((to, i) => [[points[i], to].join(), [to, points[i]].join()])));
    stroke(routes.filter(({ points }) => !taken.has(points.join())), 2, 0.55, [6, 5]);
    const goal = far && !this.groups.empty ? 0 : 1;
    // издалека провинции мелкие, и стрелочки тоже
    const k = goal ? 1 : 0.7;
    // стрелочка-галочка упирается в край метки
    const [sheet, look] = goal ? [this.lands, lands] : [this.groups, groups];
    if (orders.length) sheet.prepare(scale, look);
    const marches = orders.filter((line) => line.arrow).map(({ points }) => {
      const [from, to] = points.slice(-2).map(([x, y]) => [x * scale, y * scale] as const);
      const [x, y] = sheet.stopBefore(from, to, frame, look.size, 4);
      const turn = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const wing = (side: number) => [(x - Math.cos(turn + side * HEAD.angle) * HEAD.long * k) / scale, (y - Math.sin(turn + side * HEAD.angle) * HEAD.long * k) / scale] as const;
      const tip = [x / scale, y / scale] as const;
      return { line: { points: [...points.slice(0, -1), tip], goal: points.at(-1)! }, head: { points: [wing(1), tip, wing(-1)], color: '#fff' } };
    });
    ctx.lineJoin = 'round';
    stroke(orders.filter((line) => !line.arrow && !line.supply), 3.5, 0.9, []);
    const supply = orders.filter((line) => line.supply).map((line) => ({ ...line, color: SUPPLY[line.supply!] }));
    if (supply.length) {
      // тёмная обводка: золото видно и на светлых землях
      const [solid, gaps, marks] = [['on', 'part'], ['gap'], ['mark']].map((kinds) => supply.filter((line) => kinds.includes(line.supply!)));
      stroke([...solid, ...marks].map((line) => ({ ...line, color: '#2b2010' })), 6.5, 0.8, []);
      stroke(gaps.map((line) => ({ ...line, color: '#2b2010' })), 5.5, 0.8, [9, 7]);
      stroke(gaps, 3, 1, [9, 7]);
      stroke(solid, 3.5, 1, []);
      stroke(marks.map((line) => ({ ...line, color: '#2b2010' })), 15, 0.9, []);
      stroke(marks, 10, 1, []);
    }
    const pen = goal ? 1.9 : 1.4;
    // у путей бывают общие отрезки: рисуем каждый один раз, иначе полупрозрачные линии сложатся и станут ярче
    const legs = new Map<string, Line>();
    for (const { line } of marches)
      line.points.slice(1).forEach((to, i) => {
        const from = line.points[i];
        const last = i === line.points.length - 2;
        const key = [from, last ? line.goal : to].join();
        if (last || !legs.has(key)) legs.set(key, { points: [from, to], color: '#fff' });
      });
    stroke([...legs.values()], pen, 0.75, goal ? [7, 5] : [4, 3]);
    stroke(marches.map(({ head }) => head), pen, 0.75, []);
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
