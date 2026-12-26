import type { FactionId, RegionId, RegionState, Side } from './types';

/**
 * Семилетняя война, 1756–1763: расклад сил, отношения и ход событий.
 * Ход — месяц: 1 — май 1756-го, когда Британия объявила войну Франции, 82 — февраль 1763-го, когда подписали мир.
 */
/** Ход по году и месяцу. */
export const at = (year: number, month: number) => (year - 1756) * 12 + month - 4;
export const LAST_TURN = at(1763, 2);

/** Державы, которые ходят сами. */
export const SEVEN_POWERS: FactionId[] = ['GBR', 'PRU', 'BOU', 'AUT', 'RUS', 'SWE', 'ESP', 'POR', 'POL', 'OTT'];
/** Кто воевал: только их дела меняют ход истории. Война султана с Грузией ей не мешает. */
export const BELLIGERENTS: Side[] = ['PRU', 'GBR', 'BOU', 'AUT', 'RUS', 'SWE', 'ESP', 'POR', 'POL', 'SAX', 'HKA', 'BRW'];

/** Армии весны 1756 года, отряд — 10 тысяч. Остальные земли пустые. */
export const SEVEN_ARMIES: Partial<Record<RegionId, number>> = {
  // Пруссия: 150 тысяч, лучшая армия Европы
  pru: 5, brb: 3, nmk: 1, pom: 1, sil: 3, usl: 1, glz: 1, epr: 2, gum: 1, enk: 0, klv: 0,
  // Австрия: главные силы в Богемии и Моравии
  aut: 4, boh: 4, prg: 2, mor: 4, hun: 2, zad: 1, tra: 1, cro: 1, ita: 1, blg: 2,
  // Франция: 180 тысяч в Европе
  fra: 4, pic: 3, als: 3, lor: 2, bre: 2, prv: 3, nmd: 1,
  // Британия и Ганновер
  gbr: 3, wsx: 1, sco: 1, irl: 1, han: 3, brm: 1, mnr: 1,
  // Россия: армия Апраксина собирается в Лифляндии
  ost: 6, est: 2, spb: 4, psk: 3, rus: 2, ukr: 3, lev: 2, eli: 1, ast: 1, smo: 1,
  swe: 2, skn: 1, spo: 1, hel: 1,
  spa: 3, cat: 2, ext: 2, gal: 1, and: 1,
  por: 2, opo: 1,
  // у Речи Посполитой армии почти нет: сейм её не оплачивает
  ppl: 1, lit: 1, apl: 1,
  ott: 6, bul: 2, ser: 3, bos: 2, bes: 3, wal: 1, egy: 2, syr: 2, arm: 2, mes: 1, sal: 1,
  // малые государства
  lpz: 1, sax: 2, bav: 2, wur: 1, bad: 1, pfz: 1, rhl: 1, frk: 1, osw: 1, hes: 2, brw: 1, hdm: 1, wes: 1, mec: 1, thu: 0, slz: 1,
  den: 3, nor: 1, hol: 1, ned: 4, fri: 1, swi: 1, zur: 1, pie: 3, sar: 1, ven: 2, dlm: 1, gen: 1, cor: 1, prm: 1, flo: 1, rom: 1, nap: 3, sic: 1, mlt: 1,
  kur: 0, kry: 5, kub: 1, kab: 1, dag: 2, gru: 3,
};

/** Сколько отрядов держава содержит, пока история идёт своим чередом. Воюет с живым игроком — вооружается наравне с ним. */
export const STRENGTH: Partial<Record<FactionId, number>> = { PRU: 19, AUT: 24, BOU: 21, RUS: 28, GBR: 13, SWE: 6, ESP: 11, POR: 4, POL: 3, OTT: 25 };

