import { describe, expect, it } from 'vitest';
import { relation } from '../../src/game/diplomacy';
import { me } from '../../src/game/engine';
import { newGame } from '../../src/game/testing';
import { createRoom, handle, publicRoom, type Room } from './room';

const A = 'a'.repeat(20);
const B = 'b'.repeat(20);
const ok = (r: Room | string) => {
  if (typeof r === 'string') throw new Error(r);
  return r;
};
const lobby = () => {
  let r = createRoom('ABCDE', 'europe');
  r = ok(handle(r, A, { t: 'hello', id: A, name: '  Рома  ' }, new Set(), 1));
  r = ok(handle(r, B, { t: 'hello', id: B, name: 'Петя' }, new Set(), 1));
  return r;
};

describe('комната', () => {
  it('первый вошедший — хозяин, имена чистятся, id не уходят наружу', () => {
    const r = lobby();
    const pub = publicRoom(r, new Set([A]));
    expect(pub.seats).toEqual([
      { name: 'Рома', faction: null, online: true, host: true },
      { name: 'Петя', faction: null, online: false, host: false },
    ]);
    expect(JSON.stringify(pub)).not.toContain(A);
  });

  it('державу нельзя взять дважды, начать без Романа или одному', () => {
    let r = ok(handle(lobby(), A, { t: 'pick', faction: 'GBR' }, new Set(), 1));
    expect(handle(r, B, { t: 'pick', faction: 'GBR' }, new Set(), 1)).toBe('Эту державу уже взяли');
    expect(handle(r, A, { t: 'start' }, new Set(), 1)).toBe('Кто-то должен играть за Романа');
    r = ok(handle(r, A, { t: 'pick', faction: 'R' }, new Set(), 1));
    expect(handle(r, A, { t: 'start' }, new Set(), 1)).toBe('Нужно хотя бы два игрока');
    r = ok(handle(r, B, { t: 'pick', faction: 'RUS' }, new Set(), 1));
    expect(handle(r, B, { t: 'start' }, new Set(), 1)).toBe('Начинает хозяин комнаты');
    r = ok(handle(r, A, { t: 'start' }, new Set(), 1));
    expect(r.game?.players).toEqual(['R', 'RUS']);
  });

  it('ходит только тот, чья очередь, и только настоящими ходами', () => {
    let r = lobby();
    r = ok(handle(r, A, { t: 'pick', faction: 'R' }, new Set(), 1));
    r = ok(handle(r, B, { t: 'pick', faction: 'GBR' }, new Set(), 1));
    r = ok(handle(r, A, { t: 'start' }, new Set(), 1));
    expect(handle(r, B, { t: 'act', action: { type: 'endTurn' } }, new Set(), 1)).toBe('Сейчас не твой ход');
    expect(handle(r, A, { t: 'act', action: { type: 'new', seed: 1 } }, new Set(), 1)).toBe('Так ходить нельзя');
    expect(handle(r, A, { t: 'act', action: { type: 'mode', mode: 'fly' } as never }, new Set(), 1)).toBe('Так ходить нельзя');
    r = ok(handle(r, A, { t: 'act', action: { type: 'endTurn' } }, new Set(), 1));
    expect(me(r.game!)).toBe('GBR');
    // Петя в сети — пропустить его ход нельзя, ушёл — можно
    expect(handle(r, A, { t: 'skip' }, new Set([A, B]), 1)).toBe('Этот игрок в сети');
    r = ok(handle(r, A, { t: 'skip' }, new Set([A]), 1));
    expect(me(r.game!)).toBe('R');
  });
});

