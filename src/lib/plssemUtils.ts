export interface PLSSEMConstruct {
  id: string;
  name: string;
  type: 'reflective' | 'formative';
  order: 1 | 2 | 3;
  indicators: string[];
  higherOrderOf?: string[];
}

export interface PLSSEMPath {
  from: string;
  to: string;
  coefficient?: number;
  tValue?: number;
  pValue?: number;
  ci?: [number, number];
}

export interface PLSSEMModel {
  constructs: PLSSEMConstruct[];
  paths: PLSSEMPath[];
  groupVariable?: string;
}

export interface MeasurementModelResults {
  reflective: {
    [construct: string]: {
      indicators: Array<{
        name: string;
        loading: number;
        tValue: number;
        pValue: number;
        reliability: number;
      }>;
      cronbachAlpha: number;
      compositeReliability: number;
      rhoA: number;
      ave: number;
    };
  };
  formative: {
    [construct: string]: {
      indicators: Array<{
        name: string;
        weight: number;
        loading: number;
        tValue: number;
        pValue: number;
        vif: number;
      }>;
    };
  };
  discriminantValidity: {
    fornellLarcker: number[][];
    htmt: number[][];
    constructNames: string[];
  };
}

export interface StructuralModelResults {
  paths: PLSSEMPath[];
  rSquared: { [construct: string]: number };
  adjustedRSquared: { [construct: string]: number };
  fSquared: { [path: string]: number };
  vif: { [construct: string]: number };
  qSquared: { [construct: string]: number };
  globalFit: {
    srmr: number;
    nfi: number;
    dULS: number;
    dG: number;
  };
}

export function calculateCorrelationMatrix(data: number[][]): number[][] {
  if (!data || data.length === 0 || !data[0]) {
    return [];
  }

  const n = data.length;
  const m = data[0].length;
  const corr: number[][] = [];

  for (let i = 0; i < m; i++) {
    corr[i] = [];
    for (let j = 0; j < m; j++) {
      if (i === j) {
        corr[i][j] = 1;
      } else {
        const xi = data.map(row => row[i]).filter(v => isFinite(v));
        const xj = data.map(row => row[j]).filter(v => isFinite(v));
        corr[i][j] = pearsonCorrelation(xi, xj);
      }
    }
  }

  return corr;
}

export function pearsonCorrelation(x: number[], y: number[]): number {
  if (!x || !y || x.length === 0 || y.length === 0 || x.length !== y.length) {
    return 0;
  }
  // Tight single-pass loops (no reduce/closure allocation) — this is called
  // thousands of times inside the PLS iteration and bootstrap.
  const n = x.length;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; }
  const meanX = sx / n, meanY = sy / n;
  let num = 0, denX = 0, denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX, dy = y[i] - meanY;
    num += dx * dy; denX += dx * dx; denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return 0;
  return num / Math.sqrt(denX * denY);
}

export function standardize(data: number[][]): number[][] {
  if (!data || data.length === 0 || !data[0]) {
    return [];
  }
  const rows = data.length;
  const m = data[0].length;
  // Pre-allocate the result once; compute each column's mean/sd in a single
  // pass over the rows instead of allocating map()/filter() arrays per column.
  const out: number[][] = new Array(rows);
  for (let i = 0; i < rows; i++) out[i] = new Array(m);

  for (let j = 0; j < m; j++) {
    let sum = 0, cnt = 0;
    for (let i = 0; i < rows; i++) { const v = data[i][j]; if (isFinite(v)) { sum += v; cnt++; } }
    if (cnt === 0) { for (let i = 0; i < rows; i++) out[i][j] = 0; continue; }
    const mean = sum / cnt;
    let ss = 0;
    for (let i = 0; i < rows; i++) { const v = data[i][j]; if (isFinite(v)) { const d = v - mean; ss += d * d; } }
    const std = Math.sqrt(ss / Math.max(1, cnt - 1));
    if (std === 0) { for (let i = 0; i < rows; i++) out[i][j] = 0; }
    else { for (let i = 0; i < rows; i++) out[i][j] = (data[i][j] - mean) / std; }
  }
  return out;
}

function multipleRegression(y: number[], X: number[][]): number[] {
  if (!y || y.length === 0 || !X || X.length === 0 || !X[0] || X[0].length === 0) return [];
  const n = y.length;
  const m = X[0].length;

  const XtX: number[][] = Array(m).fill(0).map(() => Array(m).fill(0));
  const Xty: number[] = Array(m).fill(0);

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      for (let k = 0; k < n; k++) {
        XtX[i][j] += X[k][i] * X[k][j];
      }
    }
    for (let k = 0; k < n; k++) {
      Xty[i] += X[k][i] * y[k];
    }
  }

  const coefficients = solveLinearSystem(XtX, Xty);
  return coefficients;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const augmented = A.map((row, i) => [...row, b[i]]);

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(augmented[k][i]) > Math.abs(augmented[maxRow][i])) {
        maxRow = k;
      }
    }

    [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

    if (Math.abs(augmented[i][i]) < 1e-10) continue;

    for (let k = i + 1; k < n; k++) {
      const factor = augmented[k][i] / augmented[i][i];
      for (let j = i; j <= n; j++) {
        augmented[k][j] -= factor * augmented[i][j];
      }
    }
  }

  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = augmented[i][n];
    for (let j = i + 1; j < n; j++) {
      x[i] -= augmented[i][j] * x[j];
    }
    if (Math.abs(augmented[i][i]) > 1e-10) {
      x[i] /= augmented[i][i];
    }
  }

  return x;
}

export function runPLSAlgorithm(
  data: number[][],
  model: PLSSEMModel,
  settings: {
    weightingScheme: 'centroid' | 'factorial' | 'path';
    maxIterations: number;
    convergenceCriterion: number;
  },
  columns?: string[]
): {
  outerWeights: { [construct: string]: number[] };
  innerWeights: { [construct: string]: number };
  latentScores: { [construct: string]: number[] };
  converged: boolean;
  iterations: number;
} {
  const { weightingScheme, maxIterations, convergenceCriterion } = settings;
  const constructs = model.constructs;
  const n = data.length;

  const standardizedData = standardize(data);

  const indicatorIndices: { [constructId: string]: number[] } = {};

  if (columns && columns.length > 0) {
    constructs.forEach(construct => {
      indicatorIndices[construct.id] = construct.indicators.map(indName => {
        const idx = columns.indexOf(indName);
        if (idx === -1) {
          console.warn(`Indicator "${indName}" not found in dataset columns. Using sequential index as fallback.`);
          return 0;
        }
        return idx;
      });
    });
  } else {
    let currentIdx = 0;
    constructs.forEach(construct => {
      indicatorIndices[construct.id] = construct.indicators.map(() => currentIdx++);
    });
  }

  let outerWeights: { [construct: string]: number[] } = {};
  let latentScores: { [construct: string]: number[] } = {};

  constructs.forEach(construct => {
    outerWeights[construct.id] = construct.indicators.map(() => 1 / Math.sqrt(construct.indicators.length));
  });

  let converged = false;
  let iterations = 0;

  for (iterations = 0; iterations < maxIterations; iterations++) {
    const oldWeights = JSON.parse(JSON.stringify(outerWeights));

    constructs.forEach(construct => {
      const indices = indicatorIndices[construct.id];
      const scores: number[] = new Array(n).fill(0);

      for (let i = 0; i < n; i++) {
        for (let j = 0; j < indices.length; j++) {
          scores[i] += standardizedData[i][indices[j]] * outerWeights[construct.id][j];
        }
      }

      // Standardize to mean=0, sd=1 so inner correlations are well-defined
      const mean = scores.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1));
      latentScores[construct.id] = scores.map(s => sd > 0 ? (s - mean) / sd : 0);
    });

    // Step 2: Inner approximation — compute inner proxy z̃_j = Σ_i e_ij * z_i
    // where e_ij = inner weight for adjacent construct i with respect to j
    // Lohmöller (1989): path weighting, centroid, or factorial scheme
    const innerProxyScores: { [constructId: string]: number[] } = {};

    constructs.forEach(construct => {
      const predecessors = model.paths.filter(p => p.to === construct.id).map(p => p.from);
      const successors = model.paths.filter(p => p.from === construct.id).map(p => p.to);

      if (predecessors.length === 0 && successors.length === 0) {
        // Isolated construct: inner proxy = outer latent score (no adjacent constructs)
        innerProxyScores[construct.id] = [...latentScores[construct.id]];
        return;
      }

      // Build inner weights (scalars) for each adjacent construct
      const innerWeightMap: { [connectedId: string]: number } = {};

      predecessors.forEach(connectedId => {
        const corr = pearsonCorrelation(latentScores[construct.id], latentScores[connectedId]);
        if (weightingScheme === 'centroid') {
          innerWeightMap[connectedId] = Math.sign(corr);
        } else if (weightingScheme === 'factorial') {
          innerWeightMap[connectedId] = corr;
        } else {
          // Path weighting — predecessor: use OLS regression weight (corr for simple regression)
          innerWeightMap[connectedId] = corr;
        }
      });

      successors.forEach(connectedId => {
        const corr = pearsonCorrelation(latentScores[construct.id], latentScores[connectedId]);
        if (weightingScheme === 'centroid') {
          innerWeightMap[connectedId] = Math.sign(corr);
        } else {
          // Factorial and path schemes both weight a SUCCESSOR by the bivariate
          // correlation (Lohmöller 1989: predecessors get regression weights,
          // successors get correlations). Only the centroid scheme uses the sign.
          innerWeightMap[connectedId] = corr;
        }
      });

      // For path weighting with multiple predecessors: use regression coefficients
      if (weightingScheme === 'path' && predecessors.length > 1) {
        const yScores = latentScores[construct.id];
        const X: number[][] = [];
        for (let i = 0; i < n; i++) {
          X[i] = predecessors.map(pid => latentScores[pid]?.[i] || 0);
        }
        try {
          const coeffs = multipleRegression(yScores, X);
          predecessors.forEach((pid, k) => { innerWeightMap[pid] = coeffs[k]; });
        } catch { /* keep correlation-based weights */ }
      }

      // Inner proxy: z̃_j = Σ_i e_ij * z_i (weighted sum of adjacent latent scores)
      const proxy: number[] = new Array(n).fill(0);
      for (const [connectedId, w] of Object.entries(innerWeightMap)) {
        const connectedScores = latentScores[connectedId];
        if (!connectedScores) continue;
        for (let i = 0; i < n; i++) {
          proxy[i] += w * connectedScores[i];
        }
      }
      innerProxyScores[construct.id] = proxy;
    });

    // Step 3: Update outer weights using inner proxy scores
    // Reflective: w_j = (1/n) * X_j' * z̃_j  (unnormalized, then scale so E[z_j²] ≈ 1)
    // Formative:  w_j = (X_j'X_j)^{-1} X_j' z̃_j  (OLS coefficients)
    constructs.forEach(construct => {
      const indices = indicatorIndices[construct.id];
      const proxy = innerProxyScores[construct.id] || latentScores[construct.id];

      if (construct.type === 'reflective') {
        // Outer weights ∝ covariance(indicator, inner proxy)
        const newWeights: number[] = indices.map(colIdx => {
          const col = standardizedData.map(row => row[colIdx]);
          return pearsonCorrelation(col, proxy);
        });
        // Normalize so the resulting latent score has unit variance
        const norm = Math.sqrt(newWeights.reduce((s, w) => s + w * w, 0));
        outerWeights[construct.id] = newWeights.map(w => norm > 0 ? w / norm : 0);
      } else {
        // Formative: OLS of inner proxy on standardized indicators (no intercept)
        const X: number[][] = new Array(n);
        for (let i = 0; i < n; i++) {
          X[i] = indices.map(idx => standardizedData[i][idx]);
        }
        try {
          outerWeights[construct.id] = multipleRegression(proxy, X);
        } catch {
          // Fallback: use correlations
          outerWeights[construct.id] = indices.map(colIdx => {
            const col = standardizedData.map(row => row[colIdx]);
            return pearsonCorrelation(col, proxy);
          });
        }
      }
    });

    let maxChange = 0;
    constructs.forEach(construct => {
      outerWeights[construct.id].forEach((weight, idx) => {
        const change = Math.abs(weight - oldWeights[construct.id][idx]);
        maxChange = Math.max(maxChange, change);
      });
    });

    if (maxChange < convergenceCriterion) {
      converged = true;
      break;
    }
  }

  constructs.forEach(construct => {
    const indices = indicatorIndices[construct.id];
    const scores: number[] = new Array(n).fill(0);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < indices.length; j++) {
        scores[i] += standardizedData[i][indices[j]] * outerWeights[construct.id][j];
      }
    }

    // Standardize final scores to unit variance (SmartPLS convention) and
    // rescale the outer weights to match, so score = X_std · w exactly.
    // Without this the regression coefficients between constructs are not
    // standardized path coefficients.
    const mean = scores.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(scores.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1));
    if (sd > 1e-12) {
      latentScores[construct.id] = scores.map(s => (s - mean) / sd);
      outerWeights[construct.id] = outerWeights[construct.id].map(w => w / sd);
    } else {
      latentScores[construct.id] = scores.map(() => 0);
    }
  });

  return {
    outerWeights,
    innerWeights: {},
    latentScores,
    converged,
    iterations: iterations + 1
  };
}

