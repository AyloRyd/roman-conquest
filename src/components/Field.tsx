import { type Dispatch, type ReactNode, useCallback, useState } from 'react';
import { loadHidden, saveHidden } from '../game/storage';
import { me } from '../game/engine';
import type { Action, FactionId, GameState, Notice, RegionId } from '../game/types';
import { docked, type Layout, useLayout } from '../hooks/useLayout';
import { Chronicle } from './Chronicle';
import { Dock, type Tab, type TabId, Tabs } from './Dock';
import { GameMap } from './GameMap';
import { Icon } from './Icon';
import { Orders } from './Orders';
import { Powers, Staff } from './Staff';
import { Toast } from './Toast';
import { TopBar } from './TopBar';

/** Что открыто рядом с картой: закладка и, на телефоне, шторка с ней. */
export function useDesk(first: TabId) {
  const layout = useLayout();
  const [tab, setTab] = useState<TabId>(first);
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(loadHidden);
  const toggle = (name: 'left' | 'right') => {
    const next = hidden.includes(name) ? hidden.filter((x) => x !== name) : [...hidden, name];
    setHidden(next);
    saveHidden(next);
  };
  const noLeft = layout === 'wide' && hidden.includes('left');
  const noRight = layout !== 'phone' && hidden.includes('right');
  return { layout, tab, setTab, sheet, setSheet, noLeft, noRight, toggle, chatOpen: tab === 'chat' && ((docked(layout) && !noRight) || sheet) };
}

interface Props {
  desk: ReturnType<typeof useDesk>;
  /** Партия как есть: для летописи, держав и штаба. */
  game: GameState;
  /** Партия для карты и приказов: в чужой ход без чужого выделения. */
  shown?: GameState;
  dispatch: Dispatch<Action>;
  viewer?: FactionId | null;
  names?: Partial<Record<FactionId, string>>;
  waiting?: ReactNode;
  notice: { id: number; text: string | null } | Notice | null;
  /** Игра по сети: чат и предложения других игроков. */
  chat?: { unread: number; body: ReactNode };
  offers?: ReactNode;
  onMenu: () => void;
  children?: ReactNode;
}

const RIGHT: Record<Layout, TabId[]> = {
  phone: ['powers', 'staff', 'log', 'chat'],
  strip: ['powers', 'staff', 'log', 'chat'],
  tablet: ['chat', 'powers', 'staff', 'log'],
  desktop: ['chat', 'powers', 'staff', 'log'],
  // державы и летопись на широком экране стоят слева
  wide: ['chat', 'staff'],
};

/** Экран партии: карта на столе в шатре, вокруг неё приказы, державы, штаб, летопись и чат. */
export function Field({ desk, game, shown = game, dispatch, viewer = me(game), names, waiting, notice, chat, offers, onMenu, children }: Props) {
  const { layout, tab, setTab, sheet, setSheet, noLeft, noRight, toggle } = desk;
  const [bare, setBare] = useState(false);
  const tap = useCallback((region: RegionId | null) => dispatch(region ? { type: 'tap', region } : { type: 'deselect' }), [dispatch]);

  const all: Record<TabId, Tab | null> = {
    powers: { id: 'powers', title: 'Державы', icon: 'flag', body: <Powers game={game} viewer={viewer} names={names} /> },
    staff: { id: 'staff', title: 'Штаб', icon: 'target', body: <Staff game={game} viewer={viewer} /> },
    log: { id: 'log', title: 'Летопись', icon: 'scroll', body: <Chronicle log={game.log} /> },
    chat: chat ? { id: 'chat', title: 'Чат', icon: 'chat', badge: chat.unread, body: chat.body } : null,
  };
  const tabs = RIGHT[layout].map((id) => all[id]).filter((t) => t !== null);
  const beside = docked(layout);
  const open = (id: TabId) => {
    setTab(id);
    setSheet(true);
  };

  return (
    <div className={`app ${layout}${bare ? ' bare' : ''}${noLeft ? ' no-left' : ''}${noRight ? ' no-right' : ''}`}>
      {!bare && <TopBar game={game} viewer={viewer} onMenu={onMenu} />}
      <main className="stage">
        <GameMap key={game.scenario} game={shown} bare={bare} viewer={viewer} onToggleBare={() => setBare(!bare)} onTap={tap} onOpenLog={beside ? undefined : () => open('log')} />
        {!bare && layout === 'wide' && (
          <button className="handle at-left" aria-label={noLeft ? 'Показать левую панель' : 'Спрятать левую панель'} aria-expanded={!noLeft} onClick={() => toggle('left')}>
            <Icon name={noLeft ? 'next' : 'back'} />
          </button>
        )}
        {!bare && layout !== 'phone' && (
          <button className="handle at-right" aria-label={noRight ? 'Показать панель' : 'Спрятать панель'} aria-expanded={!noRight} onClick={() => toggle('right')}>
            <Icon name={noRight ? 'back' : 'next'} />
            {noRight && beside && !!chat?.unread && <span className="badge">{chat.unread > 9 ? '9+' : chat.unread}</span>}
          </button>
        )}
        {!bare && <Toast notice={notice} />}
      </main>
      {!bare && layout === 'wide' && !noLeft && (
        <aside className="left">
          <Dock tabs={[all.powers!]} active="powers" onPick={setTab} />
          <Dock tabs={[all.log!]} active="log" onPick={setTab} />
        </aside>
      )}
      {!bare && (
        <aside className={noRight ? 'side slim' : 'side'}>
          {offers}
          <Orders
            game={shown}
            dispatch={dispatch}
            viewer={viewer}
            waiting={waiting}
            roomy={layout === 'tablet' && !noRight}
            tabs={beside ? undefined : <Tabs tabs={tabs} active={sheet ? tab : null} onPick={open} />}
          />
          {beside && !noRight && <Dock tabs={tabs} active={tab} onPick={setTab} />}
        </aside>
      )}
      {!beside && sheet && (
        <>
          <div className="shade" onClick={() => setSheet(false)} />
          <div className="sheet" role="dialog" aria-label={all[tab]?.title}>
            <Dock tabs={tabs} active={tab} onPick={setTab} onClose={() => setSheet(false)} />
          </div>
        </>
      )}
      {children}
    </div>
  );
}
