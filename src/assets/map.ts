import type { RegionId } from '../game/types';
import raw from './map1800.json';

export const MAP = raw as unknown as { land: string; lakes: string; reg: Record<RegionId, { d: string }> };