export function calculateOuterLoadings(
  data: number[][],
  construct: PLSSEMConstruct,
  latentScores: number[],
  columns?: string[]
): number[] {
  const standardizedData = standardize(data);

  return construct.indicators.map((indicatorName, idx) => {
    let colIdx = idx;
    if (columns && columns.length > 0) {
      colIdx = columns.indexOf(indicatorName);
      if (colIdx === -1) {
        console.warn(`Indicator "${indicatorName}" not found in dataset columns`);
        colIdx = idx;
      }
    }
    const indicatorData = standardizedData.map(row => row[colIdx]);
    return pearsonCorrelation(indicatorData, latentScores);
  });
}

/**
 * Calculate Cronbach's Alpha from item correlations
 * @param correlations - Correlation matrix for the items in a construct
 * @returns Cronbach's Alpha coefficient
 */
export function calculateCronbachAlpha(correlations: number[][]): number {
  const k = correlations.length;
  if (k < 2) return 0;

  // Sum unique pairs only (i < j); matrix is symmetric
  let sumCorr = 0;
  let pairCount = 0;
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      sumCorr += correlations[i][j];
      pairCount++;
    }
  }

  if (pairCount === 0) return 0;
  const avgCorr = sumCorr / pairCount;
  return (k * avgCorr) / (1 + (k - 1) * avgCorr);
}

/**
 * Calculate Cronbach's Alpha directly from data
 * @param data - Numeric data matrix
 * @param indicatorIndices - Indices of the indicators for this construct
 * @returns Cronbach's Alpha coefficient
 */
export function calculateCronbachAlphaFromData(data: number[][], indicatorIndices: number[]): number {
  const k = indicatorIndices.length;
  if (k < 2) return 0;

  // Extract only the relevant columns
  const itemData = data.map(row => indicatorIndices.map(idx => row[idx]));

  // Calculate item variances and covariances
  const itemVariances = indicatorIndices.map(idx => {
    const col = data.map(row => row[idx]);
    const mean = col.reduce((a, b) => a + b, 0) / col.length;
    return col.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (col.length - 1);
  });

  // Calculate total score variance
  const totalScores = itemData.map(row => row.reduce((a, b) => a + b, 0));
  const totalMean = totalScores.reduce((a, b) => a + b, 0) / totalScores.length;
  const totalVariance = totalScores.reduce((sum, val) => sum + Math.pow(val - totalMean, 2), 0) / (totalScores.length - 1);

  const sumItemVariances = itemVariances.reduce((a, b) => a + b, 0);

  if (totalVariance === 0) return 0;

  return (k / (k - 1)) * (1 - sumItemVariances / totalVariance);
}

export function calculateCompositeReliability(loadings: number[]): number {
  const sumLoadings = loadings.reduce((a, b) => a + Math.abs(b), 0);
  const sumSquaredLoadings = loadings.reduce((a, b) => a + b * b, 0);
  const sumErrors = loadings.reduce((a, b) => a + (1 - b * b), 0);

  if (sumLoadings === 0) return 0;
  return (sumLoadings * sumLoadings) / (sumLoadings * sumLoadings + sumErrors);
}

/**
 * Dijkstra–Henseler's ρ_A (Dijkstra & Henseler 2015, Eq. 15) — exact formula:
 *
 *   ρ_A = (w'w)² · [w'(S − diag(S))w] / [w'(ww' − diag(ww'))w]
 *
 * where w = outer weights of the construct and S = correlation matrix of its
 * indicators. Falls back to weights ∝ loadings when weights are not supplied.
 */
export function calculateRhoA(loadings: number[], correlations: number[][], weights?: number[]): number {
  const k = loadings.length;
  if (k < 2) return 0;

  // The formula requires the weights that give the composite UNIT VARIANCE
  // (w'Sw = 1) — the scale ρ_A is not invariant to. Rescale to enforce it.
  let w = weights && weights.length === k ? [...weights] : [...loadings];
  let wSw = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++)
      wSw += w[i] * (i === j ? 1 : (correlations[i]?.[j] ?? 0)) * w[j];
  if (wSw <= 1e-12) return 0;
  const scale = 1 / Math.sqrt(wSw);
  w = w.map(v => v * scale);

  // w'(S − diag(S))w  — off-diagonal part of the indicator correlation matrix
  let quadS = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++)
      if (i !== j) quadS += w[i] * (correlations[i]?.[j] ?? 0) * w[j];

  // w'(ww' − diag(ww'))w — off-diagonal part of ww'
  let quadW = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++)
      if (i !== j) quadW += w[i] * (w[i] * w[j]) * w[j];

  if (Math.abs(quadW) < 1e-12) return 0;
  const ww = w.reduce((s, v) => s + v * v, 0);
  const rhoA = (ww * ww) * quadS / quadW;
  return Math.max(0, Math.min(1, rhoA));
}

export function calculateAVE(loadings: number[]): number {
  if (loadings.length === 0) return 0;
  const sumSq = loadings.reduce((a, b) => a + b * b, 0);
  const sumErr = loadings.reduce((a, b) => a + (1 - b * b), 0);
  return (sumSq + sumErr) > 0 ? sumSq / (sumSq + sumErr) : 0;
}

export function calculateVIF(rawData: number[][]): number[] {
  if (!rawData || rawData.length === 0 || !rawData[0]) return [];
  // VIF is computed from a no-intercept OLS (multipleRegression adds no
  // constant), which is only valid on centered data. Standardize the columns
  // first so mean-centering is guaranteed regardless of the caller — otherwise
  // raw (non-zero-mean) indicators give distorted R² and biased VIFs.
  const data = standardize(rawData);
  const n = data.length;
  const m = data[0].length;
  const vifs: number[] = [];

  for (let i = 0; i < m; i++) {
    if (m === 1) {
      vifs[i] = 1.0;
      continue;
    }

    const y = data.map(row => row[i]);
    const X: number[][] = data.map(row =>
      row.filter((_, j) => j !== i)
    );

    if (X[0].length === 0) {
      vifs[i] = 1.0;
      continue;
    }

    try {
      const rSquared = calculateRSquaredForRegression(y, X);
      const vif = 1 / Math.max(1 - rSquared, 0.001);
      vifs[i] = Math.min(vif, 100);
    } catch (e) {
      vifs[i] = 1.5;
    }
  }

  return vifs;
}

/**
 * Structural (inner) VIF — collinearity among the predictor constructs of each
 * endogenous construct (Hair et al.: values < 5, ideally < 3). Computed on the
 * standardized latent scores, per endogenous construct's regression.
 * Returns { endogenousId: { predictorId: vif } }.
 */
