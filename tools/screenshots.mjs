// Скриншоты для README: node tools/screenshots.mjs [адрес игры]. По умолчанию — живой сайт. Нужен Chrome (CHROME=путь).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'https://roman-conquest.pages.dev/';
const profile = mkdtempSync(join(tmpdir(), 'roman-shots-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome-stable', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank']);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

try {
  const browser = await new Promise((done, fail) => {
    chrome.on('error', fail);
    chrome.stderr.on('data', (text) => {
      const found = /ws:\/\/([^/]+)\//.exec(text);
      if (found) done(found[1]);
    });
  });
  const [page] = (await (await fetch(`http://${browser}/json`)).json()).filter((t) => t.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  let last = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    waiting.get(id)?.(error ?? result);
  };
  const call = (method, params = {}) => new Promise((done) => (waiting.set(++last, done), socket.send(JSON.stringify({ id: last, method, params }))));
  const run = async (expression) => {
    const { exceptionDetails } = await call('Runtime.evaluate', { expression });
    if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description}`);
    await sleep(900);
  };
  const size = (width, height, deviceScaleFactor) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  const shot = async (file, format, quality) => {
    await sleep(3000); // всплывашка успевает погаснуть
    const { data } = await call('Page.captureScreenshot', { format, quality });
    writeFileSync(new URL(`../docs/${file}`, import.meta.url), Buffer.from(data, 'base64'));
    console.log('docs/' + file);
  };

  await size(1440, 900, 1);
  await call('Page.navigate', { url });
  await sleep(3000);
  await run(`document.querySelector('.campaign').click()`);
  await run(`document.querySelector('.powers-pick .pick').click()`);
  await run(`document.querySelector('.letter .brass').click()`);
  await shot('game.jpg', 'jpeg', 88);
  // карта крупно: без панелей и кнопок
  await size(1200, 750, 2);
  await sleep(500);
  await run(`document.querySelector('.handle').click()`);
  await run(`document.querySelector('.zoom button:nth-child(3)').click()`);
  await run(`document.head.insertAdjacentHTML('beforeend', '<style>.side, .handle, .zoom, .toast { display: none !important }</style>')`);
  await shot('map.png', 'png');
  socket.close();
} finally {
  const gone = new Promise((done) => chrome.once('exit', done));
  chrome.kill();
  await gone;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
