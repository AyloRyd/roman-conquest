import face from '../assets/face.jpg?inline';
import { BRAID, HAT } from '../components/Bicorne';
import { flagUrl } from '../components/Flag';
import { PATHS } from '../components/Icon';
import { FACTIONS } from '../game/data';
import type { RegionId, Side } from '../game/types';
import { armyText, type Post, postKey } from './armies';
import { type Rect, Spread } from './labels';
import type { Point } from './camera';
import type { Frame } from './tiles';

/** Размеры ярлыка в пикселях при масштабе 1. */
const FONT = 11;
const PILL = 14;
const FLAG = 6;
const GOLD = '#d4ad55';
const NAME = 11;
/** Ярлык, от которого остался один флаг. */
const DOT: Rect = { left: -FLAG - 1, right: FLAG + 1, top: -FLAG - 1, bottom: FLAG + 1 };
/** Строки столбика не слипаются. */
const GAP = 1.5;
/** Столбики врагов отступают от черты между ними. */
const SIDE = 5;

interface Row {
  /** Чей флаг; портрет — Роман в своей столице. */
  side: Side;
  text: string;
  /** Доля силы на конце линии снабжения, мелко после числа. */
  power: string;
  weak: string;
  color: string;
  radius: number;
  /** Золотой ободок столицы. */
  gold: boolean;
  portrait: boolean;
  /** Столицу заняли: флаг прежнего хозяина серый и без числа. */
  grey: boolean;
  /** Середина флага: по высоте — относительно нижней строки. */
  x: number;
  y: number;
  right: number;
}
/** Готовая картинка ярлыка на общем листе. */
interface Sprite {
  sx: number;
  sy: number;
  w: number;
  h: number;
  /** Где у картинки место ярлыка на карте. */
  ox: number;
  oy: number;
}
interface Pin {
  /** Порядковый номер в раскладке. */
  index: number;
  post: Post;
  /** Всё, от чего зависит картинка ярлыка. */
  look: string;
  rows: Row[];
  /** Сам ярлык: по нему попадает палец. */
  rect: Rect;
  /** Полширины подписи. */
  half: number;
  label?: Sprite;
  /** Один флаг, если для числа нет места. */
  dot?: Sprite;
  name?: Sprite;
  /** Прежняя картинка: новая ляжет на её место. */
  old?: Sprite;
}

/** Долю силы пишем мельче числа; чем армия слабее, тем тревожнее цвет. */
const POWER = 9;
const POWER_WIDTH = 23;
const tint = (power: number) => (power < 0.7 ? '#ffb3a8' : power < 0.9 ? '#ffe08a' : 'rgba(255,255,255,.8)');

const font = (size: number) => `700 ${size}px 'Приказ', 'Noto Sans', system-ui, sans-serif`;
export const LABEL_FONT = font(FONT);
/** Значок ярлыка, один на все армии: окружение важнее зимы. */
const badge = (post: Post) => (post.cut ? { icon: 'warn', color: '#b3201c' } as const : post.snow ? { icon: 'snow', color: '#23609c' } as const : null);
/** Верх ярлыка вместе с треуголкой Романа: над ним по центру стоит знак окружения. */
const crown = ({ rect, rows }: Pick<Pin, 'rect' | 'rows'>) => Math.min(rect.top, ...rows.filter((row) => row.portrait).map((row) => row.y - row.radius * 1.95));
const ring = (gold: boolean) => (gold ? 1.8 : 1);

/** Флаги и портрет грузятся один раз на страницу. */
const pictures = new Map<string, HTMLImageElement>();
function picture(url: string, onLoad: () => void) {
  let img = pictures.get(url);
  if (!img) {
    pictures.set(url, (img = new Image()));
    img.src = url;
  }
  if (img.complete && img.naturalWidth) return img;
  img.addEventListener('load', onLoad, { once: true });
  return null;
}

/** Как рисовать ярлыки в этом кадре. */
export interface Look {
  /** Размер ярлыков сейчас и в любом другом масштабе. */
  size: number;
  sizeAt: (scale: number) => number;
  /** Размер названий: от масштаба не зависит. */
  nameSize: number;
  /** Карта стоит или едет без смены масштаба: ярлыки ложатся по точкам экрана. */
  still: boolean;
}