export function calculateInnerVIF(
  latentScores: { [construct: string]: number[] },
  model: PLSSEMModel,
): { [endoId: string]: { [predId: string]: number } } {
  const out: { [endoId: string]: { [predId: string]: number } } = {};
  const endoIds = [...new Set(model.paths.map(p => p.to))];

  endoIds.forEach(endoId => {
    const preds = model.paths.filter(p => p.to === endoId).map(p => p.from);
    out[endoId] = {};
    if (preds.length < 2) { preds.forEach(p => { out[endoId][p] = 1; }); return; }
    const n = latentScores[preds[0]]?.length || 0;
    if (n === 0) { preds.forEach(p => { out[endoId][p] = 1; }); return; }
    const X: number[][] = new Array(n);
    for (let i = 0; i < n; i++) X[i] = preds.map(p => latentScores[p]?.[i] ?? 0);
    const vifs = calculateVIF(X); // standardized internally
    preds.forEach((p, k) => { out[endoId][p] = vifs[k] ?? 1; });
  });

  return out;
}

function calculateRSquaredForRegression(y: number[], X: number[][]): number {
  if (!y || y.length === 0 || !X || X.length === 0 || !X[0]) return 0;
  const n = y.length;
  const meanY = y.reduce((a, b) => a + b) / n;

  try {
    const coefficients = multipleRegression(y, X);

    const yPred: number[] = [];
    for (let i = 0; i < n; i++) {
      let pred = 0;
      for (let j = 0; j < X[i].length; j++) {
        pred += X[i][j] * coefficients[j];
      }
      yPred.push(pred);
    }

    const ssTot = y.reduce((sum, val) => sum + Math.pow(val - meanY, 2), 0);
    const ssRes = y.reduce((sum, val, i) => sum + Math.pow(val - yPred[i], 2), 0);

    if (ssTot === 0) return 0;
    return Math.max(0, Math.min(1, 1 - (ssRes / ssTot)));
  } catch (e) {
    return 0;
  }
}

export function calculatePathCoefficients(
  latentScores: { [construct: string]: number[] },
  paths: PLSSEMPath[]
): PLSSEMPath[] {
  // Group paths by endogenous construct and run joint OLS for each
  const endogenousConstructs = [...new Set(paths.map(p => p.to))];

  const jointCoefficients: { [pathKey: string]: number } = {};

  endogenousConstructs.forEach(endoId => {
    const incomingPaths = paths.filter(p => p.to === endoId);
    const toScores = latentScores[endoId];
    if (!toScores || incomingPaths.length === 0) return;

    const predictorIds = incomingPaths.map(p => p.from);
    const allPresent = predictorIds.every(id => latentScores[id]);
    if (!allPresent) return;

    const n = toScores.length;

    if (incomingPaths.length === 1) {
      // Simple regression
      const fromScores = latentScores[predictorIds[0]];
      const X = fromScores.map(s => [s]);
      try {
        const coeffs = multipleRegression(toScores, X);
        jointCoefficients[`${predictorIds[0]}->${endoId}`] = coeffs[0];
      } catch {
        jointCoefficients[`${predictorIds[0]}->${endoId}`] = pearsonCorrelation(fromScores, toScores);
      }
    } else {
      // Joint OLS: regress endogenous on ALL predictors simultaneously
      const X: number[][] = [];
      for (let i = 0; i < n; i++) {
        X[i] = predictorIds.map(id => latentScores[id][i]);
      }
      try {
        const coeffs = multipleRegression(toScores, X);
        predictorIds.forEach((id, idx) => {
          jointCoefficients[`${id}->${endoId}`] = coeffs[idx];
        });
      } catch {
        // Fallback to simple correlations
        predictorIds.forEach(id => {
          jointCoefficients[`${id}->${endoId}`] = pearsonCorrelation(latentScores[id], toScores);
        });
      }
    }
  });

  return paths.map(path => ({
    ...path,
    coefficient: jointCoefficients[`${path.from}->${path.to}`] ??
      (latentScores[path.from] && latentScores[path.to]
        ? pearsonCorrelation(latentScores[path.from], latentScores[path.to])
        : 0)
  }));
}

export function calculateRSquared(
  latentScores: { [construct: string]: number[] },
  construct: string,
  predictors: string[]
): number {
  const y = latentScores[construct];
  if (!y || predictors.length === 0) return 0;

  const n = y.length;
  const X: number[][] = [];

  for (let i = 0; i < n; i++) {
    X[i] = predictors.map(pred => latentScores[pred]?.[i] || 0);
  }

  return calculateRSquaredForRegression(y, X);
}

export async function bootstrap(
  data: number[][],
  model: PLSSEMModel,
  settings: any,
  numSamples: number,
  columns?: string[],
  onProgress?: (done: number, total: number) => void
): Promise<{
  pathCoefficients: { [path: string]: number[] };
  loadings: { [construct: string]: number[][] };
  outerWeights: { [construct: string]: number[][] };
}> {
  const results = {
    pathCoefficients: {} as { [path: string]: number[] },
    loadings: {} as { [construct: string]: number[][] },
    outerWeights: {} as { [construct: string]: number[][] }
  };

  model.paths.forEach(path => {
    const key = `${path.from}->${path.to}`;
    results.pathCoefficients[key] = [];
  });

  model.constructs.forEach(construct => {
    results.loadings[construct.id] = [];
    results.outerWeights[construct.id] = [];
  });

  // Precompute each construct's indicator column indices once (constant across
  // resamples) so the loadings loop below avoids repeated columns.indexOf.
  const constructColIdx: { [id: string]: number[] } = {};
  model.constructs.forEach(c => {
    constructColIdx[c.id] = c.indicators
      .map(ind => (columns ? columns.indexOf(ind) : -1))
      .filter(idx => idx !== -1);
  });

  // Reference (full-sample) outer weights, used for construct-level sign
  // correction: a PLS solution is only identified up to the sign of each
  // construct, so a resample can come back mirror-flipped. Without correction
  // the bootstrap distribution of a coefficient becomes bimodal (±), inflating
  // its SE and deflating the t-value. We flip a resampled construct whenever its
  // weight vector points opposite the reference (Tenenhaus et al. 2005).
  const reference = runPLSAlgorithm(data, model, settings, columns);
  const refWeights = reference.outerWeights;

  for (let i = 0; i < numSamples; i++) {
    const sampleIndices = Array.from(
      { length: data.length },
      () => Math.floor(Math.random() * data.length)
    );
    const sample = sampleIndices.map(idx => [...data[idx]]);

    try {
      const plsResults = runPLSAlgorithm(sample, model, settings, columns);

      if (!plsResults.converged) continue;

      // Construct-level sign correction against the reference orientation.
      model.constructs.forEach(c => {
        const wref = refWeights[c.id] || [];
        const ws = plsResults.outerWeights[c.id] || [];
        let dot = 0;
        for (let k = 0; k < Math.min(wref.length, ws.length); k++) dot += wref[k] * ws[k];
        if (dot < 0) {
          plsResults.outerWeights[c.id] = ws.map(w => -w);
          const ls = plsResults.latentScores[c.id];
          if (ls) plsResults.latentScores[c.id] = ls.map(s => -s);
        }
      });

      // Joint OLS per endogenous construct (matches calculatePathCoefficients)
      const endogenousIds = [...new Set(model.paths.map(p => p.to))];
      endogenousIds.forEach(endoId => {
        const incomingPaths = model.paths.filter(p => p.to === endoId);
        const toScores = plsResults.latentScores[endoId];
        if (!toScores || incomingPaths.length === 0) return;

        const predictorIds = incomingPaths.map(p => p.from);
        if (!predictorIds.every(id => plsResults.latentScores[id])) return;

        const n = toScores.length;
        if (incomingPaths.length === 1) {
          const fromScores = plsResults.latentScores[predictorIds[0]];
          const X = fromScores.map(s => [s]);
          try {
            const coeffs = multipleRegression(toScores, X);
            results.pathCoefficients[`${predictorIds[0]}->${endoId}`].push(coeffs[0]);
          } catch {
            results.pathCoefficients[`${predictorIds[0]}->${endoId}`].push(
              pearsonCorrelation(fromScores, toScores)
            );
          }
        } else {
          const X: number[][] = [];
          for (let row = 0; row < n; row++) {
            X[row] = predictorIds.map(id => plsResults.latentScores[id][row]);
          }
          try {
            const coeffs = multipleRegression(toScores, X);
            predictorIds.forEach((id, idx) => {
              results.pathCoefficients[`${id}->${endoId}`].push(coeffs[idx]);
            });
          } catch {
            predictorIds.forEach(id => {
              results.pathCoefficients[`${id}->${endoId}`].push(
                pearsonCorrelation(plsResults.latentScores[id], toScores)
              );
            });
          }
        }
      });

      // Standardize the resample ONCE, then read loadings as the correlation of
      // each standardized indicator column with the construct's latent score —
      // instead of calculateOuterLoadings re-standardizing the whole sample per
      // construct (the dominant redundant cost in the bootstrap).
      const stdSample = standardize(sample);
      model.constructs.forEach(construct => {
        const latentScores = plsResults.latentScores[construct.id];
        if (!latentScores) return;
        const idxs = constructColIdx[construct.id];
        const loadings = idxs.map(colIdx => {
          const col = new Array(stdSample.length);
          for (let r = 0; r < stdSample.length; r++) col[r] = stdSample[r][colIdx];
          return pearsonCorrelation(col, latentScores);
        });
        results.loadings[construct.id].push(loadings);
        results.outerWeights[construct.id].push(plsResults.outerWeights[construct.id] || []);
      });
    } catch (e) {
      continue;
    }

    // Yield to the event loop every ~200 subsamples so the UI can repaint a
    // progress bar instead of freezing for the whole run.
    if ((i & 199) === 0) {
      onProgress?.(i, numSamples);
      await new Promise<void>(r => setTimeout(r));
    }
  }

  onProgress?.(numSamples, numSamples);
  return results;
}

/**
 * Calculate standard errors from bootstrap distribution
 */
export function calculateStandardError(values: number[]): number {
  if (values.length < 2) return 0;

  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  // Use n-1 denominator: SE from bootstrap is the SD of the bootstrap distribution
  const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (values.length - 1);

  return Math.sqrt(variance);
}

