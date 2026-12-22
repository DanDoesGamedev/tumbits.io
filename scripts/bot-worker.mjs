import { parentPort } from 'node:worker_threads';
import { rate } from './bot.mjs';
parentPort.on('message', ({ L, plans, runs }) => parentPort.postMessage({ id: L.id, rating: rate(L, plans, runs) }));