/** Набор ярлыков. Каждый нарисован один раз на общем листе, а в кадре только переставляется. */
export class Sheet {
  private sheet = document.createElement('canvas');
  /** Им меряем ширину надписей. */
  private ctx = this.sheet.getContext('2d')!;
  private pins: Pin[] = [];
  private key = '';
  /** Размер ярлыков, под который нарисован лист; 0 — лист устарел. */
  private drawn = 0;
  /** Как разведены налезающие ярлыки и для каких размеров. */
  private spread: Spread | null = null;
  private spreadKey = '';
  private shape = '';
  /** Свободное место на листе. */
  private free = { x: 0, y: 0, tall: 0 };
  private nameSize = 1;
  /** Земли, чьи названия сейчас помещаются, и масштаб, для которого это посчитано. */
  private named = { scale: 0, ids: new Set<RegionId>() };

  constructor(
    private onReady: () => void,
    /** Где тесно, от ярлыка остаётся один флаг. */
    private folding: boolean,
  ) {}

  get empty() {
    return !this.pins.length;
  }
  /** Картинки устарели: загрузился флаг или сменилась плотность экрана. */
  reset = () => {
    this.drawn = 0;
  };
  private refresh = () => {
    this.reset();
    this.onReady();
  };
  /** Загрузился шрифт: у ярлыков другая ширина. */
  remeasure() {
    const posts = this.pins.map((pin) => pin.post);
    this.pins = [];
    this.key = '';
    this.set(posts);
    this.reset();
  }

  /** Новое состояние партии. Заново считаем только ярлыки, которые изменились: обычно это одно число. */
  set(posts: Post[]) {
    const key = JSON.stringify(posts);
    if (key === this.key) return;
    this.key = key;
    this.ctx.font = font(FONT);
    const was = new Map(this.pins.map((pin) => [postKey(pin.post), pin]));
    this.pins = posts.map((post, index) => {
      const look = JSON.stringify([post.name, post.armies, post.split, post.seat, post.snow, post.cut]);
      const old = was.get(postKey(post));
      was.delete(postKey(post));
      if (old?.look === look) return Object.assign(old, { post, index });
      return { ...this.layout(post), index, look, name: old?.name, dot: old?.dot, old: old?.label ?? old?.old };
    });
    // соседей разводим заново, только если у ярлыков поменялись размеры
    const shape = this.pins.map(({ post, rect }) => [postKey(post), rect.left, rect.top, rect.right, rect.bottom].join()).join(';');
    if (shape === this.shape) return;
    this.shape = shape;
    this.spread = null;
  }

  private layout(post: Post) {
    const { seat, armies, split } = post;
    const rows = armies.map((army): Row => {
      const own = !!seat?.held && army.side === seat.side;
      const portrait = own && seat.side === 'R';
      const radius = portrait ? 11.5 : own ? (seat.power ? 9.5 : 7) : FLAG;
      const text = armyText(army);
      // место под все цифры одинаковое: число сменилось — ярлык и соседи не дрогнут
      const width = this.ctx.measureText(text.replace(/\d/g, '0')).width;
      const power = text && army.power ? `×${army.power.toFixed(2).replace('.', ',')}` : '';
      return { side: army.side, text, power, weak: tint(army.power ?? 1), color: army.color, radius, gold: own, portrait, grey: false, x: 0, y: 0, right: radius + ring(own) + (text ? 2.5 + width + (power ? 2 + POWER_WIDTH : 0) + 5 : 0) };
    });
    const columns = split ? [rows.slice(0, split), rows.slice(split)] : [rows];
    if (seat && !seat.held) {
      const radius = seat.power ? 9 : 7;
      // флаг потерянной столицы — над столбиком её хозяина
      const own = columns.find((column) => column.some((row) => row.side === seat.side)) ?? columns[0];
      own.push({ side: seat.side, text: '', power: '', weak: '', color: '', radius, gold: false, portrait: false, grey: true, x: 0, y: 0, right: radius + ring(false) });
    }
    // пустая земля: ярлыка нет, видно только название
    if (!columns[0].length) return { post, rows, rect: { left: 0, right: 0, top: 0, bottom: -NAME / 2 }, half: this.ctx.measureText(post.name).width / 2 };
    const half = (row: Row) => Math.max(row.radius + ring(row.gold), row.text ? PILL / 2 : 0);
    // треуголка выше портрета: следующей строке нужно место над ней
    const tall = (row: Row) => half(row) + (row.portrait ? 7.5 : 0);
    const boxes = columns.map((column) => {
      column.forEach((row, i) => (row.y = i ? column[i - 1].y - tall(column[i - 1]) - half(row) - GAP : 0));
      const last = column.at(-1)!;
      return { left: -Math.max(...column.map((row) => row.radius + ring(row.gold))), right: Math.max(...column.map((row) => row.right)), top: last.y - half(last), bottom: half(column[0]) };
    });
    // с одной стороны черты армий меньше — они встают посередине, напротив чужого столбика
    if (split) {
      const middle = (box: Rect) => (box.top + box.bottom) / 2;
      const low = boxes[0].bottom - boxes[0].top < boxes[1].bottom - boxes[1].top ? 0 : 1;
      const shift = middle(boxes[1 - low]) - middle(boxes[low]);
      for (const row of columns[low]) row.y += shift;
      boxes[low].top += shift;
      boxes[low].bottom += shift;
    }
    // место земли на карте — середина нижней строки, а у поделённого края — черта
    const shifts = split ? [-SIDE - boxes[0].right, SIDE - boxes[1].left] : [-(boxes[0].left + boxes[0].right) / 2];
    // армии одной стороны стоят друг под другом по общей середине, какой бы ширины ни были числа
    columns.forEach((column, i) => {
      const middle = shifts[i] + (boxes[i].left + boxes[i].right) / 2;
      for (const row of column) row.x = middle - (row.right - row.radius - ring(row.gold)) / 2;
    });
    const rect = { left: boxes[0].left + shifts[0], right: boxes.at(-1)!.right + shifts.at(-1)!, top: Math.min(...boxes.map((box) => box.top)), bottom: Math.max(...boxes.map((box) => box.bottom)) };
    return { post, rows: columns.flat(), rect, half: this.ctx.measureText(post.name).width / 2 };
  }

