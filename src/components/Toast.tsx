import type { FactionId, Notice, Side } from '../game/types';
import { Icon, iconLine, plain } from './Icon';

/** Войны, в которые этого игрока втянули другие: о них сообщает письмо, а не строка на пару секунд. */
export const warsOn = (notice: Notice | null, viewer: FactionId | null) =>
  (notice?.news ?? []).flatMap(({ text, war }) => {
    if (!viewer || !war || war.by === viewer) return [];
    const mine = war.pairs.filter((pair) => pair.includes(viewer));
    const foes = mine.map(([a, b]): Side => (a === viewer ? b : a));
    // attacked: воевать пришли ко мне, а не мой союзник потянул меня за собой
    return foes.length ? [{ text, foes, attacked: mine.some(([, b]) => b === viewer) }] : [];
  });

/** Что из уведомления касается этого игрока; null — ничего. */
export const noticeText = (notice: Notice | null, viewer: FactionId | null) =>
  [notice?.text, ...(notice?.news ?? []).filter((n) => viewer && n.to.includes(viewer) && !warsOn({ ...notice!, news: [n] }, viewer).length).map((n) => n.text)].filter(Boolean).join('\n') || null;

/** key перезапускает CSS-анимацию для каждого нового сообщения. */
export const Toast = ({ notice }: { notice: { id: number; text: string | null } | null }) =>
  notice?.text && (
    <div key={notice.id} className={notice.text.length > 60 ? 'toast long' : 'toast'} role="status">
      {notice.text.split('\n').map((line, i) => {
        const { icon, text } = iconLine(line);
        return (
          <p key={i}>
            {icon && <Icon name={icon} />}
            {/* в чате эмодзи — часть сообщения */}
            <span>{icon === 'chat' ? text : plain(text)}</span>
          </p>
        );
      })}
    </div>
  );
