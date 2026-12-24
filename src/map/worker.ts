import { makeCanvas, Painter } from './painter';
import type { Answer, Order } from './studio';

/** Фоновый поток: рисует плитки карты, не мешая ни странице, ни видеокарте. */
let painter: Painter;
const ops: Partial<Record<string, Extract<Order, { kind: 'ops' }>['ops']>> = {};
const sheets = new Map<number, { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D }>();
const answer = (message: Answer, transfer: Transferable[] = []) => postMessage(message, { transfer });

/** willReadFrequently — рисовать процессором: видеокарта в это время двигает карту. */
const sheetOf = (size: number) => {
  let sheet = sheets.get(size);
  if (!sheet) {
    const canvas = makeCanvas(size, size) as OffscreenCanvas;
    sheets.set(size, (sheet = { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! }));
  }
  return sheet;
};

addEventListener('message', ({ data }: MessageEvent<Order>) => {
  if (data.kind === 'outlines') {
    painter = new Painter(data.outlines);
    answer({ kind: 'bounds', bounds: painter.bounds });
  } else if (data.kind === 'ops') ops[data.layer] = data.ops;
  else {
    const { canvas, ctx } = sheetOf(data.sheet.size);
    painter.paint(ctx, ops[data.layer] ?? [], data.sheet);
    const picture = canvas.transferToImageBitmap();
    answer({ kind: 'tile', id: data.id, picture }, [picture]);
  }
});
