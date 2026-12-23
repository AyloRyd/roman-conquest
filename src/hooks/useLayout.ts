import { useEffect, useState } from 'react';

/**
 * phone  — карта, под ней приказы; остальное в шторке
 * strip  — телефон боком: приказы справа узкой колонкой
 * tablet — под картой стол из двух колонок
 * desktop — справа боковая панель
 * wide   — панели с обеих сторон карты
 */
export type Layout = 'phone' | 'strip' | 'tablet' | 'desktop' | 'wide';

const pick = (): Layout => {
  const { innerWidth: w, innerHeight: h } = window;
  if (h < 520 && w > h) return 'strip';
  if (w > h && w >= 1360) return 'wide';
  if (w > h && w >= 940) return 'desktop';
  return w >= 680 ? 'tablet' : 'phone';
};

/** Летопись, державы и чат видны рядом с картой, а не в шторке. */
export const docked = (layout: Layout) => layout !== 'phone' && layout !== 'strip';

export function useLayout() {
  const [layout, setLayout] = useState(pick);
  useEffect(() => {
    let width = window.innerWidth;
    const update = () => {
      // клавиатура телефона сжимает окно по высоте: раскладку из-за неё не меняем
      if (window.innerWidth === width && document.activeElement instanceof HTMLInputElement) return;
      width = window.innerWidth;
      setLayout(pick());
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return layout;
}
