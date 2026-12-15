import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPosition, createWalkPlan, interpolatePosition } from '../src/renderer/walk.mjs';

const area = { x: 100, y: 50, width: 1600, height: 900 };

test('walk keeps y and visits the left work-area margin', () => {
  const plan = createWalkPlan({ x: 1400, y: 700, width: 180, height: 200 }, area, 20);
  assert.deepEqual(plan.left, { x: 120, y: 700 });
  assert.deepEqual(plan.origin, { x: 1400, y: 700 });
});

test('return origin is clamped to the visible work area', () => {
  const plan = createWalkPlan({ x: 1800, y: 980, width: 180, height: 200 }, area, 20);
  assert.deepEqual(plan.origin, { x: 1500, y: 730 });
});

test('walk return preserves a visible origin at the right edge', () => {
  const plan = createWalkPlan({ x: 1520, y: 730, width: 180, height: 200 }, area, 12);
  assert.deepEqual(plan.origin, { x: 1520, y: 730 });
});

test('interpolation is linear and clamped', () => {
  assert.deepEqual(interpolatePosition({ x: 100, y: 200 }, { x: 300, y: 200 }, 0.5), { x: 200, y: 200 });
  assert.deepEqual(interpolatePosition({ x: 100, y: 200 }, { x: 300, y: 200 }, 2), { x: 300, y: 200 });
});