describe('возвращение и вход посреди партии', () => {
  const C = 'c'.repeat(20);
  const D = 'd'.repeat(20);
  const on = (...ids: string[]) => new Set(ids);
  const say = (r: Room, id: string, msg: unknown, online = on(A, B, C, D)) => handle(r, id, msg as never, online, 1);
  const game = () => {
    let r = lobby();
    r = ok(say(r, A, { t: 'pick', faction: 'R' }));
    r = ok(say(r, B, { t: 'pick', faction: 'GBR' }));
    return ok(say(r, A, { t: 'start' }));
  };
  const guest = (r: Room, id = C) => ok(say(r, id, { t: 'hello', id, name: 'Вова' }));

  it('личный код сажает на своё место с другого устройства, старое продолжает работать', () => {
    let r = game();
    const key = r.seats[0].key!;
    expect(key).toHaveLength(8);
    expect(JSON.stringify(publicRoom(r, on(A)))).not.toContain(key);
    expect(say(r, C, { t: 'hello', id: C, name: 'Кто-то', key: 'AAAAAAAA' })).toBe('Личный код не подошёл');
    expect(say(r, C, { t: 'hello', id: C, name: '', key: 5 })).toBe('Личный код не подошёл');
    r = ok(say(r, C, { t: 'hello', id: C, name: '', key: key.toLowerCase() }));
    expect(r.seats).toHaveLength(2);
    expect(r.seats[0].name).toBe('Рома');
    // в сети хотя бы одно устройство — игрок в сети и остаётся хозяином
    expect(publicRoom(r, on(C)).seats[0]).toMatchObject({ online: true, host: true });
    r = ok(say(r, C, { t: 'act', action: { type: 'endTurn' } }));
    expect(me(r.game!)).toBe('GBR');
    expect(say(r, B, { t: 'skip' }, on(B, C))).toBe('Пропустить ход может только хозяин комнаты');
    expect(ok(say(r, A, { t: 'hello', id: A, name: '' })).seats[0].name).toBe('Рома');
  });

  it('гость, который вспомнил личный код, освобождает лишнее место, номера в чате не сбиваются', () => {
    let r = guest(game());
    r = ok(say(r, C, { t: 'chat', text: 'это я' }));
    r = ok(say(r, C, { t: 'resume', key: r.seats[1].key }));
    r = guest(r, D);
    expect(publicRoom(r, on(C)).seats.map((s) => [s.name, s.online, !!s.gone])).toEqual([['Рома', false, false], ['Петя', true, false], ['Вова', false, true], ['Вова', false, false]]);
    expect(r.chat![0].seat).toBe(2);
    // за двоих сразу играть нельзя
    expect(say(r, A, { t: 'resume', key: r.seats[1].key })).toBe('У тебя уже есть держава в этой партии');
  });

  it('за державу компьютера садятся сразу, её земли и очередь хода сохраняются', () => {
    let r = guest(game());
    expect(say(r, C, { t: 'join', faction: 'GBR' })).toBe('За эту державу уже играет человек');
    expect(say(r, C, { t: 'join', faction: 'ZZZ' })).toBe('За эту державу играть нельзя');
    expect(say(r, B, { t: 'join', faction: 'RUS' })).toBe('У тебя уже есть держава в этой партии');
    const lands = r.game!.regions;
    r = ok(say(r, C, { t: 'join', faction: 'RUS' }));
    expect(r.game!.regions).toEqual(lands);
    expect(r.game!.players).toEqual(['R', 'GBR', 'RUS']);
    expect(me(r.game!)).toBe('R');
    r = ok(say(r, A, { t: 'act', action: { type: 'endTurn' } }));
    r = ok(say(r, B, { t: 'act', action: { type: 'endTurn' } }));
    expect(me(r.game!)).toBe('RUS');
    expect(r.game!.reserve).toBeGreaterThan(0);
  });

  it('место ушедшего игрока отдают только с разрешения, вернувшегося не выгоняют', () => {
    const r = guest(game());
    expect(say(r, C, { t: 'join', faction: 'GBR' }, on(A, B, C))).toBe('За эту державу уже играет человек');
    const asked = ok(say(r, C, { t: 'join', faction: 'GBR' }, on(A, C)));
    expect(publicRoom(asked, on(A, C))).toMatchObject({ chief: 0, claims: [{ seat: 2, faction: 'GBR' }] });
    expect(say(asked, C, { t: 'admit', seat: 2, accept: true }, on(A, C))).toBe('Решает хозяин комнаты');
    // Петя вернулся раньше ответа
    expect(publicRoom(asked, on(A, B, C)).claims).toEqual([]);
    expect(say(asked, A, { t: 'admit', seat: 2, accept: true }, on(A, B, C))).toBe('Просьба уже не действует');
    expect(ok(say(asked, A, { t: 'admit', seat: 2, accept: false }, on(A, C))).claims).toEqual([]);
    const done = ok(say(asked, A, { t: 'admit', seat: 2, accept: true }, on(A, C)));
    expect(done.seats.map((s) => s.faction)).toEqual(['R', null, 'GBR']);
  });

  it('без хозяина решает другой игрок и может пропустить его ход', () => {
    let r = guest(game());
    expect(say(r, C, { t: 'skip' }, on(B, C))).toBe('Пропустить ход может только хозяин комнаты');
    expect(me(ok(say(r, B, { t: 'skip' }, on(B, C))).game!)).toBe('GBR');
    r = ok(say(r, C, { t: 'join', faction: 'R' }, on(B, C)));
    r = ok(say(r, B, { t: 'admit', seat: 2, accept: true }, on(B, C)));
    expect(publicRoom(r, on(B, C)).seats[2]).toMatchObject({ faction: 'R', host: true });
    expect(say(guest(game()), C, { t: 'join', faction: 'R' }, on(C))).toContain('Подтвердить некому');
  });
});

