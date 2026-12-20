/**
 * PLS-SEM bootstrap worker — runs the (default 5000-replication) resampling
 * bootstrap off the main thread so the UI stays fully responsive. The inline
 * version yields every 200 samples but still monopolises the CPU; moving it
 * here keeps the page smooth and lets the browser schedule it on another core.
 */
import { bootstrap, PLSSEMModel } from '../lib/plssemUtils';

export interface PLSSEMWorkerRequest {
  data: number[][];
  model: PLSSEMModel;
  settings: any;
  numSamples: number;
  columns?: string[];
}

self.onmessage = async (e: MessageEvent<PLSSEMWorkerRequest>) => {
  const { data, model, settings, numSamples, columns } = e.data;
  try {
    const result = await bootstrap(
      data, model, settings, numSamples, columns,
      (done, total) => self.postMessage({ type: 'progress', done, total }),
    );
    self.postMessage({ type: 'result', result });
  } catch (err) {
    self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
