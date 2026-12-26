import type { FactionId, RegionId, ScenarioId, Side } from './types';
import type { STORY } from './texts';

/** Историческая линия сценария: кто, когда и с кем воевал и чем это кончилось. Данные — в `seven.ts` и `napoleon.ts`. */
export interface History {
  /** Последний ход: подписан мир. */
  last: number;
  /** Кто воевал: только их дела меняют ход истории. */
  belligerents: Side[];
  /** Когда кто с кем воевал: [кто начал, на кого, с хода, по ход]. */
  wars: War[];
  /** Союзы и право прохода: [кто, с кем или к кому, с хода, по ход]. */
  allies: Term[];
  passages: Term[];
  /** Ход войны по землям. Чего здесь нет — всё время у своего хозяина. */
  course: Partial<Record<RegionId, Step[]>>;
  /** Без этих земель история идёт уже иначе. */
  key: RegionId[];
  chronicle: Note[];
  /** Чего каждая держава добивалась: что надо держать, когда подпишут мир, и какие земли не должны остаться у Романа. */
  aims: Partial<Record<FactionId, { lands: RegionId[]; free?: RegionId[]; text: string }>>;
  /** Сколько отрядов держава содержит, пока история идёт своим чередом: [с хода, сколько]. */
  strength: Partial<Record<FactionId, [number, number][]>>;
  /** Где армии стояли, пока ничего не брали: их видно на карте, и с ними приходится драться. */
  posts: Post[];
}
type Term = [Side, Side, number, number];
export type War = Term;

/** С этого хода землю держит `who` (NEU — её законный хозяин). */
export interface Step {
  turn: number;
  who: Side;
  /** Кто ещё отбивает её для него. */
  by?: FactionId;
  /** Чем это было в истории: строка летописи. */
  as?: string;
  /** Решающее дело: столько месяцев есть у компьютера, чтобы оно вышло; не вышло — история сворачивает. */
  decisive?: number;
  /** Сюжетное окно. */
  story?: keyof typeof STORY;
  /** Прежний хозяин уходит без боя: сам или по мирному договору. */
  leave?: 'march' | 'treaty';
  /** Армия не задерживается: в том же месяце идёт дальше. */
  through?: boolean;
  /** Какая доля уходящей армии погибла в пути или разошлась по домам. */
  loss?: number;
  /** Гарнизон переходит к новому хозяину. */
  join?: boolean;
}
/** Дело без взятых земель: строка летописи, если условие выполнено. */
export interface Note {
  turn: number;
  text: string;
  holds?: [RegionId, FactionId][];
  /** Столько отрядов теряет Берлин. */
  raid?: number;
  story?: keyof typeof STORY;
  /** Битва в этой земле: какую долю армии там и рядом теряет каждая сторона. */
  at?: RegionId;
  fight?: Partial<Record<FactionId, number>>;
}
export interface Post {
  f: FactionId;
  id: RegionId;
  from: number;
  to: number;
  size: number;
}

/** Сколько месяцев история ждёт опоздавших и насколько раньше срока можно начать. */
export const GRACE = 6;
export const EARLY = 3;
/** За сколько ходов до дела армия компьютера идёт к месту. */
export const LEAD = 4;
/** Сценарии, у которых есть историческая линия. */
export type Era = Exclude<ScenarioId, 'egypt'>;
