import { describe, expect, it } from 'vitest';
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
