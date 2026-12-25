import { parentPort } from 'node:worker_threads';
import { botGame } from './balanceBot';

// один поток проверки баланса: получает номер партии, отвечает, победил ли бот
parentPort.on('message', (game) => parentPort.postMessage(botGame(game * 7919 + 1).dialog === 'victory'));
