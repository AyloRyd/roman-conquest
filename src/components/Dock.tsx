import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export type TabId = 'powers' | 'staff' | 'log' | 'chat';
export interface Tab {
  id: TabId;
  title: string;
  icon: IconName;
  badge?: number;
  body: ReactNode;
}

const Badge = ({ n }: { n?: number }) => (n ? <span className="badge">{n > 9 ? '9+' : n}</span> : null);

/** Кнопки-закладки: сами по себе внизу телефона или шапкой у панели. */
export const Tabs = ({ tabs, active, onPick }: { tabs: Tab[]; active: TabId | null; onPick: (id: TabId) => void }) => (
  <div className="tabs" role="tablist">
    {tabs.map((tab) => (
      <button key={tab.id} role="tab" aria-selected={tab.id === active} aria-label={tab.badge ? `${tab.title}, новых: ${tab.badge}` : tab.title} onClick={() => onPick(tab.id)}>
        <Icon name={tab.icon} />
        <span>{tab.title}</span>
        <Badge n={tab.badge} />
      </button>
    ))}
  </div>
);

/** Панель с закладками. С одной закладкой — просто раздел с заголовком. */
export function Dock({ tabs, active, onPick, onClose }: { tabs: Tab[]; active: TabId; onPick: (id: TabId) => void; onClose?: () => void }) {
  const tab = tabs.find((t) => t.id === active) ?? tabs[0];
  return (
    <section className="dock">
      <header>
        {tabs.length > 1 ? (
          <Tabs tabs={tabs} active={tab.id} onPick={onPick} />
        ) : (
          <h4>
            <Icon name={tab.icon} />
            {tab.title}
          </h4>
        )}
        {onClose && (
          <button className="round" aria-label="Закрыть" onClick={onClose}>
            <Icon name="close" />
          </button>
        )}
      </header>
      <div className={`dock-body ${tab.id}`} key={tab.id}>
        {tab.body}
      </div>
    </section>
  );
}