  /** Место на листе под картинку с такими краями. */
  private cut({ left, top, right, bottom }: Rect, k: number, old?: Sprite): Sprite {
    const [w, h] = [Math.ceil((right - left) * k), Math.ceil((bottom - top) * k)];
    const [ox, oy] = [-left * k, -top * k];
    if (old && w <= old.w && h <= old.h) return { ...old, ox, oy };
    const { free } = this;
    if (free.x + w > this.sheet.width) this.free = { x: 0, y: free.y + free.tall + 1, tall: 0 };
    const { x, y, tall } = this.free;
    this.free = { x: x + w + 1, y, tall: Math.max(tall, h) };
    return { sx: x, sy: y, w, h, ox, oy };
  }
  private cutLabel(pin: Pin, k: number, old?: Sprite) {
    const { rect, rows, post } = pin;
    const hat = rows.some((row) => row.portrait) ? 16 : 2;
    return this.cut({ left: rect.left - (hat > 2 ? 6 : 2), right: rect.right + (badge(post) ? 15 : 3), top: post.cut || (post.split && badge(post)) ? crown(pin) - 16 : rect.top - Math.max(hat, badge(post) ? 6 : 0), bottom: rect.bottom + 3 }, k, old);
  }
  /** Сворачиваются только простые ярлыки: столицы, столбики, десанты и окружённые видны всегда. */
  private folds = ({ rows, post }: Pin) => this.folding && rows.length === 1 && !post.rank && !post.cut;
  private rectOf = (pin: Pin, scale: number) => (this.spread!.folded(pin.index, scale) ? DOT : pin.rect);
  private get bottom() {
    return this.free.y + this.free.tall + 1;
  }

  /** Лист с картинками всех ярлыков и названий в точках экрана. */
  private print(size: number) {
    const k = size * devicePixelRatio;
    // названия читают вблизи: они вместе с ярлыками не уменьшаются
    const n = this.nameSize * devicePixelRatio;
    this.sheet.width = Math.min(4096, 1024 * Math.ceil(devicePixelRatio));
    this.free = { x: 0, y: 0, tall: 0 };
    for (const pin of this.pins) {
      pin.label = this.cutLabel(pin, k);
      pin.dot = this.cut({ left: DOT.left - 1, right: DOT.right + 1, top: DOT.top - 1, bottom: DOT.bottom + 3 }, k);
      pin.name = this.cut({ left: -pin.half - 3, right: pin.half + 3, top: 0, bottom: NAME * 1.5 }, n);
    }
    // запас внизу — для ярлыков, которые вырастут
    this.sheet.height = this.bottom + Math.ceil(80 * k);
    const g = this.sheet.getContext('2d')!;
    for (const pin of this.pins) {
      const { label, name, post } = pin;
      this.drawLabel(g, pin, label!, k);
      this.drawDot(g, pin, k);
      g.setTransform(n, 0, 0, n, name!.sx + name!.ox, name!.sy + name!.oy);
      g.font = font(NAME);
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 3;
      g.strokeStyle = '#f3f6f2';
      g.strokeText(post.name, 0, NAME);
      g.fillStyle = '#1c2621';
      g.fillText(post.name, 0, NAME);
    }
    this.drawn = size;
  }