describe('чат', () => {
  it('пишут все в комнате, текст чистится, история ограничена', () => {
    let r = lobby();
    expect(handle(r, 'x'.repeat(20), { t: 'chat', text: 'привет' }, new Set(), 1)).toBe('Сначала представься');
    expect(handle(r, A, { t: 'chat', text: '   ' }, new Set(), 1)).toBe('Пустое сообщение');
    r = ok(handle(r, A, { t: 'chat', text: '  Vive   Roman! ' }, new Set(), 1, 1000));
    r = ok(handle(r, B, { t: 'chat', text: 'x'.repeat(500) }, new Set(), 1, 1000));
    const chat = publicRoom(r, new Set()).chat;
    expect(chat.map((l) => [l.seat, l.text.length])).toEqual([
      [0, 11],
      [1, 300],
    ]);
    expect(chat[0].text).toBe('Vive Roman!');
    expect(handle(r, A, { t: 'chat', text: 'ещё' }, new Set(), 1, 1500)).toBe('Не так быстро');
    for (let i = 0; i < 120; i++) r = ok(handle(r, A, { t: 'chat', text: `${i}` }, new Set(), 1, 3000 + i * 1000));
    expect(r.chat).toHaveLength(100);
    expect(r.chat!.at(-1)!.text).toBe('119');
  });
});

describe('реакции', () => {
  const none = new Set<string>();
  const react = (r: Room, id: string, line: unknown, emoji: unknown) => handle(r, id, { t: 'react', line, emoji } as never, none, 1);

  it('ставят и снимают все в комнате, каждый только за себя', () => {
    let r = ok(handle(lobby(), A, { t: 'chat', text: 'привет 👋' }, none, 1, 1000));
    r = ok(react(r, B, 1, '👍'));
    r = ok(react(r, A, 1, '👍'));
    r = ok(react(r, A, 1, '🔥'));
    expect(publicRoom(r, none).chat[0].reactions).toEqual({ '👍': [1, 0], '🔥': [0] });
    r = ok(react(r, A, 1, '🔥'));
    r = ok(react(r, B, 1, '👍'));
    expect(r.chat![0].reactions).toEqual({ '👍': [0] });
    expect(r.chat![0].text).toBe('привет 👋');
  });

  it('чужое и выдуманное не проходит', () => {
    const r = ok(handle(lobby(), A, { t: 'chat', text: 'привет' }, none, 1, 1000));
    expect(react(r, 'x'.repeat(20), 1, '👍')).toBe('Сначала представься');
    expect(react(r, A, 7, '👍')).toBe('Этого сообщения уже нет');
    for (const emoji of ['🍕', '__proto__', 'constructor', '', null, 5, ['👍']]) expect(react(r, A, 1, emoji)).toBe('Такой реакции нет');
  });

  it('эмодзи на границе длины не режется пополам', () => {
    const r = ok(handle(lobby(), A, { t: 'chat', text: 'x'.repeat(299) + '😀' }, none, 1, 1000));
    expect(r.chat![0].text).toBe('x'.repeat(299));
  });
});

