import { type ReactNode, useEffect, useRef } from 'react';
import type { Side } from '../game/types';
import { Face } from './Flag';
import { Icon, iconLine, plain } from './Icon';

export interface ModalProps {
  title: string;
  text?: string;
  /** Правила: разделы со строками «значок текст». С ними окно шире и с крестиком. */
  sections?: { title: string; text: string }[];
  button: string;
  onOk: () => void;
  disabled?: boolean;
  /** Окно пошире: в нём карта. */
  roomy?: boolean;
  extra?: { label: string; onClick: () => void };
  /** Escape закрывает окно. У правил и меню это и так «Закрыть»; у остальных без этого Escape ничего не делает. */
  onEscape?: () => void;
  /** Чьё лицо на письме; по умолчанию Роман. */
  face?: Side;
  /** Настройки под заголовком. */
  children?: ReactNode;
}

/** Строка правил «🎯 Цель: …»: значок отдельно, начало до двоеточия или тире — жирным. */
function RuleLine({ line }: { line: string }) {
  const { icon, text } = iconLine(line);
  const rest = plain(text);
  const cut = rest.search(/: | — /);
  const lead = cut > 0 && cut < 34 ? rest.slice(0, cut) : '';
  return (
    <li>
      <Icon name={icon ?? 'book'} />
      <span>
        {lead && <b>{lead}</b>}
        {lead ? rest.slice(cut) : rest}
      </span>
    </li>
  );
}

export function Modal({ title, text, sections, button, disabled, roomy, onOk, onEscape = sections && onOk, extra, face = 'R', children }: ModalProps) {
  const root = useRef<HTMLDivElement>(null);
  const escape = useRef(onEscape);
  useEffect(() => {
    escape.current = onEscape;
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      // окон бывает несколько: отвечает только верхнее
      if (e.key !== 'Escape' || e.defaultPrevented || root.current !== [...document.querySelectorAll('.modal')].at(-1)) return;
      e.preventDefault();
      escape.current?.();
    };
    addEventListener('keydown', listen, true);
    return () => removeEventListener('keydown', listen, true);
  }, []);
  return (
    <div ref={root} className="modal" role="dialog" aria-modal="true" aria-label={plain(title)}>
      <div className={sections ? 'letter wide' : roomy ? 'letter roomy' : 'letter'}>
        <header>
          <Face side={face} />
          <h2>{plain(title)}</h2>
          {sections && (
            <button className="round" aria-label="Закрыть" onClick={onOk}>
              <Icon name="close" />
            </button>
          )}
        </header>
        <div className="letter-body">
          {children}
          {text &&
            text
              .split('\n')
              .filter(Boolean)
              .map((line) => <p key={line}>{plain(line)}</p>)}
          {sections?.map((section) => (
            <section className="rules" key={section.title}>
              {sections.length > 1 && <h3>{plain(section.title)}</h3>}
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
        </div>
        <footer>
          {extra && (
            <button className="quiet" onClick={extra.onClick}>
              {plain(extra.label)}
            </button>
          )}
          <button className="brass" disabled={disabled} onClick={onOk}>
            {plain(button)}
          </button>
        </footer>
      </div>
    </div>
  );
}
