import type { LogEntry } from '../game/types';

export function Chronicle({ log, open, onClose }: { log: LogEntry[]; open: boolean; onClose: () => void }) {
  return (
    <>
      <div className={open ? 'shade open' : 'shade'} onClick={onClose} />
      <section className={open ? 'sheet open' : 'sheet'} aria-hidden={!open}>
        <div className="grab" />
        <h4>
          📜 Летопись Романа <button onClick={onClose}>Закрыть</button>
        </h4>
        <ChronicleList log={log} />
      </section>
    </>
  );
}

export function ChronicleList({ log }: { log: LogEntry[] }) {
  return (
    <div className="log">
      {log.map((entry) => (
        <div key={entry.id} className={entry.kind}>
          {entry.text}
        </div>
      ))}
    </div>
  );
}
