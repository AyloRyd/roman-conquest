import type { LogEntry } from '../game/types';
import { Icon, iconLine, plain } from './Icon';

/** Летопись: ходы — заголовками, события под ними со значками. */
export function Chronicle({ log }: { log: LogEntry[] }) {
  return (
    <div className="log">
      {log.map((entry) => {
        if (entry.kind === 'turn')
          return (
            <h5 key={entry.id}>
              {plain(entry.text)
                .split(' · ')
                .map((part) => (
                  <span key={part}>{part}</span>
                ))}
            </h5>
          );
        const { icon, text } = iconLine(entry.text);
        return (
          <p key={entry.id} className={entry.kind}>
            <Icon name={icon ?? (entry.kind === 'event' ? 'book' : 'drum')} />
            <span>{plain(text)}</span>
          </p>
        );
      })}
    </div>
  );
}
