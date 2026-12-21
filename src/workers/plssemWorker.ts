/**
 * PLS-SEM heavy-computation worker. Runs off the main thread so the UI stays
 * responsive. Handles two jobs, selected by `kind`:
 *   - 'bootstrap' (default): the (default 5000-replication) resampling bootstrap.
 *   - 'mga': permutation-based Multi-Group Analysis + MICOM.
 */
import { bootstrap, runMultiGroupAnalysis, PLSSEMModel } from '../lib/plssemUtils';

export interface PLSSEMWorkerRequest {
  kind?: 'bootstrap' | 'mga';
  data: number[][];
  model: PLSSEMModel;
  settings: any;
  numSamples?: number;
  columns?: string[];
  groupLabels?: (string | number)[];
  nPermutations?: number;
}

self.onmessage = async (e: MessageEvent<PLSSEMWorkerRequest>) => {
  const { kind, data, model, settings, numSamples, columns, groupLabels, nPermutations } = e.data;
  try {
    if (kind === 'mga') {
      const result = runMultiGroupAnalysis(
        data, model, settings, groupLabels || [], columns || [], nPermutations || 1000,
        (done, total) => self.postMessage({ type: 'progress', done, total }),
      );
      self.postMessage({ type: 'result', result });
      return;
    }
    const result = await bootstrap(
      data, model, settings, numSamples || 5000, columns,
      (done, total) => self.postMessage({ type: 'progress', done, total }),
    );
    self.postMessage({ type: 'result', result });
  } catch (err) {
    self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
