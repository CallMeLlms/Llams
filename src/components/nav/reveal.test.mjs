import test from "node:test";
import assert from "node:assert/strict";
import { inkCovers, shuffled, textVisible } from "./reveal.ts";

test("shuffled is a permutation", () => {
  const s = shuffled(6);
  assert.equal(s.length, 6);
  assert.deepEqual([...s].sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(shuffled(6, () => 0), shuffled(6, () => 0));
});

test("textVisible flips at 0.5", () => {
  assert.equal(textVisible(0.49), false);
  assert.equal(textVisible(0.5), true);
  assert.equal(textVisible(1), true);
});

test("inkCovers: empty at 0 and 1, full at 0.5", () => {
  for (const t of [0, 0.5, 1]) {
    assert.equal(inkCovers(t, 0), false);
    assert.equal(inkCovers(t, 1), false);
    assert.equal(inkCovers(t, 0.5), true);
  }
});

test("inkCovers: left fills first", () => {
  assert.equal(inkCovers(0, 0.3), true);
  assert.equal(inkCovers(1, 0.3), false);
});
