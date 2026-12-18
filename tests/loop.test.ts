import assert from 'node:assert/strict';
import { test } from 'node:test';

import { alignToLoop, createLoop, loopLength, loopWallClockLength, shouldWrap } from '../src/lib/loop';

test('createLoop 会排序并校验最小长度', () => {
  assert.deepEqual(createLoop(2, 5, 0.4), { a: 2, b: 5 });
  assert.deepEqual(createLoop(5, 2, 0.4), { a: 2, b: 5 });
  assert.equal(createLoop(2, 2.2, 0.4), null);
  assert.equal(createLoop(Number.NaN, 3, 0.4), null);
  // 负值会被夹到 0
  assert.deepEqual(createLoop(-1, 3, 0.4), { a: 0, b: 3 });
});

test('A-B 片段在原速与慢速下的实际耗时', () => {
  const loop = { a: 10, b: 18 };
  assert.equal(loopLength(loop), 8);
  assert.equal(loopWallClockLength(loop, 1), 8);
  assert.equal(loopWallClockLength(loop, 0.5), 16);
  assert.equal(loopWallClockLength(loop, 0.75), 8 / 0.75);
  // 非法倍率按原速处理
  assert.equal(loopWallClockLength(loop, 0), 8);
});

test('shouldWrap 在到达 B 点后返回 true', () => {
  const loop = { a: 1, b: 4 };
  assert.equal(shouldWrap(3.9, loop), false);
  assert.equal(shouldWrap(4, loop), true);
  assert.equal(shouldWrap(10, loop), true);
  assert.equal(shouldWrap(3.9, null), false);
});

test('alignToLoop 把循环外的游标拉回 A 点', () => {
  const loop = { a: 5, b: 9 };
  assert.equal(alignToLoop(6, loop), 6);
  assert.equal(alignToLoop(1, loop), 5);
  assert.equal(alignToLoop(9, loop), 5);
  assert.equal(alignToLoop(20, loop), 5);
  assert.equal(alignToLoop(6, null), 6);
});
