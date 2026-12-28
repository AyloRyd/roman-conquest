import { EARLY, GRACE, type History, type Step } from './course';
import { CHAPTERS } from './chapters';
import { CAPITALS, FACTIONS, occupied, REGIONS } from './data';
import { allied, atWar, landsOf, lawful, livingSides, ownerOf, sideName, sideOf } from './diplomacy';
import { NAPOLEON } from './napoleon';
import { SEVEN } from './seven';
import type { FactionId, GameState, RegionId, ScenarioId, Side } from './types';

/**
 * Историческая линия: идёт ли партия как в учебнике и что по нему впереди.
 * Пока её держатся люди, компьютер тоже воюет по расписанию; сойдёт кто-то с неё — дальше каждый за себя.
 */
export const HISTORY: Partial<Record<ScenarioId, History>> = { europe: NAPOLEON, seven: SEVEN, north: CHAPTERS.north.history, thirty: CHAPTERS.thirty.history };
const NOTHING: History = { last: Infinity, belligerents: [], wars: [], allies: [], passages: [], course: {}, key: [], chronicle: [], aims: {}, strength: {}, posts: [] };
export const historyOf = (s: GameState) => HISTORY[s.scenario] ?? NOTHING;
export const onCourse = (s: GameState) => s.scenario in HISTORY && !s.astray;
const human = (s: GameState, side: Side) => s.players.includes(side as FactionId) && !s.out.includes(side as FactionId);
const alive = (s: GameState, side: Side) => landsOf(s, side).length > 0;

/** Что в этой земле происходит на этом ходу; нет записи — она у законного хозяина. */
export const stepOf = (s: GameState, id: RegionId, turn: number): Step | undefined => historyOf(s).course[id]?.findLast((x) => x.turn <= turn);
/** Должны ли эти двое воевать на этом ходу; `slack` — с какой поблажкой по времени. */
export const scheduled = (s: GameState, a: Side, b: Side, early = 0, late = 0) => {
  const { wars, last } = historyOf(s);
  return wars.some(([x, y, from, to]) => ((x === a && y === b) || (x === b && y === a)) && s.turn >= from - early && s.turn < to + late + (to === last ? 1 : 0));
};
/** Действует ли на этом ходу союз или право прохода. */
export const inForce = (s: GameState, [, , from, to]: History['allies'][number]) => s.turn >= from && (s.turn < to || to === historyOf(s).last);
/** Сколько отрядов держава содержит, пока история идёт своим чередом. */
export const strengthOf = (s: GameState, f: FactionId) => historyOf(s).strength[f]?.findLast(([from]) => from <= s.turn)?.[1] ?? 0;

/** Кто по расписанию держит землю. */
export const holder = (s: GameState, id: RegionId, step: Step | undefined): Side => (!step || step.who === 'NEU' ? lawful(s, id) : step.who);
/** Чья это земля по последнему договору: до Тильзита Белосток прусский, после — русский. */
export const titled = (s: GameState, id: RegionId): Side => {
  const step = historyOf(s).course[id]?.findLast((x) => x.turn <= s.turn && x.leave === 'treaty');
  return holder(s, id, step);
};
/** Земля занята чужими войсками. Полученная по договору своя, и отвоёванная исконная тоже. */
export const seized = (s: GameState, id: RegionId) => (onCourse(s) ? ![titled(s, id), lawful(s, id)].includes(sideOf(s, id)) : occupied(id, s.regions[id].owner, s.scenario));
/** Дела, которые по расписанию ждут прямо сейчас или вот-вот: земля ещё не у того, кто её должен взять. */
export interface Task {
  id: RegionId;
  step: Step;
  /** Кому земля достанется. */
  to: Side;
}
export function tasksOf(s: GameState, f: FactionId, lead: number, undeclared = false): Task[] {
  const { course } = historyOf(s);
  return (Object.keys(course) as RegionId[])
    .flatMap((id) => {
      const steps = course[id]!.filter((x) => x.turn > s.turn && x.turn <= s.turn + lead);
      const now = stepOf(s, id, s.turn);
      return [...(now ? [now] : []), ...steps].map((step) => ({ id, step, to: holder(s, id, step) }));
    })
    .filter(({ id, step, to }) => (step.who === f || step.by === f) && !step.leave && sideOf(s, id) !== to && (step.turn > s.turn || atWar(s, f, sideOf(s, id)) || (undeclared && scheduled(s, f, sideOf(s, id)))))
    .sort((a, b) => a.step.turn - b.step.turn);
}
/** Войны, которые держава по расписанию объявит сама в ближайшие ходы или уже опаздывает. */
export const warsAhead = (s: GameState, f: FactionId, lead: number) =>
  historyOf(s).wars.filter(([a, b, from, to]) => a === f && from <= s.turn + lead && to > s.turn && !atWar(s, a, b) && alive(s, b));