  /** Перерисовывает на листе только изменившиеся ярлыки. */
  private patch(size: number) {
    const k = this.drawn * devicePixelRatio;
    const g = this.sheet.getContext('2d')!;
    for (const pin of this.pins) {
      if (pin.label) continue;
      const cell = this.cutLabel(pin, k, pin.old);
      // новая земля или на листе кончилось место
      if (!pin.name || this.bottom > this.sheet.height) return this.print(size);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(cell.sx, cell.sy, cell.w, cell.h);
      this.drawLabel(g, pin, cell, k);
      const dot = pin.dot!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(dot.sx, dot.sy, dot.w, dot.h);
      this.drawDot(g, pin, k);
      pin.label = cell;
    }
  }

  private drawDot(g: CanvasRenderingContext2D, { rows: [row], dot }: Pin, k: number) {
    if (!row) return;
    const { sx, sy, ox, oy } = dot!;
    g.setTransform(k, 0, 0, k, sx + ox, sy + oy);
    for (const [y, color] of [[1, 'rgba(0,0,0,.25)'], [0, '#fff']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, y, FLAG + 1, 0, Math.PI * 2);
      g.fill();
    }
    this.drawFace(g, { ...row, y: 0, radius: FLAG, portrait: false });
  }

  private drawLabel(g: CanvasRenderingContext2D, pin: Pin, { sx, sy, ox, oy }: Sprite, k: number) {
    const { rows, rect, post } = pin;
    if (!rows.length) return;
    g.setTransform(k, 0, 0, k, sx + ox, sy + oy);
    const disc = (y: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, y, r, 0, Math.PI * 2);
      g.fill();
    };
    if (post.split) {
      // черта между врагами
      g.lineCap = 'round';
      for (const [color, width] of [['#fff', 4], ['#1c2621', 2]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(0, badge(post) ? crown(pin) : rect.top);
        g.lineTo(0, rect.bottom);
        g.stroke();
      }
    }
    // верхние строки ложатся первыми: нижняя, главная, поверх них
    for (const row of [...rows].reverse()) {
      const { x, y, radius, gold, right } = row;
      g.save();
      g.translate(x, 0);
      const pill = (grow: number, shift: number) => {
        // правый край скруглён, левый прячется под флагом
        const r = PILL / 2 - 1 + grow;
        g.beginPath();
        g.moveTo(0, y - r + shift);
        g.arc(right - PILL / 2 + 1, y + shift, r, -Math.PI / 2, Math.PI / 2);
        g.lineTo(0, y + r + shift);
        g.fill();
      };
      g.fillStyle = 'rgba(0,0,0,.25)';
      if (row.text) pill(1, 1);
      disc(y + 1, radius + ring(gold), 'rgba(0,0,0,.25)');
      if (row.text) {
        g.fillStyle = '#fff';
        pill(1, 0);
        g.fillStyle = row.color;
        pill(0, 0);
        g.fillStyle = '#fff';
        g.font = font(FONT);
        g.textAlign = 'left';
        g.fillText(row.text, radius + ring(gold) + 2.5, y + FONT * 0.36);
        if (row.power) {
          g.fillStyle = row.weak;
          g.font = font(POWER);
          g.textAlign = 'right';
          g.fillText(row.power, right - 4.5, y + POWER * 0.36);
        }
      }
      disc(y, radius + ring(gold), gold ? GOLD : '#fff');
      this.drawFace(g, row);
      g.restore();
    }
    const mark = badge(post);
    if (mark) {
      g.save();
      // окружение — по центру над всеми армиями, у поделённого края — на верхушке черты; снежинка — в углу
      if (post.split) g.translate(-6.5, crown(pin) - 14);
      else if (post.cut) g.translate((rect.left + rect.right) / 2 - 6.5, crown(pin) - 14);
      else g.translate(rect.right - 1, rect.top - 5);
      g.scale(13 / 24, 13 / 24);
      g.lineCap = g.lineJoin = 'round';
      for (const [color, width] of [['#fff', 7], [mark.color, 2.8]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke(new Path2D(PATHS[mark.icon]));
      }
      g.restore();
    }
  }

  /** Флаг кружком; у Романа — портрет в треуголке. */
  private drawFace(g: CanvasRenderingContext2D, { side, y, radius: r, portrait, grey }: Row) {
    const url = portrait ? face : flagUrl(side);
    const img = url && picture(url, this.refresh);
    g.save();
    g.beginPath();
    g.arc(0, y, r, 0, Math.PI * 2);
    g.clip();
    g.imageSmoothingQuality = 'high';
    if (img) {
      g.globalAlpha = grey ? 0.55 : 1;
      g.drawImage(img, -r, y - r, r * 2, r * 2);
      if (grey) {
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'saturation';
        g.fillStyle = '#888';
        g.fillRect(-r, y - r, r * 2, r * 2);
      }
    } else {
      // у ничьих земель флага нет
      g.fillStyle = FACTIONS.NEU.color;
      g.fillRect(-r, y - r, r * 2, r * 2);
    }
    g.restore();
    if (!portrait) return;
    g.save();
    g.translate(-r * 1.35, y - r * 1.95);
    g.scale((r * 2.7) / 210, (r * 2.7) / 210);
    const felt = g.createLinearGradient(0, 11, 0, 86);
    felt.addColorStop(0, '#3a3a3a');
    felt.addColorStop(0.55, '#151515');
    felt.addColorStop(1, '#050505');
    g.fillStyle = felt;
    g.fill(new Path2D(HAT));
    g.strokeStyle = GOLD;
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.stroke(new Path2D(BRAID));
    g.fillStyle = GOLD;
    g.fillRect(77, 36, 7, 38);
    for (const [size, color] of [[12, '#1f3a93'], [8, '#fff'], [4, '#c8102e']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(80.5, 40, size, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  /** Где сейчас ярлык, в пикселях окна. */
  private spot({ index, post }: Pin, { scale, left, top }: Frame) {
    const [dx, dy] = this.spread!.at(index, scale);
    return { x: post.x * scale + dx - left, y: post.y * scale + dy - top };
  }

  /** Названия, которые не налезают ни на ярлыки, ни друг на друга; важные земли первыми. */
  private fitting(frame: Frame, size: number) {
    if (this.named.scale === frame.scale) return this.named.ids;
    const n = this.nameSize;
    const box = (pin: Pin) => ({ ...this.spot(pin, frame), pin });
    const labels = this.pins.map(box).map(({ x, y, pin }) => ({ x, y, rect: this.rectOf(pin, frame.scale) })).map(({ x, y, rect }) => [x + rect.left * size, y + rect.top * size, x + rect.right * size, y + rect.bottom * size]);
    const ids = new Set<RegionId>();
    // пара пикселей внахлёст чтению не мешает
    const clash = (a: number[], b: number[]) => a[0] + 3 < b[2] && b[0] + 3 < a[2] && a[1] + 3 < b[3] && b[1] + 3 < a[3];
    for (const pin of [...this.pins].reverse()) {
      if (!pin.post.name) continue;
      const { x, y } = this.spot(pin, frame);
      const top = y + (this.rectOf(pin, frame.scale).bottom + 1) * size;
      const name = [x - pin.half * n, top, x + pin.half * n, top + NAME * 1.25 * n];
      if (labels.some((other) => clash(name, other))) continue;
      labels.push(name);
      ids.add(pin.post.id);
    }
    this.named = { scale: frame.scale, ids };
    return ids;
  }

  /** Рисует на листе то, что изменилось, и разводит соседей. Можно вызвать заранее: тогда кадр не задержится. */
  prepare(scale: number, { size, sizeAt, nameSize, still }: Look) {
    if (this.empty) return;
    if (nameSize !== this.nameSize) this.drawn = this.named.scale = 0;
    this.nameSize = nameSize;
    // пока масштаб меняется, лист только сжимаем; начисто — когда остановились
    if (!this.drawn || (still && Math.abs(this.drawn / size - 1) > 0.005)) this.print(size);
    else this.patch(size);
    const key = [0.3, 1, 4].map(sizeAt).join();
    if (!this.spread || (still && key !== this.spreadKey)) {
      this.spreadKey = key;
      this.named.scale = 0;
      this.spread = new Spread(this.pins.map((pin) => pin.post), this.pins.map((pin) => pin.rect), sizeAt, this.pins.map((pin) => (this.folds(pin) ? DOT : undefined)));
    }
    this.spread.at(0, scale);
  }

  /** Кладёт ярлыки на холст карты. `from` — откуда они вылетают, `way` — какую часть пути прошли. */
  draw(ctx: CanvasRenderingContext2D, frame: Frame, look: Look, way = 1, from?: (id: RegionId) => Point | undefined) {
    if (this.empty) return;
    const { scale, left, top } = frame;
    const { size } = look;
    this.prepare(scale, look);
    const still = look.still && way === 1;
    // пока масштаб меняется, хватает прежнего списка
    const readable = way < 1 ? null : still || !this.named.scale ? this.fitting(frame, size) : this.named.ids;
    const dpr = devicePixelRatio;
    const { width, height } = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const q = size / this.drawn;
    const [ox, oy] = [left * dpr, top * dpr];
    const put = ({ sx, sy, w, h, ox: cx, oy: cy }: Sprite, x: number, y: number, q: number) => {
      let [px, py] = [x * dpr - cx * q, y * dpr - cy * q];
      // по целым точкам карты, а не окна: тогда при сдвиге ярлык едет вместе с землёй и не дрожит
      if (still) [px, py] = [Math.round(px + ox) - Math.round(ox), Math.round(py + oy) - Math.round(oy)];
      if (px > width || py > height || px + w * q < 0 || py + h * q < 0) return;
      ctx.drawImage(this.sheet, sx, sy, w, h, px, py, w * q, h * q);
    };
    for (const pin of this.pins) {
      let { x, y } = this.spot(pin, frame);
      const start = way < 1 ? from?.(pin.post.id) : undefined;
      if (start) [x, y] = [start.x + (x - start.x) * way, start.y + (y - start.y) * way];
      ctx.globalAlpha = (pin.post.dim ? 0.55 : 1) * way;
      if (readable?.has(pin.post.id)) put(pin.name!, x, y + (this.rectOf(pin, scale).bottom + 1) * size, 1);
      if (pin.rows.length) put(this.spread!.folded(pin.index, scale) ? pin.dot! : pin.label!, x, y, q);
    }
    ctx.globalAlpha = 1;
  }

  /** Где сейчас метка края, в который входит земля. */
  spotOf = (id: RegionId, frame: Frame): Point | undefined => {
    const pin = this.spread && this.pins.find(({ post }) => post.landing === undefined && (post.lands ?? [post.id]).includes(id));
    return pin ? this.spot(pin, frame) : undefined;
  };

  /** Где на отрезке от a до b остановиться, чтобы конец не спрятался под ярлыком. Точки — в пикселях карты. */
  stopBefore([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number], frame: Frame, size: number, gap: number): [number, number] {
    const length = Math.hypot(bx - ax, by - ay);
    if (!this.spread || !length) return [bx, by];
    // считается в каждом кадре, поэтому сразу оставляем только ярлыки рядом с концом
    const near: Rect[] = [];
    for (const pin of this.pins) {
      const at = this.spot(pin, frame);
      const [x, y] = [at.x + frame.left, at.y + frame.top];
      if (Math.abs(x - bx) > length / 2 + 90 || Math.abs(y - by) > length / 2 + 90) continue;
      const { left, right, top, bottom } = this.rectOf(pin, frame.scale);
      near.push({ left: x + left * size - gap, right: x + right * size + gap, top: y + top * size - gap, bottom: y + bottom * size + gap });
    }
    const covers = (x: number, y: number) => near.some((box) => x > box.left && x < box.right && y > box.top && y < box.bottom);
    // соседи стоят тесно: дальше середины не отступаем
    let back = 0;
    while (back < length / 2 && covers(bx - ((bx - ax) * back) / length, by - ((by - ay) * back) / length)) back += 1;
    const way = 1 - Math.min(back, length / 2) / length;
    return [ax + (bx - ax) * way, ay + (by - ay) * way];
  }

  /** Ярлык, на который попали; `slack` — на сколько пикселей можно промахнуться. */
  hit(x: number, y: number, frame: Frame, size: number, slack: number): Post | null {
    if (!this.spread) return null;
    for (const pin of [...this.pins].reverse()) {
      const at = this.spot(pin, frame);
      const { left, right, top, bottom } = this.rectOf(pin, frame.scale);
      if (x > at.x + left * size - slack && x < at.x + right * size + slack && y > at.y + top * size - slack && y < at.y + bottom * size + slack) return pin.post;
    }
    return null;
  }
}
