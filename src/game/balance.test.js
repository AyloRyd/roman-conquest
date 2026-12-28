import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { build } from 'vite';
import { expect, it } from 'vitest';

const GAMES = 200;
/** Больше шести потоков не берём: дальше почти не быстрее, а компьютер занят целиком. */
const THREADS = Math.min(6, availableParallelism());

/** Поток не понимает TypeScript, поэтому бот с движком сначала собираются в один файл. */
async function bundle() {
  const outDir = resolve('node_modules/.cache/balance');
  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    ssr: { noExternal: true },
    build: { ssr: resolve('src/game/balanceWorker.js'), outDir, emptyOutDir: true, rolldownOptions: { output: { entryFileNames: 'worker.mjs' } } },
  });
  return pathToFileURL(resolve(outDir, 'worker.mjs'));
}

/** Сколько партий бот выиграл. Потоки берут партии из общей очереди: никто не простаивает. */
async function wins(file) {
  let next = 0;
  let won = 0;
  const threads = Array.from({ length: THREADS }, () => new Worker(file));
  try {
    await Promise.all(
      threads.map(
        (thread) =>
          new Promise((done, fail) => {
            const deal = () => (next < GAMES ? thread.postMessage(next++) : done());
            thread.on('error', fail);
            thread.on('exit', () => fail(new Error('поток остановился раньше времени')));
            thread.on('message', (victory) => {
              won += Number(victory);
              deal();
            });
            deal();
          }),
      ),
    );
  } finally {
    await Promise.all(threads.map((thread) => thread.terminate()));
  }
  return won;
}

it(`баланс: бот выигрывает примерно половину из ${GAMES} партий`, async () => {
  const rate = (await wins(await bundle())) / GAMES;
  console.log(`доля побед бота: ${(rate * 100).toFixed(1)}%`);
  expect(rate).toBeGreaterThanOrEqual(0.4);
  expect(rate).toBeLessThanOrEqual(0.62);
}, 1_200_000);
