// Content validity: Lawshe's Content Validity Ratio (CVR) and its critical
// values. Kept as a standalone, dependency-free module so the numbers are unit
// testable and identical wherever they're used.

// CVR = (n_e − N/2) / (N/2), where n_e = experts rating the item "essential"
// and N = total experts (Lawshe, 1975). Range [−1, +1].
export function computeCVR(essential: number, total: number): number {
  if (total <= 0) return 0;
  const half = total / 2;
  return (essential - half) / half;
}

// Critical CVR values, one-tailed p = .05 (Lawshe, 1975, as reproduced in the
// literature). Only specific panel sizes are tabulated; for sizes in between we
// interpolate linearly rather than fall back to the most-strict value (the old
// behaviour returned 0.99 for e.g. 17 raters, wrongly rejecting valid items).
const LAWSHE: Array<[number, number]> = [
  [5, 0.99], [6, 0.99], [7, 0.99], [8, 0.75], [9, 0.78], [10, 0.62], [11, 0.59],
  [12, 0.56], [13, 0.54], [14, 0.51], [15, 0.49], [20, 0.42], [25, 0.37],
  [30, 0.33], [35, 0.31], [40, 0.29],
];

export function cvrCriticalValue(n: number): number {
  const first = LAWSHE[0], last = LAWSHE[LAWSHE.length - 1];
  if (n <= first[0]) return first[1];
  if (n >= last[0]) return last[1];
  for (let i = 0; i < LAWSHE.length - 1; i++) {
    const [n1, v1] = LAWSHE[i];
    const [n2, v2] = LAWSHE[i + 1];
    if (n === n1) return v1;
    if (n > n1 && n < n2) {
      // linear interpolation between adjacent tabulated panel sizes
      return Math.round((v1 + (v2 - v1) * ((n - n1) / (n2 - n1))) * 1000) / 1000;
    }
  }
  return last[1];
}