export function calculateConfidenceInterval(
  values: number[],
  confidenceLevel: number
): [number, number] {
  if (values.length === 0) return [0, 0];

  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const alpha = 1 - confidenceLevel;

  const lowerIndex = Math.max(0, Math.floor(n * (alpha / 2)));
  const upperIndex = Math.min(n - 1, Math.floor(n * (1 - alpha / 2)));

  return [sorted[lowerIndex], sorted[upperIndex]];
}

/**
 * Calculate Fornell-Larcker criterion for discriminant validity
 * Each construct's AVE square root should be greater than its correlations with other constructs
 */
export function calculateFornellLarcker(
  latentScores: { [construct: string]: number[] },
  aveValues: { [construct: string]: number },
  constructs: PLSSEMConstruct[]
): number[][] {
  const n = constructs.length;
  const fl: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        fl[i][j] = Math.sqrt(aveValues[constructs[i].name] || 0);
      } else {
        const scoresI = latentScores[constructs[i].id];
        const scoresJ = latentScores[constructs[j].id];
        if (scoresI && scoresJ) {
          fl[i][j] = Math.abs(pearsonCorrelation(scoresI, scoresJ));
        } else {
          fl[i][j] = 0;
        }
      }
    }
  }

  return fl;
}

export function calculateHTMT(
  data: number[][],
  constructs: PLSSEMConstruct[],
  columns?: string[]
): number[][] {
  const n = constructs.length;
  const htmt: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));

  const standardizedData = standardize(data);

  const constructIndicatorIndices: number[][] = [];

  if (columns && columns.length > 0) {
    constructs.forEach((construct) => {
      const indices = construct.indicators.map(indName => {
        const idx = columns.indexOf(indName);
        if (idx === -1) {
          console.warn(`Indicator "${indName}" not found in dataset columns for HTMT calculation`);
          return 0;
        }
        return idx;
      });
      constructIndicatorIndices.push(indices);
    });
  } else {
    let currentIdx = 0;
    constructs.forEach((construct) => {
      const indices: number[] = [];
      construct.indicators.forEach(() => {
        indices.push(currentIdx++);
      });
      constructIndicatorIndices.push(indices);
    });
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        htmt[i][j] = 1;
        continue;
      }

      const indicesI = constructIndicatorIndices[i];
      const indicesJ = constructIndicatorIndices[j];

      let betweenSum = 0;
      let betweenCount = 0;
      for (const idxI of indicesI) {
        for (const idxJ of indicesJ) {
          const xi = standardizedData.map(row => row[idxI]);
          const xj = standardizedData.map(row => row[idxJ]);
          betweenSum += Math.abs(pearsonCorrelation(xi, xj));
          betweenCount++;
        }
      }
      const betweenAvg = betweenCount > 0 ? betweenSum / betweenCount : 0;

      let withinSumI = 0;
      let withinCountI = 0;
      for (let k1 = 0; k1 < indicesI.length; k1++) {
        for (let k2 = k1 + 1; k2 < indicesI.length; k2++) {
          const x1 = standardizedData.map(row => row[indicesI[k1]]);
          const x2 = standardizedData.map(row => row[indicesI[k2]]);
          withinSumI += Math.abs(pearsonCorrelation(x1, x2));
          withinCountI++;
        }
      }
      const withinAvgI = withinCountI > 0 ? withinSumI / withinCountI : 1;

      let withinSumJ = 0;
      let withinCountJ = 0;
      for (let k1 = 0; k1 < indicesJ.length; k1++) {
        for (let k2 = k1 + 1; k2 < indicesJ.length; k2++) {
          const x1 = standardizedData.map(row => row[indicesJ[k1]]);
          const x2 = standardizedData.map(row => row[indicesJ[k2]]);
          withinSumJ += Math.abs(pearsonCorrelation(x1, x2));
          withinCountJ++;
        }
      }
      const withinAvgJ = withinCountJ > 0 ? withinSumJ / withinCountJ : 1;

      const withinAvg = Math.sqrt(withinAvgI * withinAvgJ);
      htmt[i][j] = withinAvg > 0 ? betweenAvg / withinAvg : 0;
    }
  }

  return htmt;
}

/**
 * Calculate Cohen's f-squared effect size for each path
 * f² = (R²_included - R²_excluded) / (1 - R²_included)
 */
export function calculateFSquared(
  latentScores: { [construct: string]: number[] },
  model: PLSSEMModel
): { [pathKey: string]: number } {
  const fSquared: { [pathKey: string]: number } = {};

  model.constructs.forEach(endogenous => {
    const predecessors = model.paths
      .filter(p => p.to === endogenous.id)
      .map(p => p.from);

    if (predecessors.length === 0) return;

    const rSquaredFull = calculateRSquared(latentScores, endogenous.id, predecessors);

    predecessors.forEach(predId => {
      const reducedPredictors = predecessors.filter(p => p !== predId);

      let rSquaredReduced = 0;
      if (reducedPredictors.length > 0) {
        rSquaredReduced = calculateRSquared(latentScores, endogenous.id, reducedPredictors);
      }

      const fSq = (rSquaredFull - rSquaredReduced) / Math.max(1 - rSquaredFull, 0.001);
      const pathKey = `${predId}->${endogenous.id}`;
      fSquared[pathKey] = Math.max(0, fSq);
    });
  });

  return fSquared;
}

// ---- cross-loadings (discriminant validity) --------------------------------
/**
 * Cross-loadings: the correlation of every indicator with every construct's
 * latent score. For discriminant validity (Chin 1998) each indicator should
 * load highest (in absolute value) on the construct it belongs to.
 */
export interface CrossLoadingRow {
  indicator: string;
  ownConstruct: string;
  loadings: number[];   // one per construct, aligned with constructNames
  satisfied: boolean;   // |loading| on own construct is the largest
}
export function calculateCrossLoadings(
  data: number[][],
  model: PLSSEMModel,
  latentScores: { [id: string]: number[] },
  columns: string[]
): { constructNames: string[]; rows: CrossLoadingRow[] } {
  const std = standardize(data);
  const constructIds = model.constructs.map(c => c.id);
  const constructNames = model.constructs.map(c => c.name);
  const rows: CrossLoadingRow[] = [];

  model.constructs.forEach(c => {
    const ownIndex = constructIds.indexOf(c.id);
    c.indicators.forEach(ind => {
      const colIdx = columns.indexOf(ind);
      if (colIdx === -1) return;
      const col = std.map(r => r[colIdx]);
      const loadings = constructIds.map(cid => {
        const ls = latentScores[cid];
        return ls ? pearsonCorrelation(col, ls) : 0;
      });
      // Highest absolute loading should be on the indicator's own construct.
      let maxIdx = 0, maxAbs = -1;
      loadings.forEach((v, i) => { if (Math.abs(v) > maxAbs) { maxAbs = Math.abs(v); maxIdx = i; } });
      rows.push({ indicator: ind, ownConstruct: c.name, loadings, satisfied: maxIdx === ownIndex });
    });
  });

  return { constructNames, rows };
}

// ---- IPMA: importance-performance map analysis -----------------------------
/** Invert a small square matrix via Gauss-Jordan elimination. */
function invertMatrix(A: number[][]): number[][] {
  const n = A.length;
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-12) continue; // singular/near-singular column
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const d = M[col][col];
    for (let j = 0; j < 2 * n; j++) M[col][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map(row => row.slice(n));
}

export interface IPMAItem { construct: string; importance: number; performance: number; }
/**
 * Importance-Performance Map Analysis (Ringle & Sarstedt, 2016). For a chosen
 * target construct, importance = the TOTAL effect of each other construct on it
 * (direct + all indirect, via T = (I−B)^{-1} − I over the direct-effects matrix
 * B[from][to]); performance = the mean of each construct's latent score rescaled
 * to 0–100 using observed indicator ranges and outer weights normalised to sum 1.
 */
export function calculateIPMA(
  data: number[][],
  model: PLSSEMModel,
  paths: PLSSEMPath[],
  outerWeights: { [id: string]: number[] },
  columns: string[],
  targetId: string,
): { target: string; items: IPMAItem[]; targetPerformance: number } {
  const ids = model.constructs.map(c => c.id);
  const pos: { [id: string]: number } = {};
  ids.forEach((id, i) => { pos[id] = i; });
  const k = ids.length;

  // Direct-effects matrix B[from][to].
  const B = Array.from({ length: k }, () => new Array(k).fill(0));
  paths.forEach(p => {
    if (pos[p.from] != null && pos[p.to] != null) B[pos[p.from]][pos[p.to]] = p.coefficient ?? 0;
  });
  // Total effects T = (I − B)^{-1} − I.
  const IminusB = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0) - B[i][j]));
  const inv = invertMatrix(IminusB);
  const T = inv.map((row, i) => row.map((v, j) => v - (i === j ? 1 : 0)));

  // Performance (0–100) per construct.
  const perf: { [id: string]: number } = {};
  model.constructs.forEach(c => {
    const w = outerWeights[c.id] || [];
    const wsum = w.reduce((a, b) => a + b, 0);
    const wn = w.map(x => (wsum !== 0 ? x / wsum : 0));
    let p = 0;
    c.indicators.forEach((ind, j) => {
      const col = columns.indexOf(ind);
      if (col === -1) return;
      const vals = data.map(r => r[col]).filter(v => isFinite(v));
      if (!vals.length) return;
      const min = Math.min(...vals), max = Math.max(...vals);
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const rescaledMean = max > min ? ((mean - min) / (max - min)) * 100 : 0;
      p += (wn[j] ?? 0) * rescaledMean;
    });
    perf[c.id] = p;
  });

  const items = model.constructs
    .filter(c => c.id !== targetId)
    .map(c => ({ construct: c.name, importance: T[pos[c.id]][pos[targetId]], performance: perf[c.id] }))
    .filter(it => Math.abs(it.importance) > 1e-9);

  return {
    target: model.constructs.find(c => c.id === targetId)?.name || targetId,
    items,
    targetPerformance: perf[targetId],
  };
}

