import type { Chapter, History } from './course';
import states from './states1618.json';
import type { States } from './types';

/** Тридцатилетняя война и шведский Потоп, 1618–1660. Ход — три месяца: помесячно вышло бы больше пятисот ходов. */
/** Ход по году и месяцу. */
export const at = (year: number, month: number) => Math.floor(((year - 1618) * 12 + month - 5) / 3) + 1;
export const LAST_TURN = at(1660, 5);

export const HISTORY_1618: History = { last: LAST_TURN, belligerents: [], wars: [], allies: [], passages: [], course: {}, key: [], chronicle: [], aims: {}, strength: {}, posts: [] };

export const THIRTY: Chapter = {
  name: 'Тридцатилетняя война и Потоп',
  year: 1618,
  month: 5,
  months: 3,
  pace: 0.6,
  powers: ['SWE', 'POL', 'MOS', 'DNK', 'AUT', 'BOU', 'ESP', 'ENG', 'NLD', 'BRA', 'POR', 'OTT'],
  states: states as States,
  armies: {},
  history: HISTORY_1618,
  opening: '',
  scene: '',
  deadline: '',
  peace: { title: '', text: '', log: '' },
  rules: '',
  events: [{ text: 'Урожай удался, армия сыта: +20 тыс. рекрутов.', reserve: 2 }],
  stories: {},
  fate: {},
  card: { when: '1618', about: '', view: '380 330 420 300' },
  view: { x: 200, y: 230, w: 620, h: 620 },
};
