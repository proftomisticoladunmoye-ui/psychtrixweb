import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, randn } from './_helpers';
import { CFAEstimator, CFAModel } from '../src/lib/confirmatoryFactorAnalysis';

// Two correlated factors (r = 0.3). F1 -> x1,x2,x3 ; F2 -> x4,x5,x6.
// xij = λ·Fi + e, e ~ N(0, 1-λ²), so the data are already standardized.
const LAMB = [0.8, 0.7, 0.75, 0.8, 0.7, 0.75];
const NAMES = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'];
function makeTwoFactorData(n = 800, r = 0.3, seed = 7): number[][] {
  const rng = mulberry32(seed);
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) {
    const z1 = randn(rng), z2 = randn(rng);
    const F1 = z1;
    const F2 = r * z1 + Math.sqrt(1 - r * r) * z2; // corr(F1,F2) = r
    const F = [F1, F1, F1, F2, F2, F2];
    rows.push(LAMB.map((lam, k) => lam * F[k] + Math.sqrt(1 - lam * lam) * randn(rng)));
  }
  return rows;
}

const MODEL: CFAModel = {
  latentVariables: { F1: ['x1', 'x2', 'x3'], F2: ['x4', 'x5', 'x6'] },
  correlations: [['F1', 'F2']],
};

test('CFAEstimator recovers known two-factor loadings and factor correlation', () => {
  const data = makeTwoFactorData();
  const t0 = Date.now();
  const r = CFAEstimator.estimate(data, MODEL, NAMES, { estimator: 'ULS' });
  const ms = Date.now() - t0;

  // Accuracy: each standardized loading within 0.12 of its true value.
  assert.equal(r.factorLoadings.length, 6);
  for (const fl of r.factorLoadings) {
    const k = NAMES.indexOf(fl.indicator);
    const err = Math.abs(fl.std_estimate - LAMB[k]);
    assert.ok(err < 0.12, `loading ${fl.indicator} ${fl.std_estimate.toFixed(3)} vs true ${LAMB[k]} (err ${err.toFixed(3)})`);
    assert.ok(fl.pvalue < 0.001, `loading ${fl.indicator} significant`);
  }

  // Factor correlation ~ 0.3.
  const fc = r.factorCorrelations?.find((c) => (c.factor1 === 'F1' && c.factor2 === 'F2') || (c.factor1 === 'F2' && c.factor2 === 'F1'));
  assert.ok(fc, 'factor correlation reported');
  assert.ok(Math.abs(fc!.estimate - 0.3) < 0.12, `factor corr ${fc!.estimate.toFixed(3)} ~ 0.3`);

  // Correctly specified model -> good fit, positive df (6 items, 2 factors -> df 8).
  assert.ok(Number.isFinite(r.fitIndices.cfi) && r.fitIndices.cfi > 0.95, `CFI ${r.fitIndices.cfi.toFixed(3)} > .95`);
  assert.ok(r.fitIndices.rmsea < 0.08, `RMSEA ${r.fitIndices.rmsea.toFixed(3)} < .08`);
  assert.equal(r.fitIndices.df, 8, 'df = 8 for a 2-factor/6-indicator CFA');

  // Responsiveness: a 800x6 CFA should solve well under a second.
  assert.ok(ms < 1500, `CFA solved in ${ms}ms`);
});

test('CFAEstimator: a mis-specified single-factor model fits the two-factor data worse', () => {
  const data = makeTwoFactorData();
  const twoF = CFAEstimator.estimate(data, MODEL, NAMES, { estimator: 'ULS' });
  const oneF = CFAEstimator.estimate(
    data, { latentVariables: { G: NAMES } }, NAMES, { estimator: 'ULS' });
  // The true (two-factor) model should fit at least as well as the wrong one.
  assert.ok(twoF.fitIndices.cfi >= oneF.fitIndices.cfi - 1e-9, 'two-factor CFI ≥ one-factor CFI');
  assert.ok(twoF.fitIndices.rmsea <= oneF.fitIndices.rmsea + 1e-9, 'two-factor RMSEA ≤ one-factor RMSEA');
});