// ---- Multi-Group Analysis (MGA) + MICOM ------------------------------------
export interface MGAPathResult {
  path: string; from: string; to: string;
  coefGroup1: number; coefGroup2: number; diff: number; pValue: number;
}
export interface MICOMResult {
  construct: string;
  c: number; cQuantile5: number; compositionalInvariance: boolean;
  meanDiff: number; meanCI: [number, number]; meanEqual: boolean;
  logVarRatio: number; varCI: [number, number]; varEqual: boolean;
}
export interface MGAResult {
  group1: string; group2: string; n1: number; n2: number;
  nPermutations: number; mga: MGAPathResult[]; micom: MICOMResult[]; note?: string;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length; if (n === 0) return 0;
  let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
  const den = Math.sqrt(da * db);
  return den > 1e-12 ? num / den : 0;
}

/**
 * Permutation-based Multi-Group Analysis (Chin & Dibbern 2010) + MICOM
 * (Henseler, Ringle & Sarstedt 2016). One permutation loop yields: (MGA) a
 * two-sided p-value for each structural path's group difference, and (MICOM)
 * compositional invariance c with its 5% quantile, plus equality of composite
 * means and variances. The two most frequent group values are compared.
 */
export function runMultiGroupAnalysis(
  data: number[][],
  model: PLSSEMModel,
  settings: { weightingScheme: 'centroid' | 'factorial' | 'path'; maxIterations: number; convergenceCriterion: number },
  groupLabels: (string | number)[],
  columns: string[],
  nPermutations = 1000,
  onProgress?: (done: number, total: number) => void,
): MGAResult {
  // Pick the two most frequent groups.
  const counts: { [k: string]: number } = {};
  groupLabels.forEach(g => { const k = String(g); counts[k] = (counts[k] || 0) + 1; });
  const ordered = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (ordered.length < 2) throw new Error('Grouping variable needs at least two distinct values.');
  const g1 = ordered[0][0], g2 = ordered[1][0];
  const note = ordered.length > 2
    ? `Grouping variable has ${ordered.length} levels; comparing the two largest ("${g1}" vs "${g2}").`
    : undefined;

  // Rows belonging to the two groups, plus a 0/1 label per retained row.
  const rows: number[][] = [], labels: number[] = [];
  for (let i = 0; i < data.length; i++) {
    const k = String(groupLabels[i]);
    if (k === g1) { rows.push(data[i]); labels.push(0); }
    else if (k === g2) { rows.push(data[i]); labels.push(1); }
  }
  const n1 = labels.filter(l => l === 0).length;
  const n2 = labels.length - n1;
  if (n1 < 10 || n2 < 10) throw new Error(`Each group needs >=10 cases (got ${n1} and ${n2}).`);

  const algoSettings = { weightingScheme: settings.weightingScheme, maxIterations: settings.maxIterations, convergenceCriterion: settings.convergenceCriterion };

  // Helper: run PLS on a subset of rows and return path coeffs + outer weights.
  const fit = (subset: number[][]) => {
    const r = runPLSAlgorithm(subset, model, algoSettings, columns);
    const pc = calculatePathCoefficients(r.latentScores, model.paths);
    const map: { [key: string]: number } = {};
    pc.forEach(p => { map[`${p.from}->${p.to}`] = p.coefficient ?? 0; });
    return { paths: map, weights: r.outerWeights };
  };

  const splitRows = (lab: number[]) => {
    const a: number[][] = [], b: number[][] = [];
    for (let i = 0; i < rows.length; i++) (lab[i] === 0 ? a : b).push(rows[i]);
    return [a, b] as [number[][], number[][]];
  };

  // Standardised pooled indicator matrix (for composite scores in MICOM).
  const pooledStd = standardize(rows);
  const indIdx: { [cid: string]: number[] } = {};
  model.constructs.forEach(c => { indIdx[c.id] = c.indicators.map(ind => columns.indexOf(ind)).filter(x => x >= 0); });
  const composite = (weights: { [cid: string]: number[] }, cid: string, rowSel: number[][] | null) => {
    const idxs = indIdx[cid]; const w = weights[cid] || [];
    const src = rowSel || pooledStd;
    return src.map(row => idxs.reduce((s, col, k) => s + (w[k] ?? 0) * row[col], 0));
  };

  // Observed estimates.
  const [obsA, obsB] = splitRows(labels);
  const fitA = fit(obsA), fitB = fit(obsB);
  const pathKeys = model.paths.map(p => `${p.from}->${p.to}`);
  const obsDiff: { [k: string]: number } = {};
  pathKeys.forEach(k => { obsDiff[k] = (fitA.paths[k] ?? 0) - (fitB.paths[k] ?? 0); });

  // MICOM observed: compositional c (pooled data, each group's weights),
  // and composite mean/variance differences using pooled weights.
  const pooled = fit(rows); // pooled-sample weights
  const obsC: { [cid: string]: number } = {};
  const obsMeanDiff: { [cid: string]: number } = {};
  const obsLogVar: { [cid: string]: number } = {};
  const groupMask0: number[][] = [], groupMask1: number[][] = [];
  for (let i = 0; i < rows.length; i++) (labels[i] === 0 ? groupMask0 : groupMask1).push(pooledStd[i]);
  model.constructs.forEach(c => {
    // c = cor over pooled data of the composite formed with group-A weights vs group-B weights
    const compA = composite(fitA.weights, c.id, null);
    const compB = composite(fitB.weights, c.id, null);
    obsC[c.id] = Math.abs(pearson(compA, compB));
    // mean/variance equality: pooled-weight composite, standardised over pooled
    const comp = composite(pooled.weights, c.id, null);
    const m = comp.reduce((s, v) => s + v, 0) / comp.length;
    const sd = Math.sqrt(comp.reduce((s, v) => s + (v - m) * (v - m), 0) / comp.length) || 1;
    const z = comp.map(v => (v - m) / sd);
    const z0 = z.filter((_, i) => labels[i] === 0), z1 = z.filter((_, i) => labels[i] === 1);
    const mean = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const vr = (arr: number[]) => { const mm = mean(arr); return arr.reduce((s, v) => s + (v - mm) * (v - mm), 0) / arr.length; };
    obsMeanDiff[c.id] = mean(z0) - mean(z1);
    obsLogVar[c.id] = Math.log((vr(z0) || 1e-9) / (vr(z1) || 1e-9));
  });

  // Permutation distributions.
  const permDiffAbs: { [k: string]: number[] } = {}; pathKeys.forEach(k => { permDiffAbs[k] = []; });
  const permC: { [cid: string]: number[] } = {};
  const permMean: { [cid: string]: number[] } = {};
  const permLogVar: { [cid: string]: number[] } = {};
  model.constructs.forEach(c => { permC[c.id] = []; permMean[c.id] = []; permLogVar[c.id] = []; });

  const shuffled = labels.slice();
  for (let p = 0; p < nPermutations; p++) {
    // Fisher-Yates shuffle of the labels.
    for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    const [pa, pb] = splitRows(shuffled);
    if (pa.length < 5 || pb.length < 5) { p--; continue; }
    const fa = fit(pa), fb = fit(pb);
    pathKeys.forEach(k => permDiffAbs[k].push(Math.abs((fa.paths[k] ?? 0) - (fb.paths[k] ?? 0))));
    model.constructs.forEach(c => {
      const cA = composite(fa.weights, c.id, null), cB = composite(fb.weights, c.id, null);
      permC[c.id].push(Math.abs(pearson(cA, cB)));
      const comp = composite(pooled.weights, c.id, null);
      const m = comp.reduce((s, v) => s + v, 0) / comp.length;
      const sd = Math.sqrt(comp.reduce((s, v) => s + (v - m) * (v - m), 0) / comp.length) || 1;
      const z = comp.map(v => (v - m) / sd);
      const z0 = z.filter((_, i) => shuffled[i] === 0), z1 = z.filter((_, i) => shuffled[i] === 1);
      const mean = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
      const vr = (arr: number[]) => { const mm = mean(arr); return arr.reduce((s, v) => s + (v - mm) * (v - mm), 0) / arr.length; };
      permMean[c.id].push(mean(z0) - mean(z1));
      permLogVar[c.id].push(Math.log((vr(z0) || 1e-9) / (vr(z1) || 1e-9)));
    });
    if (onProgress && p % 25 === 0) onProgress(p, nPermutations);
  }
  if (onProgress) onProgress(nPermutations, nPermutations);

  const quantile = (arr: number[], q: number) => {
    const s = arr.slice().sort((a, b) => a - b);
    const pos = q * (s.length - 1);
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  };

  const mga: MGAPathResult[] = model.paths.map(path => {
    const k = `${path.from}->${path.to}`;
    const abs = Math.abs(obsDiff[k]);
    const ge = permDiffAbs[k].filter(d => d >= abs).length;
    return {
      path: k, from: path.from, to: path.to,
      coefGroup1: fitA.paths[k] ?? 0, coefGroup2: fitB.paths[k] ?? 0,
      diff: obsDiff[k], pValue: (ge + 1) / (permDiffAbs[k].length + 1),
    };
  });

  const micom: MICOMResult[] = model.constructs.map(c => {
    const cQ5 = quantile(permC[c.id], 0.05);
    const meanLo = quantile(permMean[c.id], 0.025), meanHi = quantile(permMean[c.id], 0.975);
    const varLo = quantile(permLogVar[c.id], 0.025), varHi = quantile(permLogVar[c.id], 0.975);
    return {
      construct: c.name,
      c: obsC[c.id], cQuantile5: cQ5, compositionalInvariance: obsC[c.id] >= cQ5,
      meanDiff: obsMeanDiff[c.id], meanCI: [meanLo, meanHi], meanEqual: obsMeanDiff[c.id] >= meanLo && obsMeanDiff[c.id] <= meanHi,
      logVarRatio: obsLogVar[c.id], varCI: [varLo, varHi], varEqual: obsLogVar[c.id] >= varLo && obsLogVar[c.id] <= varHi,
    };
  });

  return { group1: g1, group2: g2, n1, n2, nPermutations, mga, micom, note };
}

