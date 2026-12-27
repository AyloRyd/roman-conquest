import type { ChapterId } from '../game/chapters';
import type { RegionId } from '../game/types';
import raw from './map1800.json';

/** states — контуры государств (Франция из пяти провинций — одна линия вокруг всех), inner — границы провинций внутри них, unions — то же внутри объединений Романа. */
/** states7 и inner7 — то же для 1756 года, eras — для сценариев из `chapters.ts`. */
export const MAP = raw as unknown as { land: string; lakes: string; reg: Record<RegionId, { d: string }>; states: Record<string, string>; inner: Record<string, string>; states7: Record<string, string>; inner7: Record<string, string>; unions: Record<string, string>; eras: Record<ChapterId, { states: Record<string, string>; inner: Record<string, string> }> };
