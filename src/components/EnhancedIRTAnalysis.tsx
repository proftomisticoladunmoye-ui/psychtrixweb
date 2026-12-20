import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import {
  LineChart, AlertCircle, TrendingUp, Download, CheckCircle,
  XCircle, Settings, RefreshCw, Link, GitCompare, Users,
  Search, FileDown, Info, FileImage
} from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  IRTEstimator,
  IRTParameters,
  EquatingResults,
  LinkingResults,
  DIFResults
} from '../lib/itemResponseTheory';
import { estimatePolytomousIRT } from '../lib/polytomousIRT';
import { exportToCSV, exportToJSON, exportChartAsImage } from '../lib/exportUtils';
import { saveAnalysisHistory } from '../lib/analysisHistory';
import { rAnalysisClient } from '../lib/rAnalysisClient';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

interface Dataset {
  id: string;
  name: string;
  columns: string[];
  data: any[];
}

type AnalysisTab = 'calibration' | 'equating' | 'linking' | 'dif';

// Parse a response cell: blank / non-numeric → NaN (never silently 0), so
// missing data is handled by listwise deletion rather than scored as "wrong".
const parseCellNum = (v: any): number => {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'string' && v.trim() === '') return NaN;
  const num = Number(v);
  return isFinite(num) ? num : NaN;
};

