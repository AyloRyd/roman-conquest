import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { RegionId } from '../game/types';
import type { Box } from '../map/camera';
import { type Inset, MapView, type Scene } from '../map/view';

/** Карта внутри `box`. `focus` — что показать в начале и по кнопке «Вся карта», `inset` — сколько карты закрыто панелью. */
export function useMapView(box: RefObject<HTMLElement | null>, scene: Scene, focus: Box, inset: Inset, onTap: (id: RegionId | null) => void) {
  const map = useRef<MapView | null>(null);
  const tap = useRef(onTap);
  useEffect(() => {
    tap.current = onTap;
  });
  useLayoutEffect(() => {
    const view = new MapView(box.current!, focus, (id) => tap.current(id));
    map.current = view;
    return () => {
      view.destroy();
      map.current = null;
    };
  }, [box, focus]);
  useLayoutEffect(() => map.current!.setInset(inset), [inset, focus]);
  useLayoutEffect(() => map.current!.set(scene), [scene, focus]);
  return map;
}
