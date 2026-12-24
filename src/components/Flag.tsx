import type { Side } from '../game/types';
import { Portrait } from './Portrait';

/** Флаги 1803 года с Викисклада, уже вырезанные кружком (см. assets/flags/README.md). */
const FLAGS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/flags/*.webp', { eager: true, import: 'default' })).map(([path, url]) => [path.split('/').pop()!.replace('.webp', ''), url]),
);
export const flagUrl = (side: Side): string | undefined => FLAGS[side];

/** Флаг в кружке. Размер задаёт CSS-переменная --size. */
export const Flag = ({ side }: { side: Side }) => (
  <span className="flag" aria-hidden="true">
    {flagUrl(side) && <img src={flagUrl(side)} alt="" />}
  </span>
);

/** Лицо державы: у Романа портрет, у остальных флаг. */
export const Face = ({ side }: { side: Side }) => (side === 'R' ? <Portrait /> : <Flag side={side} />);