/** Почему история пошла другим путём; null — всё как в учебнике. */
export function deviation(s: GameState): string | null {
  const { belligerents, wars, allies, course, key, last } = historyOf(s);
  const sides = livingSides(s);
  // лишние, забытые и затянувшиеся войны
  for (const [pair, rel] of Object.entries(s.relations)) {
    if (rel !== 'war') continue;
    const [a, b] = pair.split('|');
    if (!belligerents.includes(a) && !belligerents.includes(b)) continue;
    if (sides.includes(a) && sides.includes(b) && !scheduled(s, a, b, EARLY, GRACE)) return `${sideName(a)} и ${sideName(b)} воюют, а в истории этой войны не было`;
  }
  for (const [a, b, from, to] of wars)
    if (s.turn >= from + (human(s, a) ? GRACE : 0) && s.turn < to - EARLY && alive(s, a) && alive(s, b) && !atWar(s, a, b)) return `${sideName(a)} и ${sideName(b)} не воюют, хотя должны были`;
  // союзы, с которыми держава вступила в игру; о новых договариваются по ходу дела
  for (const [a, b, from, to] of allies)
    if (from === 1 && s.turn < to && (human(s, a) || human(s, b)) && alive(s, a) && alive(s, b) && !allied(s, a, b)) return `${sideName(a)} и ${sideName(b)} больше не союзники`;
  // земли не у тех, у кого были
  for (const id of Object.keys(s.regions) as RegionId[]) {
    const side = sideOf(s, id);
    const steps = course[id] ?? [];
    const home = lawful(s, id);
    const fits = (step: Step | undefined) => {
      const to = holder(s, id, step);
      return to === side || (to in FACTIONS ? false : allied(s, to, side));
    };
    // отдать землю по договору тому, с кем не воюешь, человек не обязан: Роман может и оставить Ганновер себе
    const kept = stepOf(s, id, s.turn)?.leave === 'treaty' && human(s, side) && !atWar(s, side, holder(s, id, stepOf(s, id, s.turn)));
    if (side !== home && !kept) {
      const ok = steps.some((x, i) => fits(x) && x.turn - EARLY <= s.turn && s.turn <= (steps[i + 1]?.turn ?? last) + GRACE);
      // чужие дела вроде войны султана на Кавказе историю Европы не меняют
      if (!ok && (belligerents.includes(side) || belligerents.includes(home))) return `«${REGIONS[id].name}» теперь под властью: ${sideName(side)}`;
    }
    const now = stepOf(s, id, s.turn);
    if (!now || !key.includes(id) || fits(now) || kept) continue;
    // людям даём полгода, а у компьютера решающая битва либо выходит в срок, либо нет
    const people = [now.who, now.by ?? now.who, side].some((x) => human(s, x));
    if (s.turn >= now.turn + (people ? GRACE : (now.decisive ?? GRACE))) return `«${REGIONS[id].name}»: ${sideName(holder(s, id, now))} должна была взять эту землю, но её держит ${sideName(side)}`;
  }
  return null;
}

/** Добилась ли держава своего: все земли, за которые она воевала, у неё, столица цела, а Роман ушёл, откуда просили. */
export function aimMet(s: GameState, f: FactionId) {
  const aim = historyOf(s).aims[f];
  return !!aim && s.regions[CAPITALS[f]!].owner === f && aim.lands.every((id) => s.regions[id].owner === f) && (aim.free ?? []).every((id) => s.regions[id].owner !== 'R');
}
/** Губертусбургский и Парижский мир: каждому вернули его земли. */
export const lawfulOwner = (s: GameState, id: RegionId) => ownerOf(lawful(s, id));