// ---- mediation / indirect effects ------------------------------------------

export interface SpecificIndirect {
  from: string;
  to: string;
  via: string;           // "X → M → Y" (names)
  estimate: number;
  se: number;
  tValue: number;
  pValue: number;
  ci: [number, number];
}
export interface TotalEffectRow {
  from: string;
  to: string;
  direct: number;
  indirect: number;
  total: number;
}
export interface MediationResults {
  specific: SpecificIndirect[];
  totalIndirect: SpecificIndirect[];   // one per (from,to) with ≥1 indirect route
  totalEffects: TotalEffectRow[];
}

/** All simple directed paths with ≥ 2 edges (indirect routes) as id sequences. */
export function enumerateIndirectPaths(model: PLSSEMModel): string[][] {
  const adj: { [id: string]: string[] } = {};
  model.constructs.forEach(c => { adj[c.id] = []; });
  model.paths.forEach(p => { (adj[p.from] ||= []).push(p.to); });

  const routes: string[][] = [];
  const dfs = (path: string[], visited: Set<string>) => {
    const last = path[path.length - 1];
    for (const nxt of adj[last] || []) {
      if (visited.has(nxt)) continue;                 // no cycles
      const ext = [...path, nxt];
      if (ext.length >= 3) routes.push(ext);           // ≥2 edges = indirect
      if (ext.length < 8) {                            // sane depth cap
        visited.add(nxt); dfs(ext, visited); visited.delete(nxt);
      }
    }
  };
  model.constructs.forEach(c => dfs([c.id], new Set([c.id])));
  return routes;
}

/**
 * Mediation analysis. Point estimates are products of the original path
 * coefficients along each route; inference uses the bootstrap distribution of
 * those products (percentile CI + SE-based t/p), the standard PLS-SEM approach.
 * `bootDist[key]` are per-resample coefficients, aligned by index across keys.
 */
export function computeMediation(
  model: PLSSEMModel,
  originalPaths: { [key: string]: number },
  bootDist: { [key: string]: number[] },
  confidenceLevel: number,
): MediationResults {
  const nameOf = (id: string) => model.constructs.find(c => c.id === id)?.name ?? id;
  const routes = enumerateIndirectPaths(model);

  const edgesOf = (seq: string[]) => seq.slice(0, -1).map((_, i) => `${seq[i]}->${seq[i + 1]}`);
  const bootLen = Math.min(...Object.values(bootDist).map(a => a.length), Infinity);
  const nBoot = Number.isFinite(bootLen) ? bootLen : 0;

  const inference = (point: number, samples: number[]): Omit<SpecificIndirect, 'from' | 'to' | 'via'> => {
    if (samples.length < 10) return { estimate: point, se: 0, tValue: 0, pValue: 1, ci: [point, point] };
    const se = calculateStandardError(samples);
    const t = se > 0 ? Math.abs(point / se) : 0;
    const p = Math.max(0.0001, Math.min(1, tTestPValue(t, samples.length - 1)));
    return { estimate: point, se, tValue: t, pValue: p, ci: calculateConfidenceInterval(samples, confidenceLevel) };
  };

  // Specific indirect effects (one per route)
  const specific: SpecificIndirect[] = routes.map(seq => {
    const edges = edgesOf(seq);
    const point = edges.reduce((prod, e) => prod * (originalPaths[e] ?? 0), 1);
    const samples: number[] = [];
    for (let i = 0; i < nBoot; i++) {
      let prod = 1; let ok = true;
      for (const e of edges) { const v = bootDist[e]?.[i]; if (v === undefined) { ok = false; break; } prod *= v; }
      if (ok) samples.push(prod);
    }
    return { from: seq[0], to: seq[seq.length - 1], via: seq.map(nameOf).join(' → '), ...inference(point, samples) };
  });

  // Total indirect effect per (from,to): sum of that pair's specific routes
  const byPair = new Map<string, string[][]>();
  routes.forEach(seq => {
    const key = `${seq[0]}->${seq[seq.length - 1]}`;
    (byPair.get(key) ?? byPair.set(key, []).get(key)!).push(seq);
  });

  const totalIndirect: SpecificIndirect[] = [];
  byPair.forEach((seqs, key) => {
    const [from, to] = key.split('->');
    const point = seqs.reduce((sum, seq) => sum + edgesOf(seq).reduce((pr, e) => pr * (originalPaths[e] ?? 0), 1), 0);
    const samples: number[] = [];
    for (let i = 0; i < nBoot; i++) {
      let total = 0; let ok = true;
      for (const seq of seqs) {
        let prod = 1;
        for (const e of edgesOf(seq)) { const v = bootDist[e]?.[i]; if (v === undefined) { ok = false; break; } prod *= v; }
        if (!ok) break;
        total += prod;
      }
      if (ok) samples.push(total);
    }
    totalIndirect.push({ from, to, via: `${nameOf(from)} ⇒ ${nameOf(to)} (all routes)`, ...inference(point, samples) });
  });

  // Total effect = direct + total indirect (for every pair that has either)
  const pairs = new Set<string>([...byPair.keys(), ...model.paths.map(p => `${p.from}->${p.to}`)]);
  const totalEffects: TotalEffectRow[] = [...pairs].map(key => {
    const [from, to] = key.split('->');
    const direct = originalPaths[key] ?? 0;
    const indirect = totalIndirect.find(t => t.from === from && t.to === to)?.estimate ?? 0;
    return { from, to, direct, indirect, total: direct + indirect };
  }).filter(r => Math.abs(r.indirect) > 1e-9); // only pairs that actually have mediation

  return { specific, totalIndirect, totalEffects };
}

// ---- predictive assessment (indicator-level) --------------------------------

// Deterministic shuffle so k-fold assignment is reproducible across runs.
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = arr.slice();
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function columnStats(data: number[][]): { mean: number[]; sd: number[] } {
  const m = data[0]?.length || 0;
  const mean: number[] = new Array(m).fill(0), sd: number[] = new Array(m).fill(1);
  for (let j = 0; j < m; j++) {
    let s = 0, c = 0;
    for (let i = 0; i < data.length; i++) { const v = data[i][j]; if (isFinite(v)) { s += v; c++; } }
    const mu = c ? s / c : 0; mean[j] = mu;
    let ss = 0; for (let i = 0; i < data.length; i++) { const v = data[i][j]; if (isFinite(v)) ss += (v - mu) ** 2; }
    sd[j] = Math.sqrt(ss / Math.max(1, c - 1)) || 1;
  }
  return { mean, sd };
}

const blockIndices = (c: PLSSEMConstruct, columns?: string[]): number[] =>
  c.indicators.map(ind => (columns ? columns.indexOf(ind) : -1)).filter(i => i >= 0);

/**
 * Blindfolding Q² — cross-validated redundancy at the INDICATOR level
 * (Stone–Geisser / SmartPLS). For each endogenous construct we omit every
 * d-th value of its indicator block, re-estimate with the omitted values
 * mean-replaced, predict them via the structural model (loading × predicted
 * LV), and accumulate Q² = 1 − ΣSSE/ΣSSO over all omission groups.
 */
export function blindfolding(
  data: number[][], model: PLSSEMModel, settings: any, omissionDistance: number, columns?: string[],
): { [construct: string]: number } {
  const d = Math.max(2, Math.floor(omissionDistance) || 7);
  const std = standardize(data);
  const n = std.length;
  const endo = model.constructs.filter(c => model.paths.some(p => p.to === c.id));
  const q: { [id: string]: number } = {};

  endo.forEach(c => {
    const block = blockIndices(c, columns);
    const preds = model.paths.filter(p => p.to === c.id).map(p => p.from);
    if (!block.length || !preds.length) { q[c.id] = 0; return; }
    let SSE = 0, SSO = 0;

    for (let g = 0; g < d; g++) {
      const work = std.map(r => r.slice());
      const omitted: Array<[number, number]> = []; // [caseIndex, localIndicator]
      let t = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < block.length; j++) { if (t % d === g) { omitted.push([i, j]); work[i][block[j]] = 0; } t++; }
      if (!omitted.length) continue;

      let res: ReturnType<typeof runPLSAlgorithm> | null = null;
      try { res = runPLSAlgorithm(work, model, settings, columns); } catch { continue; }
      if (!res || !res.converged) continue;
      const rr = res;
      const y = rr.latentScores[c.id]; if (!y) continue;

      const X = y.map((_, i) => preds.map(p => rr.latentScores[p]?.[i] ?? 0));
      let beta: number[]; try { beta = multipleRegression(y, X); } catch { beta = preds.map(p => pearsonCorrelation(rr.latentScores[p] || [], y)); }
      const load = block.map(col => pearsonCorrelation(std.map(r => r[col]), y));
      const lvPred = y.map((_, i) => preds.reduce((s, p, k) => s + beta[k] * (rr.latentScores[p]?.[i] ?? 0), 0));

      omitted.forEach(([i, j]) => {
        const actual = std[i][block[j]];        // true standardized value (mean 0)
        const predicted = load[j] * lvPred[i];
        SSE += (actual - predicted) ** 2;
        SSO += actual * actual;
      });
    }
    q[c.id] = SSO > 0 ? Math.min(1, 1 - SSE / SSO) : 0;
  });
  return q;
}

/**
 * PLSpredict — out-of-sample prediction of the endogenous MANIFEST indicators
 * via random k-fold cross-validation (Shmueli et al. 2016). For each holdout
 * case we build predictor LV scores from the training weights, predict the
 * endogenous LV (structural β), map to each indicator (loading), de-standardize
 * to the manifest scale, and score RMSE/MAE plus Q²_predict against the
 * training-mean benchmark.
 */
