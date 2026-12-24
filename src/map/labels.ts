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
/** Какую часть пути отходит ярлык, если сосед важнее: столицы почти стоят на месте. */
const YIELD = 0.8;

type Spot = Pick<Post, 'x' | 'y' | 'rank'>;
/** Сдвиги всех ярлыков подряд: x, y, x, y… */
type Shifts = Float64Array;

/** Разводит ярлыки, которые налезают друг на друга: в Германии земли мельче ярлыков. */
function separate(posts: Spot[], rects: Rect[], scale: number, k: number): Shifts {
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
  for (let step = 0; step < STEPS; step++) {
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

/** Раскладка ярлыков. Считается только для масштабов, до которых дошло дело: набор войск не должен задерживать кадр. */
export class Spread {
  private knots: Shifts[] = [];

  constructor(
    private posts: Spot[],
    private rects: Rect[],
    /** Размер ярлыков в этом масштабе. */
    private sizeAt: (scale: number) => number,
  ) {}

  private knot = (i: number) => (this.knots[i] ??= separate(this.posts, this.rects, KNOTS[i], this.sizeAt(KNOTS[i])));

  /** Сдвиг ярлыка в этом масштабе, в пикселях. */
  at(index: number, scale: number): [number, number] {
    const p = Math.min(Math.max(Math.log(scale / KNOTS[0]) / Math.log(1.45), 0), KNOTS.length - 1);
    const i = Math.min(Math.floor(p), KNOTS.length - 2);
    const [a, b, e] = [this.knot(i), this.knot(i + 1), p - i];
    const x = index * 2;
    return [a[x] + (b[x] - a[x]) * e, a[x + 1] + (b[x + 1] - a[x + 1]) * e];
  }
}