type Pair = [Side, Side];
/** Союзы на старте: Вестминстерская конвенция, Версальский договор, союз двух императриц. */
export const SEVEN_ALLIES: Pair[] = [['PRU', 'GBR'], ['GBR', 'HKA'], ['GBR', 'BRW'], ['PRU', 'HKA'], ['PRU', 'BRW'], ['HKA', 'BRW'], ['AUT', 'BOU'], ['AUT', 'RUS'], ['BOU', 'LOR']];
export const SEVEN_WARS: Pair[] = [['GBR', 'BOU']];
/** Кто кого пропускает: [гость, хозяин]. Русская армия идёт в Пруссию через Курляндию и Литву, французская — по Рейну. */
export const SEVEN_PASSAGES: Pair[] = [
  ['RUS', 'POL'], ['RUS', 'KUR'], ['BOU', 'COL'], ['BOU', 'PFA'], ['BOU', 'LIE'], ['BOU', 'MUN'], ['BOU', 'HDA'], ['BOU', 'THU'],
  ['AUT', 'BAV'], ['AUT', 'SLZ'], ['AUT', 'SWA'], ['AUT', 'FRK'], ['AUT', 'THU'], ['AUT', 'ANS'], ['AUT', 'VEN'], ['PRU', 'THU'], ['GBR', 'MUN'], ['GBR', 'THU'], ['PRU', 'POL'],
];
/** Чины Империи, объявившие Пруссии имперскую войну в январе 1757 года. */
export const EMPIRE: Side[] = ['BAV', 'WUR', 'BAD', 'PFA', 'COL', 'FRK', 'SWA', 'HDA', 'MUN', 'ANS', 'MEC', 'SLZ', 'LIE'];

/** Когда кто с кем воевал: [кто начал, на кого, с хода, по ход]. */
export const WARS: [Side, Side, number, number][] = [
  ['GBR', 'BOU', 1, LAST_TURN],
  ['PRU', 'SAX', at(1756, 9), LAST_TURN],
  ['PRU', 'AUT', at(1756, 9), LAST_TURN],
  ...EMPIRE.map((x): [Side, Side, number, number] => [x, 'PRU', at(1757, 1), LAST_TURN]),
  ['RUS', 'PRU', at(1757, 2), at(1762, 5)],
  ['BOU', 'PRU', at(1757, 3), LAST_TURN],
  ['BOU', 'HKA', at(1757, 7), LAST_TURN],
  ['BOU', 'BRW', at(1757, 7), LAST_TURN],
  ['SWE', 'PRU', at(1757, 9), at(1762, 5)],
  ['GBR', 'ESP', at(1762, 1), LAST_TURN],
  ['ESP', 'POR', at(1762, 5), LAST_TURN],
  ['BOU', 'POR', at(1762, 5), LAST_TURN],
];

/** С этого хода землю держит `who` (NEU — её законный малый хозяин). */
export interface Step {
  turn: number;
  who: FactionId;
  /** Кто ещё отбивает её для него. */
  by?: FactionId;
  /** Чем это было в истории: строка летописи. */
  as?: string;
  /** Решающее дело: столько месяцев есть у компьютера, чтобы оно вышло; не вышло — история сворачивает. */
  decisive?: number;
  /** Сюжетное окно. */
  story?: 'saxony' | 'leuthen' | 'kunersdorf';
  /** Прежний хозяин уходит без боя: сам или по мирному договору. */
  leave?: 'march' | 'treaty';
}
const step = (year: number, month: number, who: FactionId, more: Omit<Step, 'turn' | 'who'> = {}): Step => ({ turn: at(year, month), who, ...more });

