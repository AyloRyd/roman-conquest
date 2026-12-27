import type { Chapter, History } from './course';
import states from './states1700.json';
import type { States } from './types';

/** Великая Северная война и война за испанское наследство, 1700–1721. Ход — месяц. */
/** Ход по году и месяцу. */
export const at = (year: number, month: number) => Math.floor(((year - 1700) * 12 + month - 2) / 1) + 1;
export const LAST_TURN = at(1721, 9);

export const HISTORY_1700: History = { last: LAST_TURN, belligerents: [], wars: [], allies: [], passages: [], course: {}, key: [], chronicle: [], aims: {}, strength: {}, posts: [] };

export const NORTH: Chapter = {
  name: 'Северная война',
  year: 1700,
  month: 2,
  months: 1,
  pace: 0.25,
  powers: ['SWE', 'POL', 'MOS', 'DNK', 'AUT', 'BOU', 'ESP', 'ENG', 'NLD', 'BRA', 'POR', 'OTT'],
  states: states as States,
  armies: {},
  history: HISTORY_1700,
  opening: '',
  scene: '',
  deadline: '',
  peace: { title: '', text: '', log: '' },
  rules: '',
  events: [{ text: 'Урожай удался, армия сыта: +20 тыс. рекрутов.', reserve: 2 }],
  stories: {},
  fate: {},
  card: { when: '1700', about: '', view: '380 230 420 300' },
  view: { x: 200, y: 230, w: 620, h: 620 },
};
