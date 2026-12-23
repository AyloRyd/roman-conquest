import face from '../assets/face.jpg?inline';
import { BicorneShape } from './Bicorne';

/** Роман в треуголке: портрет в латунной раме. Размер задаёт CSS-переменная --size. */
export const Portrait = ({ hat = true }: { hat?: boolean }) => (
  <span className={hat ? 'portrait hat' : 'portrait'}>
    <img src={face} alt="Роман" draggable={false} />
    {hat && (
      <svg viewBox="0 0 210 100" aria-hidden="true">
        <BicorneShape />
      </svg>
    )}
  </span>
);