/** Ход войны по землям. Чего здесь нет — всю войну у своего хозяина. */
export const COURSE: Partial<Record<RegionId, Step[]>> = {
  mnr: [step(1756, 6, 'BOU', { as: 'Французы взяли форт Святого Филиппа. Адмирал Бинг не смог спасти Минорку, и его расстреляют' })],
  lpz: [step(1756, 9, 'PRU', { story: 'saxony' })],
  luz: [step(1756, 9, 'PRU')],
  sax: [step(1756, 10, 'PRU', { as: 'Саксонская армия сдалась в лагере под Пирной' }), step(1759, 9, 'AUT', { as: 'Австрийцы взяли Дрезден, а в ноябре у Максена сдастся целый прусский корпус', decisive: 2 })],
  boh: [step(1757, 5, 'PRU', { as: 'Битва под Прагой: Фридрих победил, но потерял фельдмаршала Шверина' }), step(1757, 6, 'AUT', { as: 'Колин: Даун впервые разбил Фридриха, пруссаки уходят из Богемии', decisive: 1 })],
  gum: [step(1757, 8, 'RUS', { as: 'Гросс-Егерсдорф: Апраксин разбил Левальда' }), step(1757, 10, 'PRU', { as: 'Апраксин неожиданно отступил за Неман. Его отдадут под суд', leave: 'march' }), step(1758, 1, 'RUS', { as: 'Фермор снова вступил в Восточную Пруссию' }), step(1762, 5, 'PRU', { leave: 'treaty' })],
  epr: [step(1758, 1, 'RUS', { as: 'Кёнигсберг присягнул императрице Елизавете. Среди присягнувших Иммануил Кант', decisive: 2 }), step(1762, 5, 'PRU', { leave: 'treaty' })],
  obl: [step(1758, 2, 'RUS'), step(1762, 5, 'PRU', { leave: 'treaty' })],
  nmk: [
    step(1758, 8, 'RUS', { as: 'Фермор осадил Кюстрин' }),
    step(1758, 9, 'PRU', { as: 'После кровавого Цорндорфа русские отошли к Висле', leave: 'march' }),
    step(1759, 8, 'RUS', { story: 'kunersdorf' }),
    step(1759, 10, 'PRU', { as: '«Чудо Бранденбургского дома»: союзники не пошли на Берлин', leave: 'march' }),
  ],
  klb: [step(1761, 12, 'RUS', { as: 'Румянцев взял Кольберг' }), step(1762, 5, 'PRU', { leave: 'treaty' })],
  sil: [step(1757, 11, 'AUT', { as: 'Австрийцы заняли Бреслау' }), step(1757, 12, 'PRU', { story: 'leuthen', decisive: 1 })],
  glz: [step(1760, 7, 'AUT', { as: 'После победы у Ландесхута Лаудон взял крепость Глац' })],
  usl: [step(1761, 10, 'AUT', { as: 'Лаудон ночным штурмом взял Швейдниц' }), step(1762, 10, 'PRU', { as: 'Швейдниц снова у Фридриха' })],
  pom: [step(1757, 9, 'SWE', { as: 'Шведы вошли в прусскую Померанию' }), step(1757, 12, 'PRU', { as: 'Левальд оттеснил шведов к Штральзунду', leave: 'march' })],
  mec: [step(1758, 1, 'PRU', { as: 'Пруссаки собирают в Мекленбурге деньги и рекрутов' })],
  klv: [step(1757, 4, 'BOU', { as: 'Французы заняли Клеве и Везель' })],
  enk: [step(1757, 7, 'BOU'), step(1758, 3, 'PRU', { as: 'Фердинанд Брауншвейгский гонит французов за Рейн', by: 'GBR' })],
  han: [step(1757, 8, 'BOU', { as: 'Хастенбек: герцог Камберленд проиграл и отдал Ганновер' }), step(1758, 2, 'GBR', { as: 'Ганноверская армия снова воюет, теперь ею командует Фердинанд Брауншвейгский', decisive: 2 })],
  brw: [step(1757, 9, 'BOU'), step(1758, 3, 'NEU', { by: 'GBR' })],
  hes: [
    step(1757, 7, 'BOU', { as: 'Французы заняли Кассель' }),
    step(1758, 4, 'NEU', { by: 'GBR' }),
    step(1758, 10, 'BOU', { as: 'Субиз вернулся в Гессен' }),
    step(1759, 8, 'NEU', { as: 'Минден: Фердинанд разбил Контада и вернул Кассель', by: 'GBR' }),
    step(1760, 7, 'BOU', { as: 'Брольи снова взял Кассель' }),
    step(1762, 11, 'NEU', { as: 'Кассель капитулировал перед Фердинандом', by: 'GBR' }),
  ],
  opo: [step(1762, 8, 'ESP', { as: 'Испанцы взяли крепость Алмейду' }), step(1762, 11, 'POR', { as: 'Граф Липпе с британским корпусом вынудил испанцев уйти', leave: 'march' })],
};

/** Без этих земель история идёт уже иначе. */
export const KEY_LANDS: RegionId[] = ['lpz', 'sax', 'boh', 'sil', 'epr', 'han', 'klv', 'glz'];
/** Сколько месяцев история ждёт опоздавших и насколько раньше срока можно начать. */
export const GRACE = 6;
export const EARLY = 3;
/** За сколько ходов до дела армия компьютера идёт к месту. */
export const LEAD = 4;

