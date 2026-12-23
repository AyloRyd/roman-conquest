import type { FactionId, Notice } from '../game/types';

/** Что из уведомления касается этого игрока; null — ничего. */
export const noticeText = (notice: Notice | null, viewer: FactionId | null) =>
  [notice?.text, ...(notice?.news ?? []).filter((n) => viewer && n.to.includes(viewer)).map((n) => n.text)].filter(Boolean).join('\n') || null;


/** key перезапускает CSS-анимацию для каждого нового сообщения. */
export const Toast = ({ notice }: { notice: { id: number; text: string | null } | null }) =>
  notice?.text && (
    <div key={notice.id} className={notice.text.length > 60 ? 'toast long' : 'toast'} role="status">
      {notice.text}
    </div>
  );
