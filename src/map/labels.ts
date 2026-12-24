import type { Post } from './armies';

/** Прямоугольник ярлыка относительно его места на карте, в пикселях при размере ярлыков 1. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Масштабы, для которых ярлыки разводятся; между ними сдвиг меняется плавно. */
const KNOTS = Array.from({ length: 9 }, (_, i) => 0.3 * 1.45 ** i);
/** Дальше этого ярлык от своей земли не отходит, в пикселях. */
const REACH = 16;
const STEPS = 80;
/** Чтобы понять, кому тесно, хватает прикидки. */
const DRAFT = 16;
/** Какую часть пути отходит ярлык, если сосед важнее: столицы почти стоят на месте. */
const YIELD = 0.8;
/** Внахлёст на столько пикселей ярлыки ещё читаются. */
const TOUCH = 2.5;

type Spot = Pick<Post, 'x' | 'y' | 'rank'>;
/** Сдвиги всех ярлыков подряд: x, y, x, y… */
type Shifts = Float64Array;

/** Разводит ярлыки, которые налезают друг на друга: в Германии земли мельче ярлыков. */
function separate(posts: Spot[], rects: Rect[], scale: number, k: number, steps = STEPS): Shifts {
  const n = posts.length;
  const off = new Float64Array(n * 2);
  // середины и половины сторон: так пересечение считается без ветвлений
  const at = new Float64Array(n * 2);
  const half = new Float64Array(n * 2);
  posts.forEach(({ x, y }, i) => {
    const { left, right, top, bottom } = rects[i];
    at[i * 2] = x * scale + ((left + right) / 2) * k;
    at[i * 2 + 1] = y * scale + ((top + bottom) / 2) * k;
    half[i * 2] = ((right - left) / 2) * k;
    half[i * 2 + 1] = ((bottom - top) / 2) * k;
  });
  // дальше двух REACH друг от друга ярлыки уже не встретятся
  const pairs: number[] = [];
  for (let a = 0; a < n * 2; a += 2)
    for (let b = a + 2; b < n * 2; b += 2)
      if (Math.abs(at[a] - at[b]) < half[a] + half[b] + REACH * 2 && Math.abs(at[a + 1] - at[b + 1]) < half[a + 1] + half[b + 1] + REACH * 2) pairs.push(a, b);
  for (let step = 0; step < steps; step++) {
    let calm = true;
    for (let p = 0; p < pairs.length; p += 2) {
      const [a, b] = [pairs[p], pairs[p + 1]];
      const x = at[a] + off[a] - at[b] - off[b];
      const dx = half[a] + half[b] - Math.abs(x);
      if (dx <= 0.1) continue;
      const y = at[a + 1] + off[a + 1] - at[b + 1] - off[b + 1];
      const dy = half[a + 1] + half[b + 1] - Math.abs(y);
      if (dy <= 0.1) continue;
      calm = false;
      // расходимся туда, куда ближе
      const axis = dx < dy ? 0 : 1;
      const push = (axis ? dy : dx) * ((axis ? y : x) <= 0 ? -1 : 1);
      const [ra, rb] = [posts[a / 2].rank, posts[b / 2].rank];
      const share = ra === rb ? 0.5 : ra < rb ? YIELD : 1 - YIELD;
      off[a + axis] += push * share;
      off[b + axis] -= push * (1 - share);
    }
    if (calm) break;
    for (let i = 0; i < n * 2; i += 2) {
      const far = Math.hypot(off[i], off[i + 1]);
      if (far <= REACH) continue;
      off[i] *= REACH / far;
      off[i + 1] *= REACH / far;
    }
  }
  return off;
}

/** Кому не хватило места: рядом ярлык важнее. Важнее столицы, затем большие армии — их ярлыки шире. */
function crowded(posts: Spot[], rects: Rect[], off: Shifts, scale: number, k: number): number[] {
  const boxes = posts.map(({ x, y }, i) => {
    const [px, py] = [x * scale + off[i * 2], y * scale + off[i * 2 + 1]];
    const { left, right, top, bottom } = rects[i];
    return [px + left * k, py + top * k, px + right * k, py + bottom * k];
  });
  const width = (i: number) => rects[i].right - rects[i].left;
  const order = posts.map((_, i) => i).sort((a, b) => posts[b].rank - posts[a].rank || width(b) - width(a) || a - b);
  const kept: number[][] = [];
  return order.filter((i) => {
    const a = boxes[i];
    if (kept.some((b) => a[0] + TOUCH < b[2] && b[0] + TOUCH < a[2] && a[1] + TOUCH < b[3] && b[1] + TOUCH < a[3])) return true;
    kept.push(a);
    return false;
  });
}

interface Knot {
  off: Shifts;
  /** Ярлыки, от которых остался один флаг. */
  folded: Set<number>;
}

/** Раскладка ярлыков. Считается только для масштабов, до которых дошло дело: набор войск не должен задерживать кадр. */
export class Spread {
  private knots: Knot[] = [];

  constructor(
    private posts: Spot[],
    private rects: Rect[],
    /** Размер ярлыков в этом масштабе. */
    private sizeAt: (scale: number) => number,
    /** Каким становится ярлык, которому нет места, — один флаг; нет значения — он не сворачивается. */
    private dots: (Rect | undefined)[] = [],
  ) {}

  private knot = (i: number) => (this.knots[i] ??= this.arrange(KNOTS[i], this.sizeAt(KNOTS[i])));

  private arrange(scale: number, k: number): Knot {
    const { posts, rects, dots } = this;
    const folded = new Set<number>();
    let now = rects;
    // свернулись одни — подвинулись другие, поэтому смотрим ещё раз
    for (let round = 0; round < 4 && dots.length; round++) {
      const more = crowded(posts, now, separate(posts, now, scale, k, DRAFT), scale, k).filter((i) => dots[i] && !folded.has(i));
      if (!more.length) break;
      for (const i of more) folded.add(i);
      now = rects.map((rect, i) => (folded.has(i) ? dots[i]! : rect));
    }
    return { off: separate(posts, now, scale, k), folded };
  }

  private near(scale: number): [number, number] {
    const p = Math.min(Math.max(Math.log(scale / KNOTS[0]) / Math.log(1.45), 0), KNOTS.length - 1);
    const i = Math.min(Math.floor(p), KNOTS.length - 2);
    return [i, p - i];
  }

  /** Остался ли от ярлыка в этом масштабе один флаг. */
  folded(index: number, scale: number) {
    const [i, e] = this.near(scale);
    return this.knot(e < 0.5 ? i : i + 1).folded.has(index);
  }

  /** Сдвиг ярлыка в этом масштабе, в пикселях. */
  at(index: number, scale: number): [number, number] {
    const [i, e] = this.near(scale);
    const [a, b] = [this.knot(i).off, this.knot(i + 1).off];
    const x = index * 2;
    return [a[x] + (b[x] - a[x]) * e, a[x + 1] + (b[x + 1] - a[x + 1]) * e];
  }
}