export function plsPredict(
  data: number[][], model: PLSSEMModel, settings: any, _trainRatio: number = 0.8, columns?: string[],
): { rmse: { [c: string]: number }; mae: { [c: string]: number }; qSquaredPredict: { [c: string]: number } } {
  const K = 10;
  const n = data.length;
  const endo = model.constructs.filter(c => model.paths.some(p => p.to === c.id));
  const out = { rmse: {} as { [c: string]: number }, mae: {} as { [c: string]: number }, qSquaredPredict: {} as { [c: string]: number } };
  if (n < 2 * K) { endo.forEach(c => { out.rmse[c.id] = 0; out.mae[c.id] = 0; out.qSquaredPredict[c.id] = 0; }); return out; }

  const order = seededShuffle([...Array(n).keys()], 20260808);
  const acc: { [id: string]: { se: number; ae: number; sse: number; sso: number; nn: number } } = {};
  endo.forEach(c => { acc[c.id] = { se: 0, ae: 0, sse: 0, sso: 0, nn: 0 }; });

  for (let f = 0; f < K; f++) {
    const testSet = new Set(order.filter((_, i) => i % K === f));
    const trainData = data.filter((_, i) => !testSet.has(i));
    const testRows = [...testSet].map(i => data[i]);
    if (trainData.length < 10 || !testRows.length) continue;

    let res: ReturnType<typeof runPLSAlgorithm> | null = null;
    try { res = runPLSAlgorithm(trainData, model, settings, columns); } catch { continue; }
    if (!res || !res.converged) continue;
    const rr = res;
    const stats = columnStats(trainData);
    const sv = (row: number[], col: number) => (stats.sd[col] > 0 ? (row[col] - stats.mean[col]) / stats.sd[col] : 0);

    endo.forEach(c => {
      const block = blockIndices(c, columns);
      const preds = model.paths.filter(p => p.to === c.id).map(p => p.from);
      if (!block.length || !preds.length) return;
      const y = rr.latentScores[c.id]; if (!y) return;
      const X = y.map((_, i) => preds.map(p => rr.latentScores[p]?.[i] ?? 0));
      let beta: number[]; try { beta = multipleRegression(y, X); } catch { beta = preds.map(p => pearsonCorrelation(rr.latentScores[p] || [], y)); }
      const load = block.map(col => pearsonCorrelation(trainData.map(r => sv(r, col)), y));

      testRows.forEach(row => {
        let endoLV = 0;
        preds.forEach((p, k) => {
          const pc = model.constructs.find(x => x.id === p); if (!pc) return;
          const pb = blockIndices(pc, columns); const w = rr.outerWeights[p] || [];
          let s = 0; pb.forEach((col, kk) => { s += (w[kk] ?? 1 / pb.length) * sv(row, col); });
          endoLV += beta[k] * s;
        });
        block.forEach((col, j) => {
          const predManifest = (load[j] * endoLV) * stats.sd[col] + stats.mean[col];
          const err = row[col] - predManifest;
          const naive = row[col] - stats.mean[col];
          const a = acc[c.id];
          a.se += err * err; a.ae += Math.abs(err); a.sse += err * err; a.sso += naive * naive; a.nn++;
        });
      });
    });
  }

  endo.forEach(c => {
    const a = acc[c.id];
    out.rmse[c.id] = a.nn ? Math.sqrt(a.se / a.nn) : 0;
    out.mae[c.id] = a.nn ? a.ae / a.nn : 0;
    out.qSquaredPredict[c.id] = a.sso > 0 ? 1 - a.sse / a.sso : 0;
  });
  return out;
}
export function calculateSRMR(
  observedCorr: number[][],
  impliedCorr: number[][]
): number {
  let sumSquaredResiduals = 0;
  let count = 0;

  for (let i = 0; i < observedCorr.length; i++) {
    for (let j = i + 1; j < observedCorr[i].length; j++) {
      const residual = observedCorr[i][j] - impliedCorr[i][j];
      sumSquaredResiduals += residual * residual;
      count++;
    }
  }

  return count > 0 ? Math.sqrt(sumSquaredResiduals / count) : 0;
}

/**
 * Calculate global fit indices for PLS-SEM
 * @param data - Numeric data matrix
 * @param model - PLS-SEM model
 * @param latentScores - Latent variable scores
 * @param columns - Column names
 * @returns Global fit indices (SRMR, NFI, dULS, dG)
 */
/**
 * Calculate implied correlation matrix from PLS-SEM model
 * Uses path tracing rules to compute expected correlations
 */
function calculateImpliedCorrelationMatrix(
  data: number[][],
  model: PLSSEMModel,
  latentScores: { [construct: string]: number[] },
  outerLoadings: { [construct: string]: number[] },
  pathCoefficients: { [pathKey: string]: number },
  columns?: string[],
  observedCorrForImplied?: number[][]
): number[][] {
  const impliedPhi = buildImpliedPhi(model, latentScores, pathCoefficients);
  const nVars = data[0].length;
  const impliedCorr: number[][] = Array(nVars).fill(0).map(() => Array(nVars).fill(0));

  for (let i = 0; i < nVars; i++) {
    impliedCorr[i][i] = 1;
  }

  const varToConstruct: { [varIdx: number]: { constructId: string; indIdx: number } } = {};

  if (columns && columns.length > 0) {
    model.constructs.forEach(construct => {
      construct.indicators.forEach((indName, indIdx) => {
        const varIdx = columns.indexOf(indName);
        if (varIdx !== -1) {
          varToConstruct[varIdx] = { constructId: construct.id, indIdx };
        }
      });
    });
  } else {
    let currentIdx = 0;
    model.constructs.forEach(construct => {
      construct.indicators.forEach((_, indIdx) => {
        varToConstruct[currentIdx] = { constructId: construct.id, indIdx };
        currentIdx++;
      });
    });
  }

  for (let i = 0; i < nVars; i++) {
    for (let j = i + 1; j < nVars; j++) {
      const varI = varToConstruct[i];
      const varJ = varToConstruct[j];

      if (!varI || !varJ) continue;

      // Composite-model convention (Henseler et al. 2014, SmartPLS): within-
      // block correlations are UNCONSTRAINED by the composite model, so the
      // implied value equals the observed one (residual 0). Only cross-block
      // correlations are model-implied: λᵢ · Φ(cᵢ,cⱼ) · λⱼ.
      if (varI.constructId === varJ.constructId) {
        impliedCorr[i][j] = impliedCorr[j][i] = observedCorrForImplied?.[i]?.[j] ?? 0;
        continue;
      }

      const loadingI = outerLoadings[varI.constructId]?.[varI.indIdx] || 0;
      const loadingJ = outerLoadings[varJ.constructId]?.[varJ.indIdx] || 0;
      const constructCorr = impliedPhi[varI.constructId]?.[varJ.constructId] ?? 0;

      impliedCorr[i][j] = impliedCorr[j][i] = loadingI * loadingJ * constructCorr;
    }
  }

  return impliedCorr;
}

/**
 * Model-implied construct correlation matrix via path tracing (estimated
 * structural model, not the saturated one): exogenous constructs keep their
 * empirical latent-score correlations; each endogenous construct's correlation
 * with an earlier construct is Σᵢ βᵢ·Φ(predᵢ, g), processed in causal order.
 */
function buildImpliedPhi(
  model: PLSSEMModel,
  latentScores: { [construct: string]: number[] },
  pathCoefficients: { [pathKey: string]: number }
): { [a: string]: { [b: string]: number } } {
  const ids = model.constructs.map(c => c.id);
  const endo = new Set(model.paths.map(p => p.to));
  const Phi: { [a: string]: { [b: string]: number } } = {};
  ids.forEach(a => { Phi[a] = {}; Phi[a][a] = 1; });

  // Exogenous block: empirical latent correlations
  const exo = ids.filter(id => !endo.has(id));
  for (let a = 0; a < exo.length; a++)
    for (let b = a + 1; b < exo.length; b++) {
      const r = (latentScores[exo[a]] && latentScores[exo[b]])
        ? pearsonCorrelation(latentScores[exo[a]], latentScores[exo[b]])
        : 0;
      Phi[exo[a]][exo[b]] = Phi[exo[b]][exo[a]] = r;
    }

  // Topological order over the structural graph (cycles appended at the end)
  const inDeg = new Map<string, number>(ids.map(id => [id, 0]));
  model.paths.forEach(p => inDeg.set(p.to, (inDeg.get(p.to) || 0) + 1));
  const order: string[] = ids.filter(id => (inDeg.get(id) || 0) === 0);
  const placed = new Set(order);
  while (placed.size < ids.length) {
    const next = ids.find(id => !placed.has(id) &&
      model.paths.filter(p => p.to === id).every(p => placed.has(p.from)));
    if (!next) { ids.forEach(id => { if (!placed.has(id)) { order.push(id); placed.add(id); } }); break; }
    order.push(next); placed.add(next);
  }

  const done = new Set<string>();
  order.forEach(id => {
    if (!endo.has(id)) { done.add(id); return; }
    const preds = model.paths.filter(p => p.to === id)
      .map(p => ({ from: p.from, b: pathCoefficients[`${p.from}->${id}`] ?? 0 }));
    done.forEach(g => {
      if (g === id) return;
      let s = 0;
      preds.forEach(({ from, b }) => { s += b * (Phi[from]?.[g] ?? 0); });
      Phi[id][g] = Phi[g][id] = Math.max(-0.995, Math.min(0.995, s));
    });
    done.add(id);
  });

  return Phi;
}

