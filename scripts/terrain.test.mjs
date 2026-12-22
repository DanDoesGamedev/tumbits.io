import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerrain, AIR, DIRT, STEEL, BRICK } from '../js/terrain.js';

test('stamp paints in order, clips to the edges and wipes the last level', () => {
  const t = createTerrain(40, 20);
  t.stamp([{ t: 'rect', x: -5, y: 10, w: 100, h: 50 }, { t: 'steel', x: 0, y: 15, w: 10, h: 5 }, { t: 'cut', x: 20, y: 10, w: 5, h: 5 }]);
  assert.equal(t.cell(0, 10), DIRT);
  assert.equal(t.cell(39, 19), DIRT);
  assert.equal(t.cell(3, 16), STEEL);
  assert.equal(t.cell(22, 12), AIR);
  t.stamp([]);
  assert.ok(t.mask.every(v => v === AIR));
});

test('outside the mask is air and cannot be edited', () => {
  const t = createTerrain(10, 10);
  for (const [x, y] of [[-1, 0], [10, 0], [0, -1], [0, 10]]) {
    assert.equal(t.cell(x, y), AIR);
    assert.equal(t.set(x, y), 0);
    assert.equal(t.clear(x, y), 0);
  }
});

test('blasts remove dirt and brick, never steel, and report each pixel', () => {
  const seen = [];
  const t = createTerrain(40, 40, { onChange: (i, v) => seen.push([i, v]) });
  t.stamp([{ t: 'rect', x: 0, y: 0, w: 20, h: 40 }, { t: 'steel', x: 20, y: 0, w: 20, h: 40 }]);
  const n = t.clearDisc(20, 20, 6);
  assert.ok(n > 0);
  assert.equal(seen.length, n);
  assert.equal(t.cell(16, 20), AIR);
  assert.equal(t.cell(22, 20), STEEL);
  assert.equal(t.discHas(20, 20, 6, STEEL), true);
  assert.equal(t.discHas(5, 20, 3, STEEL), false);
});

test('set only fills air', () => {
  const t = createTerrain(10, 10);
  assert.equal(t.set(4, 4), 1);
  assert.equal(t.cell(4, 4), BRICK);
  assert.equal(t.set(4, 4, DIRT), 0);
});

test('unknown shapes fail loudly', () => {
  assert.throws(() => createTerrain(10, 10).stamp([{ t: 'blob' }]), /blob/);
});