const downloadText = (text: string, filename: string, mime = 'text/csv;charset=utf-8;') => {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

// Sample CSV showing the exact arrangement IRT expects: rows = respondents,
// columns = items. Dichotomous = 0/1 (1 correct, 0 incorrect); polytomous =
// ordered categories (here 1..5). A 0/1 Group column is included for DIF.
const buildIRTTemplateCSV = (kind: 'dichotomous' | 'polytomous'): string => {
  const items = ['Item_1', 'Item_2', 'Item_3', 'Item_4', 'Item_5'];
  const header = ['Respondent', ...items, 'Group'];
  const pick = (choices: number[], seed: number) => choices[seed % choices.length];
  const rows: (string | number)[][] = [];
  for (let i = 1; i <= 8; i++) {
    const vals = items.map((_, j) =>
      kind === 'dichotomous' ? pick([0, 1], i + j) : pick([1, 2, 3, 4, 5], i + j));
    rows.push([`R${i}`, ...vals, pick([0, 1], i)]);
  }
  return [header.join(','), ...rows.map(r => r.join(','))].join('\n');
};

// Overflow-safe, searchable multi-select for picking items by column name.
// Reused by every IRT tab so item selection is consistent and never overlaps.
function ItemPicker({ label, columns, selected, onChange, exclude = [] }: {
  label: string;
  columns: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  exclude?: string[];
}) {
  const [q, setQ] = useState('');
  const pool = columns.filter(c => !exclude.includes(c));
  const shown = pool.filter(c => c.toLowerCase().includes(q.toLowerCase()));
  const toggle = (c: string) =>
    onChange(selected.includes(c) ? selected.filter(x => x !== c) : [...selected, c]);
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="block text-sm font-medium text-gray-700">{label} ({selected.length} selected)</label>
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => onChange(pool)} className="text-blue-600 hover:underline">Select all</button>
          <button type="button" onClick={() => onChange([])} className="text-gray-500 hover:underline">Clear</button>
        </div>
      </div>
      <div className="relative mb-2">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search items..."
          className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
        />
      </div>
      <div
        className="grid gap-2 max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-3 bg-gray-50"
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}
      >
        {shown.length === 0 ? (
          <p className="text-sm text-gray-500">No items match your search.</p>
        ) : shown.map(c => (
          <label key={c} title={c} className="flex items-start gap-2 min-w-0 cursor-pointer p-1.5 hover:bg-white rounded">
            <input type="checkbox" checked={selected.includes(c)} onChange={() => toggle(c)} className="mt-0.5 flex-shrink-0 rounded" />
            <span className="text-sm text-gray-700 min-w-0 break-words leading-snug">{c}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function EnhancedIRTAnalysis() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [activeTab, setActiveTab] = useState<AnalysisTab>('calibration');
  const [selectedDataset, setSelectedDataset] = useState<string>('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [model, setModel] = useState<'1PL' | '2PL' | '3PL' | '4PL' | 'GRM' | 'GPCM'>('2PL');
  const [crcItem, setCrcItem] = useState(0);
  const [iccItem, setIccItem] = useState(0);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dataNote, setDataNote] = useState('');
  const [useRBackend, setUseRBackend] = useState(false);
  const [rJobId, setRJobId] = useState<string | null>(null);
  const [rImages, setRImages] = useState<string[]>([]);

  const [secondDataset, setSecondDataset] = useState<string>('');
  const [secondItems, setSecondItems] = useState<string[]>([]);
  const [equatingResults, setEquatingResults] = useState<EquatingResults | null>(null);
  const [linkingResults, setLinkingResults] = useState<LinkingResults | null>(null);
  const [difResults, setDIFResults] = useState<DIFResults[]>([]);
  const [groupVariable, setGroupVariable] = useState<string>('');

  const iccChartRef = useRef<ChartJS<'line'>>(null);
  const tifChartRef = useRef<ChartJS<'line'>>(null);
  const combinedIccRef = useRef<ChartJS<'line'>>(null);
  const iifChartRef = useRef<ChartJS<'line'>>(null);
  const tccChartRef = useRef<ChartJS<'line'>>(null);

  const currentDataset = datasets.find(d => d.id === selectedDataset);
  const availableColumns = currentDataset?.columns || [];
  const secondDatasetObj = datasets.find(d => d.id === secondDataset);
  const secondColumns = secondDatasetObj?.columns || [];

  useEffect(() => {
    loadDatasets();
  }, []);

  const loadDatasets = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('datasets')
        .select('id, name, columns, data')
        .eq('user_id', user.id);

      if (error) throw error;
      setDatasets(data || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Build a 0/1 matrix for dichotomous IRT: missing/non-numeric → NaN, then
  // listwise-delete incomplete rows and verify the data really is binary.
  // Never scores a missing response as 0 ("incorrect").
  const prepareDichotomousMatrix = (ds: Dataset, items: string[]): { validData: number[][]; dropped: number } => {
    const raw = ds.data.map((row: any) => items.map((it) => parseCellNum(row[it])));
    const nonNumeric = items.filter((_, j) => raw.every((r: number[]) => isNaN(r[j])));
    if (nonNumeric.length > 0) {
      throw new Error(`These selected items are not numeric and cannot be analysed: ${nonNumeric.join(', ')}. Deselect them or recode their responses as numbers.`);
    }
    const complete = raw.filter((r: number[]) => r.every(v => !isNaN(v) && isFinite(v)));
    const dropped = raw.length - complete.length;
    const nonBinary = complete.some((r: number[]) => r.some(v => v !== 0 && v !== 1));
    if (nonBinary) {
      throw new Error('Dichotomous models (1PL–4PL) require responses scored 0 or 1 (1 = correct, 0 = incorrect). Some selected items contain other values. Score your data to 0/1 first (see "Data format & scoring" on the Calibration tab), or choose GRM/GPCM for ordered-category (Likert) items.');
    }
    return { validData: complete, dropped };
  };

  const runIRTCalibrationWithR = async () => {
    if (!currentDataset || selectedItems.length < 3) {
      setError('Please select at least 3 items for IRT analysis');
      return;
    }

    const { validData, dropped } = prepareDichotomousMatrix(currentDataset, selectedItems);

    if (validData.length < 30) {
      throw new Error(`Need at least 30 complete-case respondents with 0/1 responses (found ${validData.length}).`);
    }
    if (dropped > 0) {
      setDataNote(`${dropped} respondent(s) with missing/non-numeric responses were excluded by listwise deletion. Calibration used ${validData.length} complete cases.`);
    }

    const inputData = {
      data: validData,
      variables: selectedItems
    };

    const jobType = model === '3PL' ? 'irt_3pl_model' : 'irt_2pl_model';

    try {
      const { success, jobId, cached, data: cachedData, images, error: submitError } = await rAnalysisClient.submitJob({
        jobType,
        inputData,
        parameters: {},
        useCache: true
      });

      if (!success || (!jobId && !cached)) {
        throw new Error(submitError || 'Failed to submit R analysis job');
      }

      if (cached && cachedData) {
        setResults(cachedData);
        setRImages(images || []);
        return;
      }

      setRJobId(jobId!);

      const job = await rAnalysisClient.pollJobUntilComplete(jobId!, (job) => {
        console.log('IRT job status:', job.status);
      });

      if (!job || job.status !== 'completed') {
        throw new Error(job?.error_message || 'R analysis failed');
      }

      const rResults = job.output_data;
      setResults(rResults);
      setRImages(job.output_images || []);

      return rResults;
    } catch (error: any) {
      throw new Error(`R backend error: ${error.message}`);
    }
  };

  const runIRTCalibration = async () => {
    if (!currentDataset || selectedItems.length < 3) {
      setError('Please select at least 3 items for IRT analysis');
      return;
    }

    setLoading(true);
    setError('');
    setDataNote('');
    setRImages([]);

    try {
      let irtResults;
      const isPoly = model === 'GRM' || model === 'GPCM';

      if (isPoly) {
        // Polytomous: keep the ordered categories as-is (no binarizing); the
        // estimator applies listwise deletion internally and reports dropped rows.
        const itemData = currentDataset.data.map((row: any) =>
          selectedItems.map((item) => parseCellNum(row[item]))
        );
        irtResults = estimatePolytomousIRT(itemData, selectedItems, model as 'GRM' | 'GPCM', 150, 0.001);
      } else if (useRBackend) {
        irtResults = await runIRTCalibrationWithR();
      } else {
        const { validData, dropped } = prepareDichotomousMatrix(currentDataset, selectedItems);
        if (validData.length < 30) {
          throw new Error(`Need at least 30 complete-case respondents with 0/1 responses (found ${validData.length}). Handle missing data in Data Import, or select items with more complete responses.`);
        }
        if (dropped > 0) {
          setDataNote(`${dropped} respondent(s) with missing/non-numeric responses were excluded by listwise deletion. Calibration used ${validData.length} complete cases.`);
        }
        irtResults = IRTEstimator.estimate(validData, selectedItems, model as '1PL' | '2PL' | '3PL' | '4PL', 100, 0.001);
      }

      setResults(irtResults);
      setCrcItem(0);

      await saveAnalysisHistory({
        analysis_type: 'irt',
        analysis_name: `IRT ${model} Calibration - ${currentDataset.name}`,
        dataset_id: selectedDataset,
        dataset_name: currentDataset.name,
        configuration: { model, selectedItems, numItems: selectedItems.length },
        results: irtResults,
        status: 'completed'
      });
    } catch (err: any) {
      setError(err.message || 'Error during IRT calibration');
    } finally {
      setLoading(false);
    }
  };

  const runTestEquating = async () => {
    if (!currentDataset || !secondDataset || selectedItems.length < 3 || secondItems.length < 3) {
      setError('Please select two datasets with items for equating');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const dataset1 = datasets.find(d => d.id === selectedDataset);
      const dataset2 = datasets.find(d => d.id === secondDataset);

      if (!dataset1 || !dataset2) throw new Error('Datasets not found');

      const scores1 = dataset1.data.map((row: any) =>
        selectedItems.reduce((sum, item) => sum + (parseFloat(row[item]) || 0), 0)
      );

      const scores2 = dataset2.data.map((row: any) =>
        secondItems.reduce((sum, item) => sum + (parseFloat(row[item]) || 0), 0)
      );

      const meanSigmaResults = IRTEstimator.equateMeanSigma(scores1, scores2);
      const linearResults = IRTEstimator.equateLinear(scores1, scores2);
      const equipercentileResults = IRTEstimator.equateEquipercentile(scores1, scores2);

      setEquatingResults({
        meanSigma: meanSigmaResults,
        linear: linearResults,
        equipercentile: equipercentileResults
      } as any);

      await saveAnalysisHistory({
        analysis_type: 'irt_equating',
        analysis_name: `Test Equating - ${dataset1.name} & ${dataset2.name}`,
        dataset_id: selectedDataset,
        dataset_name: dataset1.name,
        configuration: { dataset1: selectedDataset, dataset2: secondDataset, selectedItems, secondItems },
        results: { meanSigmaResults, linearResults, equipercentileResults },
        status: 'completed'
      });
    } catch (err: any) {
      setError(err.message || 'Error during test equating');
    } finally {
      setLoading(false);
    }
  };

  const runTestLinking = async () => {
    if (!currentDataset || !secondDataset || selectedItems.length < 5 || secondItems.length < 5) {
      setError('Please select two datasets with at least 5 common items for linking');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const dataset1 = datasets.find(d => d.id === selectedDataset);
      const dataset2 = datasets.find(d => d.id === secondDataset);

      if (!dataset1 || !dataset2) throw new Error('Datasets not found');
      if (model === 'GRM' || model === 'GPCM') {
        throw new Error('Test linking currently supports dichotomous (1PL–4PL) forms. Select a dichotomous model on the Calibration tab, then run linking.');
      }
      const dmodel = model as '1PL' | '2PL' | '3PL' | '4PL';

      // Listwise-complete 0/1 matrices for each form (missing never scored as 0).
      const prep1 = prepareDichotomousMatrix(dataset1, selectedItems);
      const prep2 = prepareDichotomousMatrix(dataset2, secondItems);

      const params1 = IRTEstimator.estimate(prep1.validData, selectedItems, dmodel, 100, 0.001).itemParameters;
      const params2 = IRTEstimator.estimate(prep2.validData, secondItems, dmodel, 100, 0.001).itemParameters;

      const irtParams1: IRTParameters[] = params1.map(p => ({
        discrimination: p.discrimination,
        difficulty: p.difficulty,
        guessing: p.guessing,
        slipping: p.slipping
      }));

      const irtParams2: IRTParameters[] = params2.map(p => ({
        discrimination: p.discrimination,
        difficulty: p.difficulty,
        guessing: p.guessing,
        slipping: p.slipping
      }));

      const meanSigmaLink = IRTEstimator.linkMeanSigma(irtParams1, irtParams2);
      const stockingLordLink = IRTEstimator.linkStockingLord(irtParams1, irtParams2, model as '1PL' | '2PL' | '3PL' | '4PL');

      setLinkingResults({
        meanSigma: meanSigmaLink,
        stockingLord: stockingLordLink
      } as any);

      await saveAnalysisHistory({
        analysis_type: 'irt_linking',
        analysis_name: `Test Linking - ${dataset1.name} & ${dataset2.name}`,
        dataset_id: selectedDataset,
        dataset_name: dataset1.name,
        configuration: { dataset1: selectedDataset, dataset2: secondDataset, model },
        results: { meanSigmaLink, stockingLordLink },
        status: 'completed'
      });
    } catch (err: any) {
      setError(err.message || 'Error during test linking');
    } finally {
      setLoading(false);
    }
  };

  const runDIFAnalysis = async () => {
    if (!currentDataset || selectedItems.length < 3 || !groupVariable) {
      setError('Please select at least 3 items and a group variable for DIF analysis');
      return;
    }

    setLoading(true);
    setError('');
    setDataNote('');

    try {
      // Joint listwise deletion across items + group; missing is never scored as 0.
      const rawItems = currentDataset.data.map((row: any) => selectedItems.map((it) => parseCellNum(row[it])));
      const rawGroup = currentDataset.data.map((row: any) => parseCellNum(row[groupVariable]));
      const keep = rawItems.map((r: number[], i: number) => r.every(v => !isNaN(v)) && !isNaN(rawGroup[i]));
      const itemData = rawItems.filter((_: number[], i: number) => keep[i]);
      const groupIndicator = rawGroup.filter((_: number, i: number) => keep[i]);
      const dropped = rawItems.length - itemData.length;

      if (itemData.length < 2) {
        throw new Error('Not enough complete cases for DIF after removing rows with missing item or group values.');
      }
      if (itemData.some((r: number[]) => r.some(v => v !== 0 && v !== 1))) {
        throw new Error('DIF (Mantel–Haenszel) requires items scored 0/1 (1 = correct, 0 = incorrect). Some selected items contain other values. Score them to 0/1 first, or use the DIF tab under Validity Analysis for ordinal/Likert items.');
      }
      const groupValues = Array.from(new Set(groupIndicator)) as number[];
      if (!groupValues.every(v => v === 0 || v === 1) || groupValues.length < 2) {
        throw new Error('The group variable must be coded 0 (reference) and 1 (focal), with both groups present. Recode it to 0/1 in Data Import and try again.');
      }

      const difResultsArray: DIFResults[] = [];

      for (let i = 0; i < selectedItems.length; i++) {
        const difResult = IRTEstimator.analyzeDIFMantelHaenszel(itemData, groupIndicator, i);
        difResult.item = selectedItems[i]; // show the real item name, not a generic "Item{n}"
        difResultsArray.push(difResult);
      }

      setDIFResults(difResultsArray);
      if (dropped > 0) {
        setDataNote(`${dropped} respondent(s) excluded (missing item/group values). DIF used ${itemData.length} complete cases.`);
      }

      await saveAnalysisHistory({
        analysis_type: 'irt_dif',
        analysis_name: `DIF Analysis - ${currentDataset.name}`,
        dataset_id: selectedDataset,
        dataset_name: currentDataset.name,
        configuration: { selectedItems, groupVariable },
        results: difResultsArray,
        status: 'completed'
      });
    } catch (err: any) {
      setError(err.message || 'Error during DIF analysis');
    } finally {
      setLoading(false);
    }
  };

  // ── Exports ────────────────────────────────────────────────────────────────
  const exportItemParamsCSV = () => {
    if (!results?.itemParameters) return;
    // Flatten polytomous threshold arrays so they don't break CSV columns.
    const rows = results.itemParameters.map((it: any) => Array.isArray(it.thresholds)
      ? { item: it.item, discrimination: it.discrimination, categories: it.categories, thresholds: it.thresholds.join(' | '), information: it.information }
      : it);
    exportToCSV(rows, `IRT_${results.model || model}_Item_Parameters`);
  };
  const exportAbilitiesCSV = () => {
    if (!results?.personAbilities) return;
    exportToCSV(results.personAbilities, `IRT_${results.model || model}_Person_Abilities`);
  };
  const exportResultsJSON = () => {
    if (!results) return;
    exportToJSON(results, `IRT_${results.model || model}_Results`);
  };

  const ExportBar = () => (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold mb-4">Export Results</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button onClick={exportItemParamsCSV}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium">
          <Download className="w-4 h-4" /> Item Parameters (CSV)
        </button>
        {results?.personAbilities && (
          <button onClick={exportAbilitiesCSV}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-medium">
            <Download className="w-4 h-4" /> Person θ Scores (CSV)
          </button>
        )}
        <button onClick={exportResultsJSON}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-600 hover:bg-slate-700 text-white rounded-lg text-sm font-medium">
          <Download className="w-4 h-4" /> Full Results (JSON)
        </button>
        <button onClick={() => exportChartAsImage(tifChartRef, `IRT_${results?.model || model}_TIF`)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <FileImage className="w-4 h-4" /> TIF Chart (PNG)
        </button>
      </div>
    </div>
  );

  // ── Standard IRT diagnostic visualisations (dichotomous models) ────────────
  const renderIrtDiagnostics = () => {
    if (!results || !Array.isArray(results.icc) || results.icc.length === 0) return null;
    const theta: number[] = results.tif.abilityLevels;
    const labels = theta.map((a) => a.toFixed(1));
    const palette = (i: number, n: number) => `hsl(${Math.round((i * 360) / Math.max(1, n))}, 70%, 50%)`;

    // Combined ICC — every item's P(correct | θ) on one plot.
    const combinedDatasets = results.icc.map((it: any, i: number) => ({
      label: it.item,
      data: it.probabilities,
      borderColor: palette(i, results.icc.length),
      backgroundColor: 'transparent',
      tension: 0.4,
      pointRadius: 0,
      borderWidth: 1.5,
    }));

    // Item Information Functions — I_i(θ)=P'(θ)²/[P(θ)(1-P(θ))], general 4PL form.
    const iifDatasets = results.itemParameters.map((p: any, i: number) => {
      const a = p.discrimination, b = p.difficulty, c = p.guessing ?? 0, d = p.slipping ?? 1;
      const info = theta.map((th) => {
        const pl = 1 / (1 + Math.exp(-a * (th - b)));
        const P = c + (d - c) * pl;
        const Pp = (d - c) * a * pl * (1 - pl);
        return P > 0 && P < 1 ? (Pp * Pp) / (P * (1 - P)) : 0;
      });
      return {
        label: p.item,
        data: info,
        borderColor: palette(i, results.itemParameters.length),
        backgroundColor: 'transparent',
        tension: 0.4,
        pointRadius: 0,
        borderWidth: 1.5,
      };
    });

    // Test Characteristic Curve — expected number-correct = Σ P_i(θ).
    const tcc = theta.map((_: number, t: number) =>
      results.icc.reduce((s: number, it: any) => s + (it.probabilities[t] ?? 0), 0));
    const maxScore = results.icc.length;

    // Wright / item–person map data.
    const abilities: number[] = (results.personAbilities || []).map((p: any) => p.ability).filter((v: number) => isFinite(v));
    const difficulties = results.itemParameters.map((p: any) => ({ item: p.item as string, b: p.difficulty as number }));
    const allVals = [...abilities, ...difficulties.map((d: { b: number }) => d.b)];
    const lo = allVals.length ? Math.floor(Math.min(...allVals)) : -4;
    const hi = allVals.length ? Math.ceil(Math.max(...allVals)) : 4;
    const nBins = 16;
    const binSize = (hi - lo) / nBins || 1;
    const bins = Array.from({ length: nBins }, (_, k) => {
      const top = hi - k * binSize;
      const bot = top - binSize;
      const persons = abilities.filter((v) => v > bot && v <= top).length;
      const items = difficulties.filter((d: any) => d.b > bot && d.b <= top).map((d: any) => d.item);
      return { top, bot, persons, items };
    });
    const maxPersons = Math.max(1, ...bins.map((x) => x.persons));

    return (
      <>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-lg font-semibold">Combined Item Characteristic Curves</h3>
            <button onClick={() => exportChartAsImage(combinedIccRef, `IRT_${results.model || model}_CombinedICC`)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
              <FileImage className="w-4 h-4" /> PNG
            </button>
          </div>
          <Line ref={combinedIccRef}
            data={{ labels, datasets: combinedDatasets }}
            options={{
              responsive: true,
              plugins: { legend: { display: results.icc.length <= 12, position: 'bottom' as const }, title: { display: true, text: 'All items — P(correct | θ)' } },
              scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Probability' }, min: 0, max: 1 } },
            }} />
          <p className="text-xs text-gray-500 mt-2">Well-targeted tests spread the curves' midpoints across the ability range so every θ is measured by some item.</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-lg font-semibold">Item Information Functions (IIF)</h3>
            <button onClick={() => exportChartAsImage(iifChartRef, `IRT_${results.model || model}_IIF`)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
              <FileImage className="w-4 h-4" /> PNG
            </button>
          </div>
          <Line ref={iifChartRef}
            data={{ labels, datasets: iifDatasets }}
            options={{
              responsive: true,
              plugins: { legend: { display: results.itemParameters.length <= 12, position: 'bottom' as const }, title: { display: true, text: 'Information contributed by each item' } },
              scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Information' }, min: 0 } },
            }} />
          <p className="text-xs text-gray-500 mt-2">Each item measures most precisely where its curve peaks (near its difficulty); the peak height scales with discrimination².</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-lg font-semibold">Test Characteristic Curve (TCC)</h3>
            <button onClick={() => exportChartAsImage(tccChartRef, `IRT_${results.model || model}_TCC`)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
              <FileImage className="w-4 h-4" /> PNG
            </button>
          </div>
          <Line ref={tccChartRef}
            data={{ labels, datasets: [{ label: 'Expected number-correct', data: tcc, borderColor: 'rgb(16, 185, 129)', backgroundColor: 'rgba(16, 185, 129, 0.1)', tension: 0.4, pointRadius: 0, fill: true }] }}
            options={{
              responsive: true,
              plugins: { legend: { display: true, position: 'bottom' as const }, title: { display: true, text: 'Expected total score across ability' } },
              scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Expected score' }, min: 0, max: maxScore } },
            }} />
          <p className="text-xs text-gray-500 mt-2">Maps each ability level to the expected raw score (0–{maxScore}) — useful for raw-to-θ score conversion.</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-1">Item–Person (Wright) Map</h3>
          <p className="text-xs text-gray-500 mb-4">Persons (left) and item difficulties (right) share one ability (θ) scale. A well-matched test aligns the person distribution with the spread of item difficulties.</p>
          <div className="space-y-0.5">
            <div className="flex items-center text-xs font-medium text-gray-500">
              <div className="w-1/2 text-right pr-2">Persons (ability θ)</div>
              <div className="w-12 text-center">θ</div>
              <div className="flex-1 pl-2">Items (difficulty b)</div>
            </div>
            {bins.map((bin, k) => (
              <div key={k} className="flex items-center">
                <div className="w-1/2 flex justify-end pr-2">
                  <div className="bg-blue-500 h-3 rounded-l" style={{ width: `${(bin.persons / maxPersons) * 100}%` }} title={`${bin.persons} persons`} />
                </div>
                <div className="w-12 text-center text-xs text-gray-600 border-x border-gray-200">{bin.top.toFixed(1)}</div>
                <div className="flex-1 pl-2 flex flex-wrap gap-1">
                  {bin.items.map((it: string, j: number) => (
                    <span key={j} title={it} className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded max-w-[120px] truncate">{it}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  const renderCalibrationTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Settings className="w-5 h-5" />
          IRT Model Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select Dataset
            </label>
            <select
              value={selectedDataset}
              onChange={(e) => setSelectedDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose a dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              IRT Model {!useRBackend && <span className="text-xs text-gray-500">(JS approx.)</span>}
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value as any)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              disabled={useRBackend && (model === '1PL' || model === '4PL')}
            >
              <optgroup label="Dichotomous (0/1 items)">
                <option value="1PL">1PL (Rasch) {useRBackend && '(not available in R)'}</option>
                <option value="2PL">2PL</option>
                <option value="3PL">3PL</option>
                <option value="4PL">4PL {useRBackend && '(not available in R)'}</option>
              </optgroup>
              <optgroup label="Polytomous (ordered/Likert items)">
                <option value="GRM">GRM — Graded Response Model</option>
                <option value="GPCM">GPCM — Generalized Partial Credit</option>
              </optgroup>
            </select>
            {(model === 'GRM' || model === 'GPCM') ? (
              <p className="text-xs text-gray-500 mt-1">
                For ordered-category (Likert/rating) items. Estimated locally via marginal maximum
                likelihood (Bock–Aitkin EM) with EAP scoring — the R backend is not used.
              </p>
            ) : model === '4PL' ? (
              <p className="text-xs text-amber-600 mt-1">
                4PL adds an upper asymptote (slipping). Difficulty (b) and θ estimate well, but the
                asymptotes (c, d) are only weakly identified — use large samples (ideally N &gt; 2000)
                and interpret a, c and d cautiously. For most tests 2PL or 3PL is recommended.
              </p>
            ) : useRBackend && model === '1PL' && (
              <p className="text-xs text-amber-600 mt-1">
                R backend supports 2PL and 3PL models. Select 2PL or 3PL for R analysis.
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            {availableColumns.length === 0 ? (
              <p className="text-sm text-gray-500">Choose a dataset above to select items.</p>
            ) : (
              <ItemPicker
                label="Select Items"
                columns={availableColumns}
                selected={selectedItems}
                onChange={setSelectedItems}
              />
            )}
          </div>
        </div>

        {/* Data format & scoring guidance + downloadable templates */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-sm text-gray-700 space-y-2">
              <p className="font-semibold text-blue-900">How to arrange your data for IRT</p>
              <ul className="list-disc ml-5 space-y-1">
                <li>One <strong>row per respondent</strong>, one <strong>column per item</strong>.</li>
                <li><strong>Ability/achievement tests (1PL–4PL):</strong> score each item <strong>1 = correct, 0 = incorrect</strong>. If your raw file stores the chosen option (A/B/C/D or the text), first score it against the answer key to 0/1 (e.g. in Data Import → Compute Variable), then calibrate.</li>
                <li><strong>Likert / rating scales (GRM, GPCM):</strong> use the <strong>ordered categories</strong> as integers (e.g. 1–5 or 0–4) — do <em>not</em> binarise. Reverse-score negatively-worded items first (Data Import → Reverse Coding).</li>
                <li>For <strong>DIF</strong>, include a group column coded <strong>0 = reference, 1 = focal</strong>.</li>
                <li>Missing responses are removed by listwise deletion — they are never counted as wrong.</li>
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => downloadText(buildIRTTemplateCSV('dichotomous'), 'IRT_dichotomous_template.csv')}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white border border-blue-300 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-100"
                >
                  <FileDown className="w-4 h-4" /> Dichotomous (0/1) template
                </button>
                <button
                  type="button"
                  onClick={() => downloadText(buildIRTTemplateCSV('polytomous'), 'IRT_polytomous_template.csv')}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white border border-blue-300 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-100"
                >
                  <FileDown className="w-4 h-4" /> Polytomous (Likert) template
                </button>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={runIRTCalibration}
          disabled={loading || !selectedDataset || selectedItems.length < 3}
          className="mt-6 w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:bg-gray-300 flex items-center justify-center gap-2"
        >
          {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <TrendingUp className="w-5 h-5" />}
          {loading ? 'Running Calibration...' : 'Run IRT Calibration'}
        </button>
      </div>

      {dataNote && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-amber-800 text-sm">{dataNote}</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {results && Array.isArray(results.crc) && (
        <div className="space-y-6">
          {/* ── Polytomous (GRM/GPCM) results ─────────────────────────────── */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Model Fit &amp; Reliability</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div><p className="text-sm text-gray-600">Log-Likelihood</p><p className="text-xl font-bold">{results.fitStatistics.logLikelihood}</p></div>
              <div><p className="text-sm text-gray-600">AIC</p><p className="text-xl font-bold">{results.fitStatistics.aic}</p></div>
              <div><p className="text-sm text-gray-600">BIC</p><p className="text-xl font-bold">{results.fitStatistics.bic}</p></div>
              <div><p className="text-sm text-gray-600">Empirical Rel.</p><p className="text-xl font-bold">{results.reliability.empirical}</p></div>
              <div><p className="text-sm text-gray-600">Marginal Rel.</p><p className="text-xl font-bold">{results.reliability.marginal}</p></div>
            </div>
            <p className="text-xs text-gray-500 mt-3">
              {results.model} · {results.nCases} complete cases
              {results.droppedCases > 0 ? ` (${results.droppedCases} incomplete rows dropped)` : ''} ·
              {' '}{results.fitStatistics.nParameters} parameters
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Item Parameters</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead>
                  <tr>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Item</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Discrimination (a)</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Categories</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">{results.model === 'GRM' ? 'Thresholds (b₁…b₍ₖ₋₁₎)' : 'Step difficulties (d₁…d₍ₖ₋₁₎)'}</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Info (θ=0)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {results.itemParameters.map((item: any, idx: number) => (
                    <tr key={idx}>
                      <td className="px-4 py-2 text-sm">{item.item}</td>
                      <td className="px-4 py-2 text-sm">{item.discrimination}</td>
                      <td className="px-4 py-2 text-sm">{item.categories}</td>
                      <td className="px-4 py-2 text-sm font-mono">{item.thresholds.join(', ')}</td>
                      <td className="px-4 py-2 text-sm">{item.information}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-lg font-semibold">Category Response Curves</h3>
              <select value={crcItem} onChange={(e) => setCrcItem(Number(e.target.value))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                {results.crc.map((c: any, i: number) => <option key={i} value={i}>{c.item}</option>)}
              </select>
            </div>
            {results.crc[crcItem] && (
              <Line
                data={{
                  labels: results.crc[crcItem].abilityLevels.map((a: number) => a.toFixed(1)),
                  datasets: results.crc[crcItem].categoryProbs.map((probs: number[], k: number) => ({
                    label: `Category ${k + 1}`,
                    data: probs,
                    borderColor: `hsl(${(k * 360) / results.crc[crcItem].categoryProbs.length}, 70%, 50%)`,
                    backgroundColor: 'transparent',
                    tension: 0.4,
                    pointRadius: 0,
                  })),
                }}
                options={{
                  responsive: true,
                  plugins: { legend: { display: true, position: 'bottom' as const }, title: { display: true, text: `${results.crc[crcItem].item} — P(category | θ)` } },
                  scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Probability' }, min: 0, max: 1 } },
                }}
              />
            )}
            <p className="text-xs text-gray-500 mt-2">Each curve is the probability of selecting a response category across the ability continuum.</p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Test Information Function</h3>
            <Line
              data={{
                labels: results.tif.abilityLevels.map((a: number) => a.toFixed(1)),
                datasets: [{ label: 'Test Information', data: results.tif.information, borderColor: 'rgb(59, 130, 246)', backgroundColor: 'rgba(59, 130, 246, 0.1)', tension: 0.4, pointRadius: 0 }],
              }}
              options={{ responsive: true, plugins: { legend: { display: true }, title: { display: true, text: 'Test Information Function' } }, scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Information' } } } }}
            />
          </div>

          <ExportBar />
        </div>
      )}

      {results && !Array.isArray(results.crc) && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Model Fit &amp; Reliability</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <p className="text-sm text-gray-600">Log-Likelihood</p>
                <p className="text-xl font-bold">{results.fitStatistics.logLikelihood}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">AIC</p>
                <p className="text-xl font-bold">{results.fitStatistics.aic}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">BIC</p>
                <p className="text-xl font-bold">{results.fitStatistics.bic}</p>
              </div>
              {results.reliabilityIndices && (
                <>
                  <div>
                    <p className="text-sm text-gray-600" title="Person reliability (analogous to Cronbach's α)">Person Reliability</p>
                    <p className="text-xl font-bold">{results.reliabilityIndices.personReliability}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600" title="Person separation index">Person Separation</p>
                    <p className="text-xl font-bold">{results.reliabilityIndices.personSeparation}</p>
                  </div>
                </>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-3">
              {results.model} · {results.personAbilities?.length ?? 0} persons · {results.itemParameters.length} items
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Item Parameters</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead>
                  <tr>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Item</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Discrimination (a)</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Difficulty (b)</th>
                    {(model === '3PL' || model === '4PL') && (
                      <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Guessing (c)</th>
                    )}
                    {model === '4PL' && (
                      <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Slipping (d)</th>
                    )}
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Information</th>
                    <th className="px-4 py-2 text-left text-sm font-medium text-gray-700" title="Weighted (infit) & unweighted (outfit) mean-square; ~1.0 is ideal, 0.5–1.5 productive">Infit / Outfit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {results.itemParameters.map((item: any, idx: number) => {
                    const fit = results.fitStatistics?.itemFit?.[idx];
                    return (
                    <tr key={idx}>
                      <td className="px-4 py-2 text-sm break-words max-w-xs" title={item.item}>{item.item}</td>
                      <td className="px-4 py-2 text-sm">{item.discrimination}</td>
                      <td className="px-4 py-2 text-sm">{item.difficulty}</td>
                      {(model === '3PL' || model === '4PL') && (
                        <td className="px-4 py-2 text-sm">{item.guessing}</td>
                      )}
                      {model === '4PL' && (
                        <td className="px-4 py-2 text-sm">{item.slipping ?? 'N/A'}</td>
                      )}
                      <td className="px-4 py-2 text-sm">{item.information}</td>
                      <td className="px-4 py-2 text-sm text-gray-600">{fit ? `${fit.infit} / ${fit.outfit}` : '—'}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Discrimination (a) = how sharply the item separates ability levels; Difficulty (b) = θ at 50% success{(model === '3PL' || model === '4PL') ? '; Guessing (c) = lower asymptote' : ''}{model === '4PL' ? '; Slipping (d) = upper asymptote' : ''}.
            </p>
          </div>

          {Array.isArray(results.icc) && results.icc.length > 0 && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-lg font-semibold">Item Characteristic Curve (ICC)</h3>
                <div className="flex items-center gap-2">
                  <select
                    value={iccItem}
                    onChange={(e) => setIccItem(Number(e.target.value))}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                  >
                    {results.icc.map((c: any, i: number) => <option key={i} value={i}>{c.item}</option>)}
                  </select>
                  <button
                    onClick={() => exportChartAsImage(iccChartRef, `IRT_${results.model || model}_ICC_${results.icc[iccItem]?.item || iccItem}`)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
                    title="Download this ICC as PNG"
                  >
                    <FileImage className="w-4 h-4" /> PNG
                  </button>
                </div>
              </div>
              {results.icc[iccItem] && (
                <Line
                  ref={iccChartRef}
                  data={{
                    labels: results.icc[iccItem].abilityLevels.map((a: number) => a.toFixed(1)),
                    datasets: [{
                      label: `P(correct | θ) — ${results.icc[iccItem].item}`,
                      data: results.icc[iccItem].probabilities,
                      borderColor: 'rgb(37, 99, 235)',
                      backgroundColor: 'rgba(37, 99, 235, 0.1)',
                      tension: 0.4,
                      pointRadius: 0,
                    }],
                  }}
                  options={{
                    responsive: true,
                    plugins: { legend: { display: true, position: 'bottom' as const }, title: { display: true, text: `${results.icc[iccItem].item} — Item Characteristic Curve` } },
                    scales: { x: { title: { display: true, text: 'Ability (θ)' } }, y: { title: { display: true, text: 'Probability of correct response' }, min: 0, max: 1 } },
                  }}
                />
              )}
              <p className="text-xs text-gray-500 mt-2">The probability of a correct response rises with ability; the curve's midpoint sits at the item's difficulty (b) and its steepness reflects discrimination (a).</p>
            </div>
          )}

          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold mb-4">Test Information Function &amp; Standard Error</h3>
            <Line
              ref={tifChartRef}
              data={{
                labels: results.tif.abilityLevels.map((a: number) => a.toFixed(1)),
                datasets: [
                  {
                    label: 'Test Information',
                    data: results.tif.information,
                    borderColor: 'rgb(59, 130, 246)',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.4,
                    pointRadius: 0,
                    yAxisID: 'y',
                  },
                  ...(Array.isArray(results.tif.se) ? [{
                    label: 'Standard Error (SE)',
                    data: results.tif.se,
                    borderColor: 'rgb(220, 38, 38)',
                    backgroundColor: 'transparent',
                    borderDash: [6, 4],
                    tension: 0.4,
                    pointRadius: 0,
                    yAxisID: 'y1',
                  }] : []),
                ]
              }}
              options={{
                responsive: true,
                plugins: {
                  legend: { display: true, position: 'bottom' as const },
                  title: { display: true, text: 'Test Information Function & Conditional SE' }
                },
                scales: {
                  x: { title: { display: true, text: 'Ability (θ)' } },
                  y: { type: 'linear' as const, position: 'left' as const, title: { display: true, text: 'Information' } },
                  y1: { type: 'linear' as const, position: 'right' as const, title: { display: true, text: 'Standard Error' }, grid: { drawOnChartArea: false } },
                }
              }}
            />
          </div>

          {renderIrtDiagnostics()}

          <ExportBar />
        </div>
      )}

      {rImages && rImages.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <LineChart className="w-5 h-5" />
            R-Generated Diagnostic Plots
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rImages.map((imageUrl, idx) => (
              <div key={idx} className="border border-gray-200 rounded-lg p-4">
                <img
                  src={imageUrl}
                  alt={`IRT Plot ${idx + 1}`}
                  className="w-full h-auto rounded"
                />
                <p className="text-xs text-gray-600 mt-2 text-center">
                  {idx === 0 ? 'Item Characteristic Curves (ICC)' :
                   idx === 1 ? 'Test Information Function (TIF)' :
                   idx === 2 ? 'Item Information Functions (IIF)' :
                   `Plot ${idx + 1}`}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderEquatingTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <GitCompare className="w-5 h-5" />
          Test Equating Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Form X Dataset
            </label>
            <select
              value={selectedDataset}
              onChange={(e) => setSelectedDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Form Y Dataset
            </label>
            <select
              value={secondDataset}
              onChange={(e) => setSecondDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>
        </div>

        {(selectedDataset || secondDataset) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              {availableColumns.length > 0
                ? <ItemPicker label="Form X Items" columns={availableColumns} selected={selectedItems} onChange={setSelectedItems} />
                : <p className="text-sm text-gray-500">Choose the Form X dataset to pick its items.</p>}
            </div>
            <div>
              {secondColumns.length > 0
                ? <ItemPicker label="Form Y Items" columns={secondColumns} selected={secondItems} onChange={setSecondItems} />
                : <p className="text-sm text-gray-500">Choose the Form Y dataset to pick its items.</p>}
            </div>
          </div>
        )}

        <p className="text-xs text-gray-500 mt-4">
          Equating places the two forms' total scores on a common scale. Select the scored items that make up each form (at least 3 per form).
        </p>

        <button
          onClick={runTestEquating}
          disabled={loading || !selectedDataset || !secondDataset || selectedItems.length < 3 || secondItems.length < 3}
          className="mt-6 w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:bg-gray-300"
        >
          {loading ? 'Running Equating...' : 'Run Test Equating'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {equatingResults && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Equating Results</h3>
          <div className="space-y-4">
            {Object.entries(equatingResults).map(([method, result]: [string, any]) => (
              <div key={method} className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-medium mb-2 capitalize">{method.replace(/([A-Z])/g, ' $1')}</h4>
                <p className="text-sm text-gray-600">RMSE: {result.rmse?.toFixed(3)}</p>
                {result.constants && (
                  <div className="mt-2 text-sm">
                    <p>Slope: {result.constants.slope?.toFixed(3)}</p>
                    <p>Intercept: {result.constants.intercept?.toFixed(3)}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderLinkingTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Link className="w-5 h-5" />
          Test Linking Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Form 1 Dataset
            </label>
            <select
              value={selectedDataset}
              onChange={(e) => setSelectedDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Form 2 Dataset
            </label>
            <select
              value={secondDataset}
              onChange={(e) => setSecondDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>
        </div>

        {(selectedDataset || secondDataset) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              {availableColumns.length > 0
                ? <ItemPicker label="Form 1 Items (common/anchor items)" columns={availableColumns} selected={selectedItems} onChange={setSelectedItems} />
                : <p className="text-sm text-gray-500">Choose the Form 1 dataset to pick its items.</p>}
            </div>
            <div>
              {secondColumns.length > 0
                ? <ItemPicker label="Form 2 Items (same anchor items)" columns={secondColumns} selected={secondItems} onChange={setSecondItems} />
                : <p className="text-sm text-gray-500">Choose the Form 2 dataset to pick its items.</p>}
            </div>
          </div>
        )}

        <p className="text-xs text-gray-500 mt-4">
          Linking puts both forms' item parameters on a common scale using the common (anchor) items. Pick at least 5 items per form, in the same order, and use a dichotomous (0/1) model.
        </p>

        <button
          onClick={runTestLinking}
          disabled={loading || !selectedDataset || !secondDataset || selectedItems.length < 5 || secondItems.length < 5}
          className="mt-6 w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:bg-gray-300"
        >
          {loading ? 'Running Linking...' : 'Run Test Linking'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {linkingResults && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">Linking Results</h3>
          <div className="space-y-4">
            {Object.entries(linkingResults).map(([method, result]: [string, any]) => (
              <div key={method} className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-medium mb-2 capitalize">{method.replace(/([A-Z])/g, ' $1')}</h4>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-600">Slope (A)</p>
                    <p className="text-lg font-semibold">{result.A?.toFixed(3)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Intercept (B)</p>
                    <p className="text-lg font-semibold">{result.B?.toFixed(3)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">RMSE</p>
                    <p className="text-lg font-semibold">{result.rmse?.toFixed(3)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderDIFTab = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Users className="w-5 h-5" />
          DIF Analysis Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Dataset
            </label>
            <select
              value={selectedDataset}
              onChange={(e) => setSelectedDataset(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose a dataset...</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>{ds.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Group Variable (0 = reference, 1 = focal)
            </label>
            <select
              value={groupVariable}
              onChange={(e) => setGroupVariable(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Choose variable...</option>
              {availableColumns.map((col) => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6">
          {availableColumns.length > 0
            ? <ItemPicker label="Items to test for DIF" columns={availableColumns} selected={selectedItems} onChange={setSelectedItems} exclude={groupVariable ? [groupVariable] : []} />
            : <p className="text-sm text-gray-500">Choose a dataset above to select items.</p>}
        </div>

        <p className="text-xs text-gray-500 mt-4">
          Mantel–Haenszel DIF requires items scored 0/1 (1 = correct). The group variable must be coded 0 (reference) and 1 (focal). For ordinal/Likert items, use the DIF tab under Validity Analysis.
        </p>

        <button
          onClick={runDIFAnalysis}
          disabled={loading || !selectedDataset || selectedItems.length < 3 || !groupVariable}
          className="mt-6 w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:bg-gray-300"
        >
          {loading ? 'Running DIF Analysis...' : 'Run DIF Analysis'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {dataNote && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-amber-800 text-sm">{dataNote}</p>
        </div>
      )}

      {difResults.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-4">DIF Results</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Item</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Chi-Square</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">p-value</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Effect Size</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {difResults.map((result, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2 text-sm">{result.item}</td>
                    <td className="px-4 py-2 text-sm">{result.chiSquare}</td>
                    <td className="px-4 py-2 text-sm">{result.pValue}</td>
                    <td className="px-4 py-2 text-sm">{result.effectSize}</td>
                    <td className="px-4 py-2 text-sm">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        result.classification === 'Negligible' ? 'bg-green-100 text-green-800' :
                        result.classification === 'Moderate' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {result.classification}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl sm:text-3xl font-bold mb-2">Enhanced IRT Analysis</h2>
        <p className="text-sm sm:text-base text-gray-600">
          Advanced Item Response Theory (1PL–4PL, GRM, GPCM) with test equating, linking, and DIF analysis
        </p>
      </div>

      <div className="flex gap-2 mb-6 border-b border-gray-200 overflow-x-auto">
        {[
          { id: 'calibration', label: 'IRT Calibration', icon: TrendingUp },
          { id: 'equating', label: 'Test Equating', icon: GitCompare },
          { id: 'linking', label: 'Test Linking', icon: Link },
          { id: 'dif', label: 'DIF Analysis', icon: Users }
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id as AnalysisTab)}
            className={`px-3 sm:px-4 py-2 font-medium flex items-center gap-2 border-b-2 whitespace-nowrap flex-shrink-0 transition-colors ${
              activeTab === id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'calibration' && renderCalibrationTab()}
      {activeTab === 'equating' && renderEquatingTab()}
      {activeTab === 'linking' && renderLinkingTab()}
      {activeTab === 'dif' && renderDIFTab()}
    </div>
  );
}
