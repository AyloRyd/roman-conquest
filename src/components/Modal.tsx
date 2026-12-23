import type { ReactNode } from 'react';
import face from '../assets/face.jpg?inline';

export interface ModalProps {
  title: string;
  text?: string;
  /** Правила: разделы со строками «значок текст». С ними окно шире и с крестиком. */
  sections?: { title: string; text: string }[];
  button: string;
  onOk: () => void;
  extra?: { label: string; onClick: () => void };
  /** Настройки под заголовком. */
  children?: ReactNode;
}

/** Строка правил «🎯 Цель: …»: значок отдельно, начало до двоеточия или тире — жирным. */
function RuleLine({ line }: { line: string }) {
  const [icon, ...words] = line.split(' ');
  const rest = words.join(' ');
  const cut = rest.search(/: | — /);
  const lead = cut > 0 && cut < 34 ? rest.slice(0, cut) : '';
  return (
    <li>
      <span className="ic" aria-hidden="true">
        {icon}
      </span>
      <span>
        {lead && <b>{lead}</b>}
        {lead ? rest.slice(cut) : rest}
      </span>
    </li>
  );
}

export function Modal({ title, text, sections, button, onOk, extra, children }: ModalProps) {
  return (
    <div className="modal open" role="dialog" aria-modal="true" aria-label={title}>
      <div className={sections ? 'box wide' : 'box'}>
        {sections && (
          <button className="close" aria-label="Закрыть" onClick={onOk}>
            ✕
          </button>
        )}
        <img className="avatar" src={face} alt="" />
        <h3>{title}</h3>
        {text && <p>{text}</p>}
        {children}
        {sections?.map((section) => (
          <section className="rules" key={section.title}>
            <h4>{section.title}</h4>
            <ul>
              {section.text
                .split('\n')
                .filter(Boolean)
                .map((line) => (
                  <RuleLine key={line} line={line} />
                ))}
            </ul>
          </section>
        ))}
        <button className="big" onClick={onOk}>
          {button}
        </button>
        {extra && (
          <button className="big sec" onClick={extra.onClick}>
            {extra.label}
          </button>
        )}
      </div>
    </div>
  );
}
