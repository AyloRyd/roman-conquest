import { CAPITALS, REGIONS } from './data';
import { allied, atWar, landsOf, lawful, livingSides, ownerOf, sideName, sideOf } from './diplomacy';
import { AIMS, BELLIGERENTS, COURSE, EARLY, GRACE, KEY_LANDS, LAST_TURN, scheduled, SEVEN_ALLIES, type Step, stepOf, WARS } from './seven';
import type { FactionId, GameState, RegionId, Side } from './types';

/**
 * Историческая линия Семилетней войны: идёт ли партия как в учебнике и что по нему впереди.
 * Пока её держатся люди, компьютер тоже воюет по расписанию; сойдёт кто-то с неё — дальше каждый за себя.
 */
export const onCourse = (s: GameState) => s.scenario === 'seven' && !s.astray;
const human = (s: GameState, side: Side) => s.players.includes(side as FactionId) && !s.out.includes(side as FactionId);
const alive = (s: GameState, side: Side) => landsOf(s, side).length > 0;

/** Кто по расписанию держит землю. */
export const holder = (s: GameState, id: RegionId, step: Step | undefined): Side => (!step || step.who === 'NEU' ? lawful(s, id) : step.who);
/** Дела, которые по расписанию ждут прямо сейчас или вот-вот: земля ещё не у того, кто её должен взять. */
export interface Task {
  id: RegionId;
  step: Step;
  /** Кому земля достанется. */
  to: Side;
}
export function tasksOf(s: GameState, f: FactionId, lead: number): Task[] {
  return (Object.keys(COURSE) as RegionId[])
    .flatMap((id) => {
      const steps = COURSE[id]!.filter((x) => x.turn > s.turn && x.turn <= s.turn + lead);
      const now = stepOf(id, s.turn);
      return [...(now ? [now] : []), ...steps].map((step) => ({ id, step, to: holder(s, id, step) }));
    })
    .filter(({ id, step, to }) => (step.who === f || step.by === f) && !step.leave && sideOf(s, id) !== to && (step.turn > s.turn || atWar(s, f, sideOf(s, id))))
    .sort((a, b) => a.step.turn - b.step.turn);
}
/** Войны, которые держава по расписанию объявит сама в ближайшие ходы или уже опаздывает. */
export const warsAhead = (s: GameState, f: FactionId, lead: number) =>
  WARS.filter(([a, b, from, to]) => a === f && from <= s.turn + lead && to > s.turn && !atWar(s, a, b) && alive(s, b));

/** Почему история пошла другим путём; null — всё как в учебнике. */
export function deviation(s: GameState): string | null {
  const sides = livingSides(s);
  // лишние, забытые и затянувшиеся войны
  for (const [key, rel] of Object.entries(s.relations)) {
    if (rel !== 'war') continue;
    const [a, b] = key.split('|');
    if (!BELLIGERENTS.includes(a) && !BELLIGERENTS.includes(b)) continue;
    if (sides.includes(a) && sides.includes(b) && !scheduled(a, b, s.turn, EARLY, GRACE)) return `${sideName(a)} и ${sideName(b)} воюют, а в истории этой войны не было`;
  }
  for (const [a, b, from, to] of WARS)
    if (s.turn >= from + (human(s, a) ? GRACE : 0) && s.turn < to - EARLY && alive(s, a) && alive(s, b) && !atWar(s, a, b)) return `${sideName(a)} и ${sideName(b)} не воюют, хотя должны были`;
  for (const [a, b] of SEVEN_ALLIES) if ((human(s, a) || human(s, b)) && alive(s, a) && alive(s, b) && !allied(s, a, b)) return `${sideName(a)} и ${sideName(b)} больше не союзники`;
  // земли не у тех, у кого были
  for (const id of Object.keys(s.regions) as RegionId[]) {
    const side = sideOf(s, id);
    const steps = COURSE[id] ?? [];
    const home = lawful(s, id);
    if (side !== home) {
      const ok = steps.some((x, i) => holder(s, id, x) === side && x.turn - EARLY <= s.turn && s.turn <= (steps[i + 1]?.turn ?? LAST_TURN) + GRACE);
      // чужие дела вроде войны султана на Кавказе историю Европы не меняют
      if (!ok && (BELLIGERENTS.includes(side) || BELLIGERENTS.includes(home))) return `«${REGIONS[id].name}» теперь под властью: ${sideName(side)}`;
    }
    const now = stepOf(id, s.turn);
    if (!now || !KEY_LANDS.includes(id) || side === holder(s, id, now)) continue;
    // людям даём полгода, а у компьютера решающая битва либо выходит в срок, либо нет
    const people = [now.who, now.by ?? now.who, side].some((x) => human(s, x));
    if (s.turn >= now.turn + (people ? GRACE : (now.decisive ?? GRACE))) return `«${REGIONS[id].name}»: ${sideName(holder(s, id, now))} должна была взять эту землю, но её держит ${sideName(side)}`;
  }
  return null;
}

/** Добилась ли держава своего: все земли, за которые она воевала, у неё, и столица цела. */
export function aimMet(s: GameState, f: FactionId) {
  const aim = AIMS[f];
  return !!aim && s.regions[CAPITALS[f]!].owner === f && aim.lands.every((id) => s.regions[id].owner === f);
}
/** Губертусбургский и Парижский мир: каждому вернули его земли. */
export const lawfulOwner = (s: GameState, id: RegionId) => ownerOf(lawful(s, id));
