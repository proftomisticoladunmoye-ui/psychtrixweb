import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCVR, cvrCriticalValue } from '../src/lib/contentValidity';

test('computeCVR matches Lawshe formula (n_e − N/2)/(N/2)', () => {
  assert.equal(computeCVR(10, 10), 1);     // all essential
  assert.equal(computeCVR(5, 10), 0);      // half essential
  assert.equal(computeCVR(0, 10), -1);     // none essential
  assert.equal(computeCVR(8, 10), 0.6);    // (8-5)/5
  assert.equal(computeCVR(0, 0), 0);       // guard
});

test('cvrCriticalValue returns the exact tabulated Lawshe (1975) values', () => {
  const exact: Array<[number, number]> = [
    [5, 0.99], [7, 0.99], [8, 0.75], [9, 0.78], [10, 0.62], [15, 0.49],
    [20, 0.42], [25, 0.37], [30, 0.33], [35, 0.31], [40, 0.29],
  ];
  for (const [n, v] of exact) assert.equal(cvrCriticalValue(n), v, `n=${n}`);
});

test('cvrCriticalValue interpolates untabulated panel sizes (fixes 0.99 fallthrough)', () => {
  // n=17 sits between 15 (0.49) and 20 (0.42) -> ~0.462, NOT 0.99.
  const c17 = cvrCriticalValue(17);
  assert.ok(c17 > 0.42 && c17 < 0.49, `n=17 interpolated (${c17})`);
  assert.ok(Math.abs(c17 - 0.462) < 0.005, `n=17 ≈ 0.462 (${c17})`);
  // Monotonic non-increasing across the upper range.
  for (let n = 15; n < 40; n++) {
    assert.ok(cvrCriticalValue(n) >= cvrCriticalValue(n + 1) - 1e-9, `non-increasing at n=${n}`);
  }
});

test('cvrCriticalValue clamps outside the table', () => {
  assert.equal(cvrCriticalValue(3), 0.99);   // below min
  assert.equal(cvrCriticalValue(100), 0.29); // above max
});

test('a clearly-essential item is significant at a 17-expert panel (regression)', () => {
  // 15 of 17 experts say "essential": CVR ≈ 0.76, must clear the ~0.46 threshold.
  const cvr = computeCVR(15, 17);
  assert.ok(cvr >= cvrCriticalValue(17), `CVR ${cvr.toFixed(3)} ≥ crit ${cvrCriticalValue(17)}`);
});