export function calculateGlobalFit(
  data: number[][],
  model: PLSSEMModel,
  latentScores: { [construct: string]: number[] },
  columns?: string[]
): {
  srmr: number;
  nfi: number;
  dULS: number;
  dG: number;
} {
  const observedCorr = calculateCorrelationMatrix(data);

  const outerLoadings: { [construct: string]: number[] } = {};
  model.constructs.forEach(construct => {
    const scores = latentScores[construct.id];
    if (scores) {
      outerLoadings[construct.id] = calculateOuterLoadings(data, construct, scores, columns);
    }
  });

  // Joint-OLS path coefficients (same estimator as the structural model —
  // simple correlations are wrong when an endogenous construct has several
  // predictors)
  const estimated = calculatePathCoefficients(latentScores, model.paths);
  const pathCoefficients: { [pathKey: string]: number } = {};
  estimated.forEach(p => { pathCoefficients[`${p.from}->${p.to}`] = p.coefficient ?? 0; });

  const impliedCorr = calculateImpliedCorrelationMatrix(
    data,
    model,
    latentScores,
    outerLoadings,
    pathCoefficients,
    columns,
    observedCorr
  );

  const srmr = calculateSRMR(observedCorr, impliedCorr);

  const nVars = data[0].length;

  // dULS = sum of squared residuals in lower triangle (unweighted least squares discrepancy)
  let dULS = 0;
  for (let i = 0; i < nVars; i++) {
    for (let j = 0; j < i; j++) {
      const diff = observedCorr[i][j] - impliedCorr[i][j];
      dULS += diff * diff;
    }
  }

  // dG = geodesic discrepancy (Fisher z-transform residuals)
  let dG = 0;
  for (let i = 0; i < nVars; i++) {
    for (let j = 0; j < i; j++) {
      const obs = observedCorr[i][j];
      const imp = impliedCorr[i][j];
      if (Math.abs(obs) < 0.9999 && Math.abs(imp) < 0.9999) {
        const diff = Math.atanh(obs) - Math.atanh(imp);
        dG += diff * diff;
      }
    }
  }

  // NFI (Lohmöller 1989): NFI = 1 - dULS_model / dULS_null
  // Null model: all off-diagonal correlations = 0 (independence model)
  let dULS_null = 0;
  for (let i = 0; i < nVars; i++) {
    for (let j = 0; j < i; j++) {
      // Implied = 0 under null (independence), so residual = observedCorr[i][j]
      dULS_null += observedCorr[i][j] * observedCorr[i][j];
    }
  }
  const nfi = dULS_null > 0 ? Math.max(0, Math.min(1, 1 - dULS / dULS_null)) : 0;

  return {
    srmr: Math.max(0, Math.min(1, srmr)),
    nfi,
    dULS: Math.sqrt(dULS),
    dG: Math.sqrt(dG)
  };
}

/**
 * Calculate p-value from t-statistic using t-distribution
 * @param tValue - t-statistic
 * @param df - degrees of freedom
 * @returns two-tailed p-value
 */
export function tTestPValue(tValue: number, df: number): number {
  if (df <= 0) return 1;

  const absT = Math.abs(tValue);

  // Approximation using normal distribution for large df
  if (df > 100) {
    return 2 * normalCDF(-absT);
  }

  // Use Abramowitz and Stegun approximation for t-distribution
  const x = df / (df + absT * absT);
  const a = 0.5 * df;

  // Two-tailed p-value via regularized incomplete beta function
  const p = incompleteBeta(x, a, 0.5) / 2;

  return 2 * Math.min(p, 1 - p);
}

/**
 * Normal CDF (cumulative distribution function)
 */
function normalCDF(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

/**
 * Incomplete beta function approximation for t-distribution
 */
function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  // Use symmetry relation to ensure convergence: I_x(a,b) = 1 - I_{1-x}(b,a)
  // Continued fraction converges best when x < (a+1)/(a+b+2)
  const symmetry = x > (a + 1) / (a + b + 2);
  if (symmetry) return 1 - incompleteBeta(1 - x, b, a);

  const lnBeta = lgamma(a) + lgamma(b) - lgamma(a + b);
  const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lnBeta) / a;

  // Modified Lentz continued fraction (Numerical Recipes 6.4)
  const tiny = 1e-30;
  let f = tiny;
  let c = tiny;
  let d = 0;

  for (let i = 0; i <= 200; i++) {
    const m = Math.floor(i / 2);
    let num: number;

    if (i === 0) {
      num = 1;
    } else if (i % 2 === 1) {
      // Odd step: d_{2m+1}
      num = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    } else {
      // Even step: d_{2m}
      num = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    }

    d = 1 + num * d;
    if (Math.abs(d) < tiny) d = tiny;
    d = 1 / d;

    c = 1 + num / c;
    if (Math.abs(c) < tiny) c = tiny;

    const cd = c * d;
    f *= cd;

    if (Math.abs(cd - 1) < 1e-10) break;
  }

  return front * f;
}

/**
 * Log gamma function (Lanczos approximation)
 */
function lgamma(z: number): number {
  const g = 7;
  const coef = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7
  ];

  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  }

  z -= 1;
  let x = coef[0];
  for (let i = 1; i < g + 2; i++) {
    x += coef[i] / (z + i);
  }

  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

export function imputeMissingData(
  data: any[][],
  method: 'mean' | 'median' | 'mode' | 'listwise' | 'pairwise'
): number[][] {
  // Safety checks
  if (!data || !Array.isArray(data) || data.length === 0) {
    console.warn('imputeMissingData: Invalid or empty data');
    return [];
  }

  if (!data[0] || !Array.isArray(data[0])) {
    console.warn('imputeMissingData: First row is not an array');
    return [];
  }

  // Identify numeric columns. A purely categorical column (group label, ID,
  // free text) must NOT count as "missing" — otherwise listwise deletion drops
  // every row in any dataset that carries such a column (e.g. the grouping
  // variable required for multi-group analysis). A column counts as numeric
  // only if at least half of its non-empty values parse as finite numbers.
  const colCount = data[0].length;
  const isNumericCol: boolean[] = [];
  for (let j = 0; j < colCount; j++) {
    let numeric = 0, nonEmpty = 0;
    for (const row of data) {
      if (!Array.isArray(row) || row.length <= j) continue;
      const v = row[j];
      if (v === null || v === undefined || v === '') continue;
      nonEmpty++;
      if (isFinite(Number(v))) numeric++;
    }
    isNumericCol[j] = nonEmpty > 0 && numeric >= nonEmpty * 0.5;
  }

  if (method === 'listwise') {
    const isMissingNumeric = (val: any) => val === null || val === undefined || val === '' || !isFinite(Number(val));
    const filtered = data
      // Drop a row only when a NUMERIC cell is missing; categorical columns are ignored.
      .filter(row => Array.isArray(row) && row.every((val, j) => !isNumericCol[j] || !isMissingNumeric(val)))
      // Return a numeric matrix: numeric cells as numbers, categorical cells as a
      // 0 placeholder (analyses read indicator columns by name, never these).
      .map(row => row.map((val, j) => (isNumericCol[j] ? Number(val) : 0)));

    if (filtered.length === 0) {
      console.warn('imputeMissingData: No complete cases found in listwise deletion');
    }

    return filtered;
  }

  const numericData: number[][] = [];
  const cols = data[0].length;

  for (let j = 0; j < cols; j++) {
    const colValues = data
      .filter(row => Array.isArray(row) && row.length > j)
      .map(row => Number(row[j]))
      .filter(val => !isNaN(val) && isFinite(val));

    let fillValue: number;
    if (method === 'mean') {
      fillValue = colValues.length > 0
        ? colValues.reduce((a, b) => a + b, 0) / colValues.length
        : 0;
    } else if (method === 'median') {
      const sorted = [...colValues].sort((a, b) => a - b);
      fillValue = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 0;
    } else {
      fillValue = colValues[0] || 0;
    }

    data.forEach((row, i) => {
      if (!Array.isArray(row) || row.length <= j) return;
      if (!numericData[i]) numericData[i] = [];
      const val = Number(row[j]);
      numericData[i][j] = (isNaN(val) || !isFinite(val)) ? fillValue : val;
    });
  }

  return numericData.filter(row => row && row.length > 0);
}

export function detectVariableTypes(
  data: any[][],
  columns: string[]
): { [column: string]: 'continuous' | 'ordinal' | 'categorical' } {
  const types: { [column: string]: 'continuous' | 'ordinal' | 'categorical' } = {};

  if (!data || !Array.isArray(data) || data.length === 0 || !columns || !Array.isArray(columns)) {
    console.warn('detectVariableTypes: Invalid data or columns');
    return types;
  }

  columns.forEach((col, idx) => {
    const values = data
      .filter(row => Array.isArray(row) && row.length > idx)
      .map(row => row[idx])
      .filter(v => v !== null && v !== undefined);

    if (values.length === 0) {
      types[col] = 'continuous';
      return;
    }

    const uniqueValues = new Set(values);
    const numericValues = values.filter(v => !isNaN(Number(v)));

    if (uniqueValues.size < 10 && numericValues.length < values.length * 0.5) {
      types[col] = 'categorical';
    } else if (uniqueValues.size < 20) {
      types[col] = 'ordinal';
    } else {
      types[col] = 'continuous';
    }
  });

  return types;
}

export function calculateDescriptiveStats(data: number[][]): {
  [index: number]: {
    n: number;
    mean: number;
    sd: number;
    skewness: number;
    kurtosis: number;
  };
} {
  const stats: any = {};
  const cols = data[0]?.length || 0;

  for (let j = 0; j < cols; j++) {
    const values = data.map(row => row[j]).filter(v => isFinite(v));
    const n = values.length;

    if (n === 0) {
      stats[j] = { n: 0, mean: 0, sd: 0, skewness: 0, kurtosis: 0 };
      continue;
    }

    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = n > 1
      ? values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (n - 1)
      : 0;
    const sd = Math.sqrt(variance);

    let skewness = 0;
    let kurtosis = 0;

    if (sd > 0 && n >= 3) {
      const m3 = values.reduce((sum, val) => sum + Math.pow((val - mean) / sd, 3), 0);
      // Fisher-Pearson adjusted skewness (SPSS/R compatible)
      skewness = (n / ((n - 1) * (n - 2))) * m3;
    }

    if (sd > 0 && n >= 4) {
      const m4 = values.reduce((sum, val) => sum + Math.pow((val - mean) / sd, 4), 0);
      // Fisher-Pearson adjusted excess kurtosis
      kurtosis = (n * (n + 1) / ((n - 1) * (n - 2) * (n - 3))) * m4
        - (3 * (n - 1) * (n - 1)) / ((n - 2) * (n - 3));
    }

    stats[j] = {
      n,
      mean,
      sd,
      skewness,
      kurtosis
    };
  }

  return stats;
}
