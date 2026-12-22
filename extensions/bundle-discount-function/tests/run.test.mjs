// Run: node --test tests/run.test.mjs   (from extensions/bundle-discount-function)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/run.js', import.meta.url), 'utf8');
const { run } = await import('data:text/javascript,' + encodeURIComponent(source));

const line = (id, quantity, bundleId) => ({
  id,
  quantity,
  bundleItem: bundleId ? { value: 'true' } : null,
  bundleId: bundleId ? { value: bundleId } : null,
});
const input = (date, lines) => ({
  cart: { lines },
  discount: { discountClasses: ['PRODUCT'] },
  shop: { localTime: { date } },
});
const result = (date, lines) =>
  Object.fromEntries(
    (run(input(date, lines)).operations[0]?.productDiscountsAdd.candidates ?? []).map((c) => [
      c.targets[0].cartLine.id,
      c.value.percentage.value,
    ]),
  );
const pct = (date, qty) => result(date, [line('a', qty, 'b1')]).a ?? 0;

test('before Dec 22 the old tiers stay', () => {
  assert.deepEqual([1, 2, 3, 4, 7].map((q) => pct('2026-12-21', q)), [0, 15, 20, 25, 25]);
});
test('from Dec 22 the New Year tiers apply, with no end', () => {
  for (const date of ['2026-12-22', '2026-12-31', '2027-01-15']) {
    assert.deepEqual([1, 2, 3, 4, 7].map((q) => pct(date, q)), [10, 15, 25, 30, 30]);
  }
});
test('missing date falls back to the old tiers', () => {
  assert.deepEqual([1, 4].map((q) => pct(undefined, q)), [0, 25]);
});
test('free gift and non-bundle lines are neither discounted nor counted', () => {
  assert.deepEqual(
    result('2026-12-22', [line('a', 1, 'b1'), line('b', 2, 'b1'), line('gift', 1), line('other', 3)]),
    { a: 25, b: 25 },
  );
});
test('separate bundles get their own tier', () => {
  assert.deepEqual(result('2026-12-22', [line('a', 1, 'b1'), line('b', 4, 'b2')]), { a: 10, b: 30 });
});
test('no output without the PRODUCT class', () => {
  const i = input('2026-12-22', [line('a', 4, 'b1')]);
  i.discount.discountClasses = [];
  assert.deepEqual(run(i), { operations: [] });
});
