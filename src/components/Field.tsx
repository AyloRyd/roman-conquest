import { type CSSProperties, type Dispatch, type ReactNode, useEffect, useRef, useState } from 'react';
import { loadHidden, saveHidden } from '../game/storage';
import { me } from '../game/engine';
import { landsOf, sideOf } from '../game/diplomacy';
import type { Action, FactionId, GameState, Notice, RegionId, Side } from '../game/types';
import { docked, useLayout } from '../hooks/useLayout';
import { usePanel } from '../hooks/usePanel';
import { Chronicle } from './Chronicle';
import { Dock, type Tab, type TabId, Tabs } from './Dock';
import { GameMap } from './GameMap';
import { Icon } from './Icon';
import { Orders } from './Orders';
import { Powers, Staff } from './Staff';
import { mark, NO_SUPPLY, supplied } from './Supply';
import { Toast } from './Toast';
import { TopBar } from './TopBar';
import { WarLetter } from './WarLetter';
import { Wars } from './Wars';

/** Что открыто рядом с картой: закладка и, на телефоне, шторка с ней. */
export function useDesk(first: TabId) {
  const layout = useLayout();
  const [tab, setTab] = useState<TabId>(first);
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(loadHidden);
  const toggle = () => {
    setHidden(!hidden);
    saveHidden(!hidden);
  };
  const noRight = layout !== 'phone' && hidden;
  return { layout, tab, setTab, sheet, setSheet, noRight, toggle, chatOpen: tab === 'chat' && ((docked(layout) && !noRight) || sheet) };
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

const TABS: TabId[] = ['chat', 'powers', 'staff', 'log'];
/** На телефоне закладки под картой: чат последним. */
const PHONE_TABS: TabId[] = ['powers', 'staff', 'log', 'chat'];

/** Панель ничего не закрывает. */
const CLEAR = { right: 0, bottom: 0 };

/** Экран партии: карта на столе в шатре, вокруг неё приказы, державы, штаб, летопись и чат. */
export function Field({ desk, game, shown = game, dispatch, viewer = me(game), names, waiting, notice, chat, offers, onMenu, children }: Props) {
  const { layout, tab, setTab, sheet, setSheet, noRight, toggle } = desk;
  const [bare, setBare] = useState(false);
  const panel = usePanel(layout, noRight);
  const slim = panel.state === 'slim';
  const inset = bare ? CLEAR : panel.inset;
  // режим «Дипломатия» и выбранная в нём страна живут только на этом экране: партию они не меняют
  const [diploOn, setDiploOn] = useState(false);
  const [picked, setPicked] = useState<Side | null>(null);
  const diplo = diploOn && game.scenario !== 'egypt';
  const country = diplo && picked && landsOf(game, picked).length ? picked : null;
  /** Открыть режим: сразу со страной той земли, на которую смотрели. */
  const toggleDiplo = () => {
    const id = shown.viewed ?? shown.selected;
    setPicked(id && sideOf(game, id));
    setDiploOn(!diplo);
  };
  const [supply, setSupply] = useState(NO_SUPPLY);
  const drafting = !diplo && !waiting && viewer === me(game) && supply.draft && supply.draft.id === (shown.selected ?? shown.viewed);
  const tap = (region: RegionId | null) => {
    if (drafting) return region ? setSupply(mark(shown, viewer!, supply, region)) : undefined;
    if (diplo) setPicked(region && sideOf(game, region));
    else dispatch(region ? { type: 'tap', region } : { type: 'deselect' });
  };

  /** Escape: сначала закрывает панель, потом снимает выбор на карте. Окна поверх карты разбираются сами. */
  const escape = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    escape.current = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.modal')) return;
      if (e.target instanceof HTMLElement && e.target.matches('textarea, input:not([type=range])')) return e.target.blur();
      if (sheet && !docked(layout)) setSheet(false);
      else if (drafting) setSupply({ on: true, draft: null });
      else if (diplo) setPicked(null);
      else if (shown.selected || shown.viewed) dispatch({ type: 'deselect' });
      else if (shown.party) dispatch({ type: 'party' });
    };
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => escape.current(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);

  const all: Record<TabId, Tab | null> = {
    powers: { id: 'powers', title: 'Державы', icon: 'flag', body: <Powers game={game} viewer={viewer} names={names} /> },
    staff: { id: 'staff', title: 'Штаб', icon: 'target', body: <Staff game={game} viewer={viewer} /> },
    log: { id: 'log', title: 'Летопись', icon: 'scroll', body: <Chronicle log={game.log} /> },
    chat: chat ? { id: 'chat', title: 'Чат', icon: 'chat', badge: chat.unread, body: chat.body } : null,
  };
  const beside = docked(layout);
  const tabs = (beside ? TABS : PHONE_TABS).map((id) => all[id]).filter((t) => t !== null);
  const open = (id: TabId) => {
    setTab(id);
    setSheet(true);
  };

  return (
    <div
      className={['app', layout, bare && 'bare', noRight && 'no-right', panel.sliding && 'sliding'].filter(Boolean).join(' ')}
      style={{ '--panel-x': `${inset.right}px`, '--panel-y': `${inset.bottom}px` } as CSSProperties}
    >
      {!bare && <TopBar game={game} viewer={viewer} onMenu={onMenu} />}
      <main className="stage">
        <GameMap key={game.scenario} game={shown} bare={bare} viewer={viewer} onToggleBare={() => setBare(!bare)} onTap={tap} diplo={diplo} onToggleDiplo={toggleDiplo} country={country} supply={diplo ? null : supplied(shown, viewer, supply)} inset={inset} onOpenLog={beside ? undefined : () => open('log')} />
        {!bare && layout !== 'phone' && (
          <button className="handle" aria-label={noRight ? 'Показать панель' : 'Спрятать панель'} aria-expanded={!noRight} onClick={() => toggle()}>
            <Icon name={noRight ? 'back' : 'next'} />
            {noRight && beside && !!chat?.unread && <span className="badge">{chat.unread > 9 ? '9+' : chat.unread}</span>}
          </button>
        )}
        {!bare && viewer && <Wars game={game} viewer={viewer} active={!waiting && !game.over && viewer === me(game)} dispatch={dispatch} />}
        {!bare && <Toast notice={notice} />}
      </main>
      {!bare && (
        <aside ref={panel.ref} className={panel.state === 'on' ? 'side' : `side ${panel.state}`} inert={panel.state === 'off'}>
          {offers}
          <Orders
            game={shown}
            dispatch={dispatch}
            viewer={viewer}
            waiting={waiting}
            diplo={diplo}
            onToggleDiplo={toggleDiplo}
            country={country}
            supply={supply}
            onSupply={setSupply}
            roomy={layout === 'tablet' && !slim}
            tabs={beside ? undefined : <Tabs tabs={tabs} active={sheet ? tab : null} onPick={open} />}
          />
          {beside && !slim && <Dock tabs={tabs} active={tab} onPick={setTab} />}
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
      <WarLetter game={game} viewer={viewer} />
      {children}
    </div>
  );
}
