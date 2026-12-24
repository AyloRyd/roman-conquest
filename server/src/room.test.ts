import { describe, expect, it } from 'vitest';
import { relation } from '../../src/game/diplomacy';
import { me } from '../../src/game/engine';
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
  const game = () => {
    let r = lobby();
    r = ok(handle(r, A, { t: 'pick', faction: 'R' }, none, 1));
    r = ok(handle(r, B, { t: 'pick', faction: 'GBR' }, none, 1));
    return ok(handle(r, A, { t: 'start' }, none, 1));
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
    expect(ok(act(r, A, { type: 'passage', side: 'SWI' })).game!.passages).toEqual(['R>SWI']);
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

  it('третья доля и передача земли: лишнего сервер не пропускает', () => {
    const r = game();
    expect(ok(act(r, A, { type: 'share', share: 'third' })).game!.share).toBe('third');
    expect(act(r, A, { type: 'share', share: 'quarter' })).toBe('Так ходить нельзя');
    expect(ok(act(r, A, { type: 'lend', region: 'lyo', to: 'ESP' })).game!.regions.lyo.owner).toBe('ESP');
    expect(ok(act(r, A, { type: 'lend', region: 'lyo', to: 'GBR' })).game!.regions.lyo.owner).toBe('R');
    expect(act(r, A, { type: 'lend', region: 'lyo', to: 'XXX' })).toBe('Так ходить нельзя');
  });
});
