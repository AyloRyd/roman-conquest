/** Окно карты: какой её кусок виден. Только вычисления, без экрана. */

/** Видимая часть карты: левый верхний угол и ширина в единицах карты. */
export interface View {
  x: number;
  y: number;
  w: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}
export type Box = { x: number; y: number; w: number; h: number };

/** Ближе этого карта не приближается: столько единиц карты по ширине окна. */
export const MIN_WIDTH = 200;
/** Дальше этого карта не отодвигается: от Атлантики до Аравии и Персидского залива. */
export const LIMITS = { left: -150, right: 1300, top: -150, bottom: 1200 };
export const WORLD: Box = { x: 20, y: 80, w: 960, h: 960 };

export const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const fitWidth = (size: Size, box: Box) => Math.max(box.w, (box.h * size.w) / size.h);
export const maxWidth = (size: Size) => fitWidth(size, WORLD) * 1.15;
/** Пикселей экрана в единице карты. */
export const scaleOf = (v: View, size: Size) => size.w / v.w;

export function clampView(v: View, size: Size): View {
  const w = clamp(v.w, MIN_WIDTH, maxWidth(size));
  const h = (w * size.h) / size.w;
  // если карта целиком влезает в экран, держим её по центру
  const axis = (pos: number, len: number, min: number, max: number) => (len > max - min ? (min + max - len) / 2 : clamp(pos, min, max - len));
  return { x: axis(v.x, w, LIMITS.left, LIMITS.right), y: axis(v.y, h, LIMITS.top, LIMITS.bottom), w };
}

export function fitBox(size: Size, box: Box): View {
  const w = fitWidth(size, box);
  return { x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - (w * size.h) / size.w / 2, w };
}

/** Сдвиг на (dx, dy) пикселей и масштаб вокруг точки экрана: factor > 1 — отдалить. */
export function moveView(v: View, size: Size, dx: number, dy: number, factor = 1, at: Point = { x: size.w / 2, y: size.h / 2 }): View {
  const w = clamp(v.w * factor, MIN_WIDTH, maxWidth(size));
  const [k, k2] = [v.w / size.w, w / size.w];
  return clampView({ x: v.x - dx * k + at.x * (k - k2), y: v.y - dy * k + at.y * (k - k2), w }, size);
}

/** Кадр плавного перехода между двумя окнами, e от 0 до 1. Масштаб меняется ровно, а карта при этом не виляет. */
export function between(a: View, b: View, e: number): View {
  if (e >= 1) return b;
  const w = a.w * (b.w / a.w) ** e;
  const p = Math.abs(a.w - b.w) < 1e-6 ? e : (a.w - w) / (a.w - b.w);
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w };
}

/** Щелчок колеса — 15% масштаба, тачпад шлёт много мелких шагов: масштаб меняется ровно на пройденный путь. */
export function wheelFactor(delta: number, mode: number, pinch: boolean) {
  // delta бывает в пикселях, строках и страницах; щипок на тачпаде приходит как колесо с Ctrl и маленьким шагом
  const px = delta * (mode === 1 ? 40 : mode === 2 ? 400 : 1) * (pinch ? 6 : 1);
  return 1.15 ** (clamp(px, -960, 960) / 120);
}

/** Масштаб, в котором вся Европа входит в окно. */
export const overviewScale = (size: Size) => size.w / fitWidth(size, WORLD);
/** Насколько приблизились: 0 — вся карта, 1 — вплотную. */
const closeness = (scale: number, size: Size) => clamp(Math.log2(scale / overviewScale(size)) / 2.2, 0, 1);
/** Толщина линий в пикселях экрана: чем ближе карта, тем тоньше границы. */
export const penOf = (scale: number, size: Size) => clamp(overviewScale(size), 0.6, 0.95) * (1 - 0.5 * closeness(scale, size));
/** Размер ярлыков на обзорной карте. На телефоне мельче: вся Европа там с ладонь. */
export const overviewLabel = (size: Size) => clamp(0.46 + 0.7 * overviewScale(size), 0.68, 1);
/** С какой близости ярлыки начинают расти: дальше земли тесные, и ярлыки, наоборот, чуть уступают место. */
const ROOMY = 0.45;
/** Размер ярлыков войск: вблизи места много, и они крупнее, чем на обзорной карте. */
export const labelScale = (scale: number, size: Size) => {
  const near = closeness(scale, size);
  return overviewLabel(size) * (1 - 0.18 * near + 0.44 * (Math.max(0, near - ROOMY) / (1 - ROOMY)));
};
/** До этого масштаба вместо провинций видны целые края. С обзорной карты к провинциям ведут два нажатия на «плюс» или 3–4 щелчка колеса. */
export const groupScale = (size: Size) => Math.max(overviewScale(size) * 1.66, 0.92);
