import { expect, it } from 'vitest';
import { winRate } from './balanceBot';

// 200 партий идут не одну минуту, поэтому они в двух файлах: vitest гоняет файлы параллельно
it('баланс: бот выигрывает не всегда, но регулярно (партии 101–200)', () => {
  const rate = winRate(100, 200);
  console.log(`доля побед бота: ${Math.round(rate * 100)}%`);
  expect(rate).toBeGreaterThan(0.2);
  expect(rate).toBeLessThan(0.7);
}, 240_000);
