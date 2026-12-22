import type { GameState } from '../game/types';

/** key перезапускает CSS-анимацию для каждого нового сообщения. */
export const Toast = ({ notice }: { notice: GameState['notice'] }) =>
  notice && (
    <div key={notice.id} className="toast" role="status">
      {notice.text}
    </div>
  );
