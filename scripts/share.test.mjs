import test from 'node:test';
import assert from 'node:assert/strict';
import { data } from './bot.mjs';
import { encodeLevel, decodeLevel } from '../js/share.js';
import { printLevel } from '../js/levels.js';

test('a level survives a link, accents and emoji included', () => {
  for (const L of [...data.levels, { name: 'Café 🐾 “deep”' }]) {
    const text = encodeLevel(L);
    assert.match(text, /^[\w-]+$/);
    assert.deepEqual(decodeLevel(text), L);
  }
});
test('broken links give null', () => { for (const t of ['', '!!!', 'abc']) assert.equal(decodeLevel(t), null); });
test('printed levels parse back unchanged', () => { for (const L of data.levels) assert.deepEqual(JSON.parse(printLevel(L)), L); });
