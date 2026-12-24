import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GLIDE, type Inset } from '../map/view';
import type { Layout } from './useLayout';

/**
 * Боковая панель выезжает поверх карты: карта всегда занимает всё место, поэтому при анимации ничего не перерисовывается.
 * on — открыта, off — за краем экрана, slim — спрятана, и приказы лежат дощечкой на карте.
 */
export function usePanel(layout: Layout, hidden: boolean) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<'on' | 'off' | 'slim'>(hidden ? 'slim' : 'on');
  const [sliding, setSliding] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const settled = hidden ? state === 'slim' : state === 'on';
  useLayoutEffect(() => {
    if (settled) return;
    if (hidden) {
      setSliding(true);
      setState('off');
      const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const timer = setTimeout(() => setState('slim'), quick ? 0 : GLIDE);
      return () => clearTimeout(timer);
    }
    if (state === 'slim') return setState('off');
    // панель уже за краем: теперь пусть выезжает
    ref.current?.getBoundingClientRect();
    setSliding(true);
    setState('on');
  }, [hidden, state, settled]);
  useEffect(() => {
    if (!sliding || !settled) return;
    const timer = setTimeout(() => setSliding(false), GLIDE);
    return () => clearTimeout(timer);
  }, [sliding, settled]);

  // размер открытой панели; дощечка не в счёт
  const slim = state === 'slim';
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || slim) return;
    const measure = () => setSize((was) => (was.w === el.offsetWidth && was.h === el.offsetHeight ? was : { w: el.offsetWidth, h: el.offsetHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [slim, layout]);

  const under = layout === 'tablet';
  const cover = state === 'on' && layout !== 'phone';
  const right = cover && !under ? size.w : 0;
  const bottom = cover && under ? size.h : 0;
  const inset = useMemo<Inset>(() => ({ right, bottom }), [right, bottom]);
  return { ref, state, sliding, inset };
}
