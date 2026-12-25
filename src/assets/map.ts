import type { RegionId } from '../game/types';
import raw from './map1800.json';

/** states — контуры государств (Франция из пяти провинций — одна линия вокруг всех), inner — границы провинций внутри них, unions — то же внутри объединений Романа. */
export const MAP = raw as unknown as { land: string; lakes: string; reg: Record<RegionId, { d: string }>; states: Record<string, string>; inner: Record<string, string>; unions: Record<string, string> };