describe('дипломатия', () => {
  const none = new Set<string>();
  const game = (): Room => {
    let r = lobby();
    r = ok(handle(r, A, { t: 'pick', faction: 'R' }, none, 1));
    r = ok(handle(r, B, { t: 'pick', faction: 'GBR' }, none, 1));
    // дипломатию проверяем в уже идущей войне
    return { ...ok(handle(r, A, { t: 'start' }, none, 1)), game: newGame(1, 'europe', ['R', 'GBR']) };
  };
  const act = (r: Room, id: string, action: unknown) => handle(r, id, { t: 'act', action: action as never }, none, 1);

  it('войну объявляет только ходящий и только настоящей стороне', () => {
    const r = game();
    expect(act(r, B, { type: 'declare', side: 'DEN' })).toBe('Сейчас не твой ход');
    for (const side of ['XXX', 'R|GBR', 5, null, '__proto__']) expect(typeof act(r, A, { type: 'declare', side })).toBe('string');
    expect(relation(ok(act(r, A, { type: 'declare', side: 'DEN' })).game!, 'R', 'DEN')).toBe('war');
    expect(act(r, A, { type: 'declare', side: 'ESP' })).toContain('союзник');
  });

  it('на предложение отвечает только адресат и не в свой ход', () => {
    const r = ok(act(game(), A, { type: 'peace', side: 'GBR' }));
    const offer = r.game!.offers[0].id;
    expect(me(r.game!)).toBe('R');
    expect(handle(r, A, { t: 'answer', offer, accept: true }, none, 1)).toBe('Это предложение не тебе');
    expect(typeof act(r, A, { type: 'answer', offer, accept: true })).toBe('string');
    expect(handle(r, B, { t: 'answer', offer: 99, accept: true }, none, 1)).toBe('Предложение уже не действует');
    expect(typeof handle(r, B, { t: 'answer', offer, accept: 'да' as never }, none, 1)).toBe('string');
    const after = ok(handle(r, B, { t: 'answer', offer, accept: true }, none, 1));
    expect(relation(after.game!, 'R', 'GBR')).toBe('peace');
    expect(me(after.game!)).toBe('R');
    expect(after.game!.log[0].text).toContain('Мир');
    expect(handle(after, B, { t: 'answer', offer, accept: true }, none, 1)).toBe('Предложение уже не действует');
  });

  it('десант по сети: хозяин возвращает его или высаживает, чужой и выдуманный номер не проходит', () => {
    let r = game();
    r.game!.regions.nmd.troops = 40;
    r.game!.regions.wsx.troops = 1;
    r = ok(act(r, A, { type: 'mode', mode: 'march' }));
    r = ok(act(ok(act(r, A, { type: 'tap', region: 'nmd' })), A, { type: 'tap', region: 'wsx' }));
    const landing = r.game!.landings![0].id;
    for (const type of ['land', 'recall']) for (const bad of ['1', null, undefined]) expect(act(r, A, { type, landing: bad })).toBe('Так ходить нельзя');
    expect(ok(act(r, A, { type: 'recall', landing })).game!.regions.nmd.troops).toBe(40);
    r = ok(act(r, A, { type: 'endTurn' }));
    expect(act(r, A, { type: 'recall', landing })).toBe('Сейчас не твой ход');
    expect(ok(act(r, B, { type: 'recall', landing })).game!.landings).toHaveLength(1);
    r = ok(act(r, B, { type: 'endTurn' }));
    expect(ok(act(r, A, { type: 'land', landing })).game!.regions.wsx.owner).toBe('R');
  });

  it('союз, разрыв и закрытие прохода доходят до игры, выдуманные дела — нет', () => {
    const r = game();
    expect(relation(ok(act(r, A, { type: 'break', side: 'ESP' })).game!, 'R', 'ESP')).toBe('peace');
    expect(ok(act(r, A, { type: 'ally', side: 'PRU' })).game!.refusals['ally:R>PRU'] ?? relation(r.game!, 'R', 'PRU')).toBeTruthy();
    for (const type of ['declare', 'ally', 'break', 'passage', 'close']) expect(act(r, A, { type, side: 'XXX' })).toBe('Так ходить нельзя');
    expect(act(r, A, { type: 'surrender', side: 'ESP' })).toBe('Так ходить нельзя');
  });

  it('через полный круг предложение сгорает', () => {
    let r = ok(act(game(), A, { type: 'peace', side: 'GBR' }));
    const offer = r.game!.offers[0].id;
    r = ok(act(r, A, { type: 'endTurn' }));
    r = ok(act(r, B, { type: 'endTurn' }));
    expect(handle(r, B, { t: 'answer', offer, accept: true }, none, 1)).toBe('Предложение уже не действует');
  });

  it('общая атака и проход: только настоящие ходы и только в свой ход', () => {
    const r = game();
    expect(act(r, B, { type: 'assault' })).toBe('Сейчас не твой ход');
    expect(act(r, A, { type: 'aside', region: 'xxx' })).toBe('Так ходить нельзя');
    expect(ok(act(r, A, { type: 'aside', region: 'lyo' })).game!.aside).toEqual(['lyo']);
    expect(ok(act(ok(act(r, A, { type: 'mode', mode: 'march' })), A, { type: 'party' })).game!.party).toEqual([]);
    expect(ok(act(r, A, { type: 'press' })).game!.press).toBe(true);
    expect(act(r, B, { type: 'press' })).toBe('Сейчас не твой ход');
    expect(ok(act(r, A, { type: 'passage', side: 'SWI' })).game!.passages).toContain('R>SWI');
    expect(typeof act(r, A, { type: 'close', side: 'SWI' })).toBe('string');
  });

  it('мир с требованием: земли уходят только с согласия, чужих не потребовать', () => {
    let r = game();
    expect(typeof act(r, A, { type: 'peace', side: 'GBR', demand: ['fra'] })).toBe('string');
    expect(typeof act(r, A, { type: 'peace', side: 'GBR', demand: 'sco' })).toBe('string');
    r = ok(act(r, A, { type: 'peace', side: 'GBR', demand: ['sco', 'irl'] }));
    const [offer] = r.game!.offers;
    expect(offer.demand).toEqual(['sco', 'irl']);
    expect(r.game!.regions.sco.owner).toBe('GBR');
    r = ok(handle(r, B, { t: 'answer', offer: offer.id, accept: true }, none, 1));
    expect([r.game!.regions.sco.owner, r.game!.regions.irl.owner, relation(r.game!, 'R', 'GBR')]).toEqual(['R', 'R', 'peace']);
  });

  it('мир с возвратом: занятое возвращается, а своё или чужое так не отдать', () => {
    let r = game();
    r.game!.regions.sco = { owner: 'R', troops: 5 };
    expect(typeof act(r, A, { type: 'peace', side: 'GBR', give: ['fra'] })).toBe('string');
    r = ok(act(r, A, { type: 'peace', side: 'GBR', give: ['sco'] }));
    expect(r.game!.offers[0].give).toEqual(['sco']);
    r = ok(handle(r, B, { t: 'answer', offer: r.game!.offers[0].id, accept: true }, none, 1));
    expect([r.game!.regions.sco.owner, relation(r.game!, 'R', 'GBR')]).toEqual(['GBR', 'peace']);
  });

  it('мир со всем альянсом и встречные условия: лишнего сервер не пропускает', () => {
    let r = game();
    expect(act(r, A, { type: 'peace', side: 'GBR', demand: ['ven'] })).toBe('Так ходить нельзя');
    r.game!.regions.fra.troops = 4000;
    r = ok(act(r, A, { type: 'peace', side: 'GBR', all: true, demand: ['ven', 'wsx'] }));
    const [offer] = r.game!.offers;
    expect(offer).toMatchObject({ to: 'GBR', all: true, demand: ['ven', 'wsx'] });
    for (const counter of [null, 'нет', { demand: ['xxx'], give: [] }, { demand: 'blg' }]) expect(handle(r, B, { t: 'answer', offer: offer.id, accept: false, counter: counter as never }, none, 1)).toBe('Непонятное сообщение');
    expect(handle(r, A, { t: 'answer', offer: offer.id, accept: false, counter: { demand: [], give: [] } }, none, 1)).toBe('Это предложение не тебе');
    r = ok(handle(r, B, { t: 'answer', offer: offer.id, accept: false, counter: { demand: [], give: ['ven'] } }, none, 1));
    const [back] = r.game!.offers;
    expect(back).toMatchObject({ from: 'GBR', to: 'R', give: ['ven'], counter: true, all: true });
    r = ok(handle(r, A, { t: 'answer', offer: back.id, accept: true }, none, 1));
    expect([r.game!.regions.ven.owner, r.game!.regions.wsx.owner, relation(r.game!, 'R', 'GBR'), relation(r.game!, 'R', 'AUT')]).toEqual(['R', 'GBR', 'peace', 'peace']);
  });

  it('третья доля и передача земли: лишнего сервер не пропускает', () => {
    const r = game();
    expect(ok(act(r, A, { type: 'share', share: 'third' })).game!.share).toBe('third');
    expect(ok(act(r, A, { type: 'amount', amount: 7 })).game!.step).toBe(7);
    for (const amount of [0, -3, 1.5, '7', null]) expect(act(r, A, { type: 'amount', amount })).toBe('Так ходить нельзя');
    expect(act(r, A, { type: 'share', share: 'quarter' })).toBe('Так ходить нельзя');
    expect(ok(act(r, A, { type: 'recruit', region: 'fra' })).game!.regions.fra.troops).toBe(r.game!.regions.fra.troops + 1);
    expect(act(r, A, { type: 'recruit', region: 'xxx' })).toBe('Так ходить нельзя');
    expect(ok(act(r, A, { type: 'lend', region: 'lyo', to: 'ESP' })).game!.regions.lyo.owner).toBe('ESP');
    expect(ok(act(r, A, { type: 'lend', region: 'lyo', to: 'GBR' })).game!.regions.lyo.owner).toBe('R');
    expect(ok(act(r, A, { type: 'stand', region: 'lyo' })).game!.stand).toEqual({ lyo: 'R' });
    expect(act(r, A, { type: 'stand', region: 'xxx' })).toBe('Так ходить нельзя');
    expect(act(r, A, { type: 'lend', region: 'lyo', to: 'XXX' })).toBe('Так ходить нельзя');
  });
});