/** Дела без взятых земель: строка летописи, если условие выполнено. `raid` — столько отрядов теряет Берлин. */
export const CHRONICLE: { turn: number; text: string; holds?: [RegionId, FactionId][]; raid?: number }[] = [
  { turn: at(1756, 10), text: 'Лобозиц: первая битва войны на суше, Фридрих удержал поле' },
  { turn: at(1757, 10), text: 'Андраш Хадик с гусарами на один день занял Берлин и взял с города 200 тысяч талеров', raid: 1 },
  { turn: at(1757, 11), text: 'Росбах: за полтора часа Фридрих разгромил французов и имперскую армию', holds: [['lpz', 'PRU']] },
  { turn: at(1758, 6), text: 'Крефельд: Фердинанд Брауншвейгский побил французов на их берегу Рейна' },
  { turn: at(1758, 7), text: 'Фридрих снял осаду Ольмюца: Лаудон перехватил огромный обоз', holds: [['mor', 'AUT']] },
  { turn: at(1758, 10), text: 'Хохкирх: Даун ночью застал Фридриха врасплох', holds: [['luz', 'PRU']] },
  { turn: at(1759, 11), text: 'Бухта Киберон: британский флот утопил планы высадки в Англии' },
  { turn: at(1760, 8), text: 'Лигниц: Фридрих вырвался из окружения трёх австрийских армий', holds: [['sil', 'PRU']] },
  { turn: at(1760, 10), text: 'Русские и австрийцы на четыре дня заняли Берлин', raid: 2 },
  { turn: at(1760, 11), text: 'Торгау: самая кровавая победа Фридриха', holds: [['lpz', 'PRU']] },
  { turn: at(1761, 8), text: 'Бурбоны Франции и Испании заключили Семейный договор' },
  { turn: at(1761, 9), text: 'Фридрих заперся в укреплённом лагере у Бунцельвица, союзники не решились на штурм', holds: [['sil', 'PRU']] },
  { turn: at(1762, 7), text: 'Екатерина II свергла Петра III, но войну с Пруссией не возобновила' },
  { turn: at(1762, 10), text: 'Фрайберг: принц Генрих выиграл последнюю большую битву войны', holds: [['lpz', 'PRU']] },
];

/** Чего каждая держава добивалась: что надо держать, когда подпишут мир. */
export const AIMS: Partial<Record<FactionId, { lands: RegionId[]; text: string }>> = {
  PRU: { lands: ['sil', 'usl', 'glz', 'epr', 'pru'], text: 'Удержать Силезию, Кёнигсберг и Берлин' },
  AUT: { lands: ['sil', 'usl', 'glz'], text: 'Вернуть Силезию, отнятую Фридрихом' },
  RUS: { lands: ['epr', 'gum'], text: 'Закрепить за собой Восточную Пруссию' },
  BOU: { lands: ['han', 'mnr'], text: 'Взять Ганновер и Минорку' },
  GBR: { lands: ['han', 'brm', 'mnr'], text: 'Сохранить Ганновер и вернуть Минорку' },
  SWE: { lands: ['pom'], text: 'Вернуть Штеттин, потерянный в Северной войне' },
  ESP: { lands: ['por'], text: 'Взять Лиссабон' },
  POR: { lands: ['por', 'opo', 'ale'], text: 'Сохранить королевство целым' },
  POL: { lands: ['epr'], text: 'Вернуть Кёнигсберг под власть Речи Посполитой' },
  OTT: { lands: ['ban'], text: 'Вернуть Банат, потерянный в 1718 году' },
};

/** Случайные события: сколько рекрутов они дают. */
export const SEVEN_EVENTS: { text: string; reserve: number }[] = [
  { text: 'Урожай удался, армия сыта: +20 тыс. рекрутов.', reserve: 2 },
  { text: 'Парад в столице. Все хотят такие же мундиры: +30 тыс. рекрутов.', reserve: 3 },
  { text: 'Дожди размыли дороги, обозы застряли: −20 тыс. рекрутов.', reserve: -2 },
  { text: 'Казна пуста, жалованье задержали, солдаты разбегаются: −20 тыс. рекрутов.', reserve: -2 },
  { text: 'Вольтер сочинил язвительные стихи обо всех воюющих сразу. Добровольцы обиделись на врага: +10 тыс. рекрутов.', reserve: 1 },
  { text: 'Вербовщики объехали соседние княжества и вернулись не с пустыми руками: +20 тыс. рекрутов.', reserve: 2 },
];

export const sevenStart = (home: (id: RegionId) => FactionId, ids: RegionId[]) =>
  Object.fromEntries(ids.map((id) => [id, { owner: home(id), troops: SEVEN_ARMIES[id] ?? 0 }])) as Record<RegionId, RegionState>;

/** Что в этой земле происходит на этом ходу; нет записи — она у законного хозяина. */
export const stepOf = (id: RegionId, turn: number): Step | undefined => COURSE[id]?.findLast((x) => x.turn <= turn);
/** Должны ли эти двое воевать на этом ходу; `slack` — с какой поблажкой по времени. */
export const scheduled = (a: Side, b: Side, turn: number, early = 0, late = 0) =>
  WARS.some(([x, y, from, to]) => ((x === a && y === b) || (x === b && y === a)) && turn >= from - early && turn < to + late + (to === LAST_TURN ? 1 : 0));
