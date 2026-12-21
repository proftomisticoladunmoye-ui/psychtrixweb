import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import {
  Network, Play, Download, Save, Plus, Trash2, Settings, AlertCircle,
  TrendingUp, Target, GitBranch, Users, BarChart3, CheckCircle,
  Info, ChevronDown, ChevronUp, Eye, FileText, Database, Zap, Brain, Image as ImageIcon
} from 'lucide-react';
import {
  PLSSEMModel, PLSSEMConstruct, PLSSEMPath,
  runPLSAlgorithm, calculateOuterLoadings, bootstrap, calculatePathCoefficients,
  calculateConfidenceInterval, calculateCronbachAlpha, calculateCronbachAlphaFromData,
  calculateCompositeReliability, calculateRhoA, calculateAVE,
  calculateVIF, calculateInnerVIF, calculateRSquared, blindfolding, plsPredict,
  computeMediation,
  imputeMissingData, detectVariableTypes, calculateDescriptiveStats,
  calculateCorrelationMatrix, calculateHTMT, calculateFornellLarcker, calculateCrossLoadings, calculateFSquared, calculateIPMA,
  calculateSRMR, calculateGlobalFit, tTestPValue, calculateStandardError
} from '../lib/plssemUtils';
import { exportPLSSEMResults, exportToCSV, exportToJSON } from '../lib/exportUtils';
import { PLSSEMDiagram } from './PLSSEMDiagram';

interface Dataset {
  id: string;
  name: string;
  columns: string[];
  data: any[];
}

type TabType = 'setup' | 'model' | 'measurement' | 'structural' | 'advanced' | 'results' | 'diagrams';

export function PLSSEM() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDataset, setSelectedDataset] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [bootProgress, setBootProgress] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('setup');

  const [model, setModel] = useState<PLSSEMModel>({
    constructs: [],
    paths: []
  });

  const [modelName, setModelName] = useState('');
  const [modelDescription, setModelDescription] = useState('');

  const [settings, setSettings] = useState({
    weightingScheme: 'path' as 'centroid' | 'factorial' | 'path',
    maxIterations: 300,
    convergenceCriterion: 0.00001,
    bootstrapSamples: 5000,
    blindfoldingOmissionDistance: 7,
    confidenceLevel: 0.95,
    missingDataMethod: 'listwise' as 'mean' | 'median' | 'mode' | 'listwise' | 'pairwise'
  });

  const [measurementResults, setMeasurementResults] = useState<any>(null);
  const [structuralResults, setStructuralResults] = useState<any>(null);
  const [advancedResults, setAdvancedResults] = useState<any>(null);

  const [newConstruct, setNewConstruct] = useState({
    name: '',
    type: 'reflective' as 'reflective' | 'formative',
    indicators: [] as string[]
  });

  const [modelEdited, setModelEdited] = useState(false);
  const [descriptiveStats, setDescriptiveStats] = useState<any>(null);
  const [correlationMatrix, setCorrelationMatrix] = useState<number[][]>([]);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [ipmaTarget, setIpmaTarget] = useState('');
  const [mgaGroupVar, setMgaGroupVar] = useState('');
  const [mgaResults, setMgaResults] = useState<any>(null);
  const [mgaRunning, setMgaRunning] = useState(false);
  const [mgaProgress, setMgaProgress] = useState(0);
  const [mgaError, setMgaError] = useState('');
  const [selectedIndicators, setSelectedIndicators] = useState<string[]>([]);
  const [variableTypes, setVariableTypes] = useState<any>({});

  const currentDataset = datasets.find(d => d.id === selectedDataset);

  useEffect(() => {
    loadDatasets();
  }, []);

  useEffect(() => {
    if (selectedDataset && currentDataset) {
      analyzeData();
    }
  }, [selectedDataset]);

  const loadDatasets = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('datasets')
        .select('id, name, columns, data')
        .eq('user_id', user.id);

      if (error) throw error;

      // Transform data from array of objects to array of arrays
      const transformedData = (data || []).map(dataset => {
        if (!dataset.data || !Array.isArray(dataset.data) || dataset.data.length === 0) {
          return dataset;
        }

        // Check if data is already in array format
        const firstRow = dataset.data[0];
        if (Array.isArray(firstRow)) {
          return dataset; // Already in correct format
        }

        // Transform from array of objects to array of arrays
        const transformedRows = dataset.data.map((row: any) => {
          if (typeof row !== 'object' || row === null) return [];
          return dataset.columns.map((col: string) => row[col]);
        });

        return {
          ...dataset,
          data: transformedRows
        };
      });

      setDatasets(transformedData);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const analyzeData = () => {
    if (!currentDataset) return;

    try {
      // Validate dataset structure
      if (!currentDataset.data || !Array.isArray(currentDataset.data)) {
        console.error('Invalid dataset: data is not an array', currentDataset);
        setError('Invalid dataset format: data must be an array');
        return;
      }

      if (currentDataset.data.length === 0) {
        console.warn('Dataset is empty');
        setDescriptiveStats(null);
        setCorrelationMatrix([]);
        setVariableTypes({});
        return;
      }

      if (!currentDataset.columns || !Array.isArray(currentDataset.columns) || currentDataset.columns.length === 0) {
        console.error('Invalid dataset: columns are missing or invalid', currentDataset);
        setError('Invalid dataset format: columns are missing');
        return;
      }

      // Ensure each row in data is an array
      const validData = currentDataset.data.every(row => Array.isArray(row));
      if (!validData) {
        console.error('Invalid dataset: some rows are not arrays', currentDataset.data);
        setError('Invalid dataset format: data rows must be arrays');
        return;
      }

      const numericData = imputeMissingData(currentDataset.data, settings.missingDataMethod);

      if (!numericData || numericData.length === 0) {
        console.warn('No numeric data after imputation');
        setDescriptiveStats(null);
        setCorrelationMatrix([]);
        setVariableTypes({});
        return;
      }

      const stats = calculateDescriptiveStats(numericData);
      const corr = calculateCorrelationMatrix(numericData);
      const types = detectVariableTypes(currentDataset.data, currentDataset.columns);

      setDescriptiveStats(stats);
      setCorrelationMatrix(corr);
      setVariableTypes(types);
      setError(''); // Clear any previous errors
    } catch (err: any) {
      console.error('Error analyzing data:', err);
      setError(`Error analyzing data: ${err.message}`);
      setDescriptiveStats(null);
      setCorrelationMatrix([]);
      setVariableTypes({});
    }
  };

  const addConstruct = () => {
    if (!newConstruct.name || newConstruct.indicators.length === 0) {
      setError('Please provide construct name and select indicators');
      return;
    }

    const construct: PLSSEMConstruct = {
      id: `construct_${Date.now()}`,
      name: newConstruct.name,
      type: newConstruct.type,
      order: 1,
      indicators: newConstruct.indicators
    };

    setModel({
      ...model,
      constructs: [...model.constructs, construct]
    });

    setNewConstruct({
      name: '',
      type: 'reflective',
      indicators: []
    });
    setSuccess('Construct added successfully');
    setTimeout(() => setSuccess(''), 3000);
  };

  const removeConstruct = (id: string) => {
    setModel({
      constructs: model.constructs.filter(c => c.id !== id),
      paths: model.paths.filter(p => p.from !== id && p.to !== id)
    });
    setModelEdited(true);
  };

  const addPath = (from: string, to: string) => {
    if (model.paths.some(p => p.from === from && p.to === to)) {
      setError('Path already exists');
      return;
    }

    setModel({
      ...model,
      paths: [...model.paths, { from, to }]
    });
    setModelEdited(true);
  };

  const removePath = (from: string, to: string) => {
    setModel({
      ...model,
      paths: model.paths.filter(p => !(p.from === from && p.to === to))
    });
    setModelEdited(true);
  };

  // Remove one indicator from a construct (the last indicator is kept — remove
  // the whole construct instead).
  const removeIndicator = (constructId: string, indicator: string) => {
    setModel(m => ({
      ...m,
      constructs: m.constructs.map(c =>
        c.id === constructId && c.indicators.length > 1
          ? { ...c, indicators: c.indicators.filter(i => i !== indicator) }
          : c),
    }));
    setModelEdited(true);
  };

  // Run the resampling bootstrap in a Web Worker, reporting progress. Rejects
  // if the worker can't be created or errors, so the caller can fall back inline.
  const runBootstrapInWorker = (numericData: number[][], columns: string[]): Promise<any> =>
    new Promise((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('../workers/plssemWorker.ts', import.meta.url), { type: 'module' });
      } catch (e) {
        reject(e);
        return;
      }
      worker.onmessage = (e: MessageEvent) => {
        const msg = e.data;
        if (msg.type === 'progress') {
          setBootProgress(Math.round((msg.done / msg.total) * 100));
        } else if (msg.type === 'result') {
          worker.terminate();
          resolve(msg.result);
        } else if (msg.type === 'error') {
          worker.terminate();
          reject(new Error(msg.message));
        }
      };
      worker.onerror = (err) => { worker.terminate(); reject(new Error(err.message || 'Worker error')); };
      worker.postMessage({
        data: numericData, model, settings,
        numSamples: settings.bootstrapSamples, columns,
      });
    });

  // Multi-Group Analysis + MICOM, in the worker (heavy: 1000 permutations x 2
  // PLS fits each). Groups are taken from the chosen column; the two most
  // frequent levels are compared.
  const runMGA = async () => {
    if (!currentDataset || !mgaGroupVar) { setMgaError('Select a grouping variable.'); return; }
    if (model.paths.length === 0) { setMgaError('Define the structural model first.'); return; }
    setMgaError(''); setMgaResults(null); setMgaRunning(true); setMgaProgress(0);
    try {
      const data = imputeMissingData(currentDataset.data, settings.missingDataMethod);
      const gIdx = currentDataset.columns.indexOf(mgaGroupVar);
      const groupLabels = currentDataset.data.map((r: any[]) => r[gIdx]);
      const result = await new Promise<any>((resolve, reject) => {
        let worker: Worker;
        try {
          worker = new Worker(new URL('../workers/plssemWorker.ts', import.meta.url), { type: 'module' });
        } catch (e) { reject(e); return; }
        worker.onmessage = (e: MessageEvent) => {
          const msg = e.data;
          if (msg.type === 'progress') setMgaProgress(Math.round((msg.done / msg.total) * 100));
          else if (msg.type === 'result') { worker.terminate(); resolve(msg.result); }
          else if (msg.type === 'error') { worker.terminate(); reject(new Error(msg.message)); }
        };
        worker.onerror = (err) => { worker.terminate(); reject(new Error(err.message || 'Worker error')); };
        worker.postMessage({
          kind: 'mga', data, model, settings,
          columns: currentDataset.columns, groupLabels, nPermutations: 1000,
        });
      });
      setMgaResults(result);
    } catch (err: any) {
      setMgaError(err?.message || 'Multi-group analysis failed.');
    } finally {
      setMgaRunning(false);
    }
  };

  const runAnalysis = async () => {
    if (!selectedDataset || model.constructs.length < 2) {
      setError('Please select a dataset and define at least 2 constructs');
      return;
    }

    if (model.paths.length === 0) {
      setError('Please define at least one structural path');
      return;
    }

    setLoading(true);
    setBootProgress(0);
    setError('');

    try {
      const numericData = imputeMissingData(currentDataset!.data, settings.missingDataMethod);

      const plsResults = runPLSAlgorithm(numericData, model, settings, currentDataset!.columns);

      if (!plsResults.converged) {
        throw new Error(`Algorithm did not converge after ${plsResults.iterations} iterations`);
      }

      // Bootstrap (default 5000 resamples) runs in a Web Worker so the page
      // stays fully responsive; fall back to the inline version if a worker
      // can't be created (older browser / blocked worker).
      let bootstrapResults;
      try {
        bootstrapResults = await runBootstrapInWorker(numericData, currentDataset!.columns);
      } catch (werr: any) {
        console.warn('PLS-SEM bootstrap worker unavailable, running inline:', werr?.message || werr);
        bootstrapResults = await bootstrap(
          numericData, model, settings, settings.bootstrapSamples, currentDataset!.columns,
          (done, total) => setBootProgress(Math.round((done / total) * 100)),
        );
      }

      const measurementModel: any = {
        reflective: {},
        formative: {},
        discriminantValidity: {
          fornellLarcker: [],
          htmt: [],
          constructNames: model.constructs.map(c => c.name)
        }
      };

      const aveValues: { [constructName: string]: number } = {};

      model.constructs.forEach(construct => {
        const latentScores = plsResults.latentScores[construct.id];
        const loadings = calculateOuterLoadings(numericData, construct, latentScores, currentDataset!.columns);

        if (construct.type === 'reflective') {
          const indicatorIndices = construct.indicators
            .map(ind => currentDataset!.columns.indexOf(ind))
            .filter(idx => idx !== -1);

          const cronbach = calculateCronbachAlphaFromData(numericData, indicatorIndices);
          const cr = calculateCompositeReliability(loadings);
          // ρ_A needs the construct's own indicator correlation submatrix and
          // its outer weights (full-matrix input mixed in unrelated variables)
          const subCorr = indicatorIndices.map(a =>
            indicatorIndices.map(b => correlationMatrix[a]?.[b] ?? 0));
          const rhoA = calculateRhoA(loadings, subCorr, plsResults.outerWeights[construct.id]);
          const ave = calculateAVE(loadings);
          aveValues[construct.name] = ave;

          const bootstrapLoadings = bootstrapResults.loadings[construct.id] || [];

          measurementModel.reflective[construct.name] = {
            indicators: construct.indicators.map((ind, idx) => {
              const loading = loadings[idx];
              const loadingDist = bootstrapLoadings.map(l => l[idx]).filter(v => v !== undefined);
              const se = loadingDist.length > 0 ? calculateStandardError(loadingDist) : Math.sqrt((1 - loading * loading) / (numericData.length - 2));
              const tValue = se > 0 ? Math.abs(loading / se) : 0;
              const df = settings.bootstrapSamples - 1;
              const pValue = tTestPValue(tValue, df);

              return {
                name: ind,
                loading: loading,
                tValue: tValue,
                pValue: Math.max(0.0001, Math.min(1, pValue)),
                reliability: loading * loading
              };
            }),
            cronbachAlpha: cronbach,
            compositeReliability: cr,
            rhoA: rhoA,
            ave: ave
          };
        } else {
          const indicatorIndices = construct.indicators
            .map(ind => currentDataset!.columns.indexOf(ind))
            .filter(idx => idx !== -1);

          const constructData = numericData.map(row => indicatorIndices.map(idx => row[idx]));
          const vifs = calculateVIF(constructData);
          const weights = plsResults.outerWeights[construct.id] || [];

          const bootstrapWeights = bootstrapResults.outerWeights[construct.id] || [];

          measurementModel.formative[construct.name] = {
            indicators: construct.indicators.map((ind, idx) => {
              const weight = weights[idx] || 0;
              const loading = loadings[idx];
              const weightDist = bootstrapWeights.map(w => w[idx]).filter(v => v !== undefined);
              const se = weightDist.length > 0 ? calculateStandardError(weightDist) : 0.1;
              const tValue = se > 0 ? Math.abs(weight / se) : 0;
              const df = settings.bootstrapSamples - 1;
              const pValue = tTestPValue(tValue, df);

              return {
                name: ind,
                weight: weight,
                loading: loading,
                tValue: tValue,
                pValue: Math.max(0.0001, Math.min(1, pValue)),
                vif: vifs[idx] || 1.5
              };
            })
          };
        }
      });

      const htmt = calculateHTMT(numericData, model.constructs, currentDataset!.columns);
      const fornellLarcker = calculateFornellLarcker(plsResults.latentScores, aveValues, model.constructs);
      const crossLoadings = calculateCrossLoadings(numericData, model, plsResults.latentScores, currentDataset!.columns);

      measurementModel.discriminantValidity.htmt = htmt;
      measurementModel.discriminantValidity.fornellLarcker = fornellLarcker;
      measurementModel.discriminantValidity.crossLoadings = crossLoadings;

      // Original-sample path coefficients (SmartPLS convention: report the
      // full-sample estimate; the bootstrap supplies only SE / t / p / CI)
      const originalPaths = calculatePathCoefficients(plsResults.latentScores, model.paths);

      const structuralModel: any = {
        paths: originalPaths.map(path => {
          const key = `${path.from}->${path.to}`;
          const coefficients = bootstrapResults?.pathCoefficients[key] || [];
          const coef = path.coefficient ?? 0;

          if (coefficients.length >= 10) {
            const se = calculateStandardError(coefficients);
            const tValue = se > 0 ? Math.abs(coef / se) : 0;
            const df = settings.bootstrapSamples - 1;
            const pValue = tTestPValue(tValue, df);
            return {
              ...path,
              coefficient: coef,
              tValue,
              pValue: Math.max(0.0001, Math.min(1, pValue)),
              ci: calculateConfidenceInterval(coefficients, settings.confidenceLevel),
            };
          }
          // Bootstrap unavailable — report the estimate without inference
          // rather than inventing t/p values
          return { ...path, coefficient: coef, tValue: undefined, pValue: undefined, ci: undefined };
        }),
        rSquared: {},
        adjustedRSquared: {},
        fSquared: {},
        vif: {},
        qSquared: {},
        globalFit: calculateGlobalFit(numericData, model, plsResults.latentScores, currentDataset!.columns)
      };

      // Structural (inner) VIF — collinearity among predictor constructs, keyed
      // by "Endogenous ← Predictor" for display.
      const innerVIF = calculateInnerVIF(plsResults.latentScores, model);
      Object.entries(innerVIF).forEach(([endoId, preds]) => {
        const endoName = model.constructs.find(c => c.id === endoId)?.name ?? endoId;
        Object.entries(preds).forEach(([predId, vif]) => {
          const predName = model.constructs.find(c => c.id === predId)?.name ?? predId;
          structuralModel.vif[`${predName} → ${endoName}`] = vif;
        });
      });

      const fSquaredResults = calculateFSquared(plsResults.latentScores, model);

      model.constructs.forEach(construct => {
        const predecessors = model.paths
          .filter(p => p.to === construct.id)
          .map(p => p.from);

        if (predecessors.length > 0) {
          const rSquared = calculateRSquared(
            plsResults.latentScores,
            construct.id,
            predecessors
          );
          const n = numericData.length;
          const k = predecessors.length;
          const adjustedR2 = k > 0 ? Math.max(0, 1 - (1 - rSquared) * (n - 1) / Math.max(1, n - k - 1)) : rSquared;

          structuralModel.rSquared[construct.name] = Math.max(0, Math.min(1, rSquared));
          structuralModel.adjustedRSquared[construct.name] = Math.max(0, Math.min(1, adjustedR2));
        }
      });

      Object.entries(fSquaredResults).forEach(([pathKey, fSq]) => {
        const [fromId, toId] = pathKey.split('->');
        const fromName = model.constructs.find(c => c.id === fromId)?.name;
        const toName = model.constructs.find(c => c.id === toId)?.name;
        if (fromName && toName) {
          structuralModel.fSquared[`${fromName}->${toName}`] = fSq;
        }
      });

      const qSquaredResults = blindfolding(numericData, model, settings, settings.blindfoldingOmissionDistance, currentDataset!.columns);
      Object.keys(qSquaredResults).forEach(key => {
        const constructName = model.constructs.find(c => c.id === key)?.name;
        if (constructName) {
          structuralModel.qSquared[constructName] = qSquaredResults[key];
        }
      });

      const predictResults = plsPredict(numericData, model, settings, 0.8, currentDataset!.columns);
      const advanced: any = {
        plsPredict: {
          rmse: {},
          mae: {},
          qSquaredPredict: {}
        }
      };

      Object.keys(predictResults.rmse).forEach(key => {
        const constructName = model.constructs.find(c => c.id === key)?.name;
        if (constructName) {
          advanced.plsPredict.rmse[constructName] = predictResults.rmse[key];
          advanced.plsPredict.mae[constructName] = predictResults.mae[key];
          advanced.plsPredict.qSquaredPredict[constructName] = predictResults.qSquaredPredict[key];
        }
      });

      // Mediation / indirect effects (bootstrap product-of-coefficients).
      const originalPathMap: { [key: string]: number } = {};
      originalPaths.forEach(p => { originalPathMap[`${p.from}->${p.to}`] = p.coefficient ?? 0; });
      advanced.mediation = computeMediation(
        model, originalPathMap, bootstrapResults.pathCoefficients, settings.confidenceLevel,
      );

      // IPMA — one map per endogenous (target) construct: importance = total
      // effect on the target, performance = latent score rescaled to 0–100.
      const endoIds = [...new Set(model.paths.map(p => p.to))];
      const ipmaByTarget: { [name: string]: any } = {};
      const ipmaTargets: string[] = [];
      endoIds.forEach(tid => {
        const tName = model.constructs.find(c => c.id === tid)?.name || tid;
        ipmaTargets.push(tName);
        ipmaByTarget[tName] = calculateIPMA(
          numericData, model, originalPaths, plsResults.outerWeights, currentDataset!.columns, tid,
        );
      });
      advanced.ipma = { targets: ipmaTargets, byTarget: ipmaByTarget };
      if (ipmaTargets.length) setIpmaTarget(ipmaTargets[ipmaTargets.length - 1]);

      setMeasurementResults(measurementModel);
      setStructuralResults(structuralModel);
      setAdvancedResults(advanced);
      setModelEdited(false);
      setActiveTab('measurement');
      setSuccess('Analysis completed successfully!');
      setTimeout(() => setSuccess(''), 5000);

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const saveModel = async () => {
    if (!modelName) {
      setError('Please provide a model name');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { error: saveError } = await supabase.from('plssem_models').insert({
        user_id: user.id,
        name: modelName,
        description: modelDescription,
        dataset_id: selectedDataset,
        model_specification: model,
        estimation_settings: settings,
        results: {
          measurement: measurementResults,
          structural: structuralResults,
          advanced: advancedResults
        },
        status: measurementResults ? 'completed' : 'draft'
      });

      if (saveError) throw saveError;

      setSuccess('Model saved successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleExport = (format: 'html' | 'csv' | 'json') => {
    if (!measurementResults || !structuralResults) {
      setError('Please run the analysis first');
      return;
    }

    switch (format) {
      case 'html':
        exportPLSSEMResults(
          { name: modelName, constructs: model.constructs, paths: model.paths },
          measurementResults,
          structuralResults,
          settings
        );
        break;
      case 'csv':
        const csvData = model.paths.map(p => ({
          from: p.from,
          to: p.to,
          coefficient: p.coefficient,
          tValue: p.tValue,
          pValue: p.pValue
        }));
        exportToCSV(csvData, 'PLS-SEM_Path_Coefficients');
        break;
      case 'json':
        exportToJSON({
          model,
          measurementResults,
          structuralResults,
          advancedResults
        }, 'PLS-SEM_Complete_Results');
        break;
    }
  };

  const renderSetupTab = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Dataset Selection & Configuration</h2>
        <p className="text-gray-600">Choose your dataset and configure analysis settings</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Model Name *
          </label>
          <input
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="e.g., Customer Satisfaction Model"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Model Description
          </label>
          <textarea
            value={modelDescription}
            onChange={(e) => setModelDescription(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={3}
            placeholder="Describe the purpose and structure of your model..."
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Select Dataset *
          </label>
          <select
            value={selectedDataset}
            onChange={(e) => setSelectedDataset(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Choose a dataset...</option>
            {datasets.map(ds => (
              <option key={ds.id} value={ds.id}>
                {ds.name} ({ds.data?.length || 0} rows, {ds.columns?.length || 0} columns)
              </option>
            ))}
          </select>
        </div>

        {selectedDataset && currentDataset && (
          <div className="mt-4 p-4 bg-blue-50 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Dataset Overview</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Observations: <strong>{currentDataset.data?.length || 0}</strong></p>
                <p className="text-gray-600">Variables: <strong>{currentDataset.columns?.length || 0}</strong></p>
              </div>
              <div>
                <p className="text-gray-600">Available for constructs and paths</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <button
          onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
          className="flex items-center justify-between w-full"
        >
          <h3 className="text-lg font-bold text-gray-900">Analysis Settings</h3>
          {showAdvancedSettings ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>

        {showAdvancedSettings && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Weighting Scheme
                </label>
                <select
                  value={settings.weightingScheme}
                  onChange={(e) => setSettings({ ...settings, weightingScheme: e.target.value as any })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="path">Path Weighting (recommended)</option>
                  <option value="centroid">Centroid Weighting</option>
                  <option value="factorial">Factorial Weighting</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Missing Data Handling
                </label>
                <select
                  value={settings.missingDataMethod}
                  onChange={(e) => setSettings({ ...settings, missingDataMethod: e.target.value as any })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="listwise">Listwise Deletion</option>
                  <option value="pairwise">Pairwise Deletion</option>
                  <option value="mean">Mean Imputation</option>
                  <option value="median">Median Imputation</option>
                  <option value="mode">Mode Imputation</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Bootstrap Samples
                </label>
                <input
                  type="number"
                  value={settings.bootstrapSamples}
                  onChange={(e) => setSettings({ ...settings, bootstrapSamples: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  min="500"
                  max="10000"
                  step="500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Confidence Level
                </label>
                <select
                  value={settings.confidenceLevel}
                  onChange={(e) => setSettings({ ...settings, confidenceLevel: parseFloat(e.target.value) })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="0.90">90%</option>
                  <option value="0.95">95%</option>
                  <option value="0.99">99%</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Max Iterations
                </label>
                <input
                  type="number"
                  value={settings.maxIterations}
                  onChange={(e) => setSettings({ ...settings, maxIterations: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  min="100"
                  max="1000"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Blindfolding Omission Distance
                </label>
                <input
                  type="number"
                  value={settings.blindfoldingOmissionDistance}
                  onChange={(e) => setSettings({ ...settings, blindfoldingOmissionDistance: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  min="5"
                  max="10"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {selectedDataset && descriptiveStats && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Descriptive Statistics</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Variable</th>
                  <th className="text-right py-2">N</th>
                  <th className="text-right py-2">Mean</th>
                  <th className="text-right py-2">SD</th>
                  <th className="text-right py-2">Skewness</th>
                  <th className="text-right py-2">Kurtosis</th>
                  <th className="text-left py-2">Type</th>
                </tr>
              </thead>
              <tbody>
                {currentDataset.columns.map((col, idx) => (
                  <tr key={idx} className="border-b hover:bg-gray-50">
                    <td className="py-2 font-medium">{col}</td>
                    <td className="text-right">{descriptiveStats[idx]?.n || 0}</td>
                    <td className="text-right">{descriptiveStats[idx]?.mean?.toFixed(2) || 'N/A'}</td>
                    <td className="text-right">{descriptiveStats[idx]?.sd?.toFixed(2) || 'N/A'}</td>
                    <td className="text-right">{descriptiveStats[idx]?.skewness?.toFixed(2) || 'N/A'}</td>
                    <td className="text-right">{descriptiveStats[idx]?.kurtosis?.toFixed(2) || 'N/A'}</td>
                    <td className="text-left">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        variableTypes[col] === 'continuous' ? 'bg-blue-100 text-blue-700' :
                        variableTypes[col] === 'ordinal' ? 'bg-green-100 text-green-700' :
                        'bg-purple-100 text-purple-700'
                      }`}>
                        {variableTypes[col]}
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

  const renderModelBuilder = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Visual Model Builder</h2>
        <p className="text-gray-600">Define constructs, indicators, and structural paths</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Add Construct</h3>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Construct Name *
              </label>
              <input
                type="text"
                value={newConstruct.name}
                onChange={(e) => setNewConstruct({ ...newConstruct, name: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="e.g., Customer Satisfaction"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Measurement Model Type
              </label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={newConstruct.type === 'reflective'}
                    onChange={() => setNewConstruct({ ...newConstruct, type: 'reflective' })}
                    className="w-4 h-4 text-blue-600"
                  />
                  <span>Reflective</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={newConstruct.type === 'formative'}
                    onChange={() => setNewConstruct({ ...newConstruct, type: 'formative' })}
                    className="w-4 h-4 text-blue-600"
                  />
                  <span>Formative</span>
                </label>
              </div>
            </div>

            {currentDataset && (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Select Indicators (min. 3 for reflective, min. 2 for formative)
                </label>
                <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-2 space-y-1">
                  {currentDataset.columns.map((col) => (
                    <label key={col} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newConstruct.indicators.includes(col)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewConstruct({
                              ...newConstruct,
                              indicators: [...newConstruct.indicators, col]
                            });
                          } else {
                            setNewConstruct({
                              ...newConstruct,
                              indicators: newConstruct.indicators.filter(i => i !== col)
                            });
                          }
                        }}
                        className="w-4 h-4 text-blue-600"
                      />
                      <span className="text-sm">{col}</span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Selected: {newConstruct.indicators.length} indicator(s)
                </p>
              </div>
            )}

            <button
              onClick={addConstruct}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded-lg transition"
            >
              <Plus className="w-5 h-5 inline mr-2" />
              Add Construct
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">
            Defined Constructs ({model.constructs.length})
          </h3>

          {model.constructs.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Network className="w-12 h-12 mx-auto mb-2 text-gray-400" />
              <p>No constructs defined yet</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {model.constructs.map((construct) => (
                <div key={construct.id} className="p-4 border border-gray-200 rounded-lg">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-900">{construct.name}</h4>
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium mt-1 ${
                        construct.type === 'reflective'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {construct.type}
                      </span>
                    </div>
                    <button
                      onClick={() => removeConstruct(construct.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-sm text-gray-600">
                    <strong>Indicators:</strong> {construct.indicators.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Structural Paths</h3>

        {model.constructs.length < 2 ? (
          <div className="text-center py-8 text-gray-500">
            <GitBranch className="w-12 h-12 mx-auto mb-2 text-gray-400" />
            <p>Define at least 2 constructs to create structural paths</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">From</label>
                <select
                  id="pathFrom"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Select...</option>
                  {model.constructs.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">To</label>
                <select
                  id="pathTo"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Select...</option>
                  {model.constructs.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => {
                    const from = (document.getElementById('pathFrom') as HTMLSelectElement).value;
                    const to = (document.getElementById('pathTo') as HTMLSelectElement).value;
                    if (from && to && from !== to) {
                      addPath(from, to);
                    }
                  }}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 rounded-lg transition"
                >
                  Add Path
                </button>
              </div>
            </div>

            {model.paths.length > 0 && (
              <div className="mt-4">
                <h4 className="font-semibold text-gray-900 mb-2">Defined Paths ({model.paths.length})</h4>
                <div className="space-y-2">
                  {model.paths.map((path, idx) => {
                    const fromName = model.constructs.find(c => c.id === path.from)?.name;
                    const toName = model.constructs.find(c => c.id === path.to)?.name;
                    return (
                      <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <span className="font-medium">{fromName} → {toName}</span>
                        <button
                          onClick={() => removePath(path.from, path.to)}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-gradient-to-r from-blue-50 to-blue-100 rounded-xl p-6 border border-blue-200">
        <h3 className="font-bold text-gray-900 mb-2">Model Summary</h3>
        <div className="grid grid-cols-3 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-gray-600">Constructs</p>
            <p className="text-2xl font-bold text-blue-600">{model.constructs.length}</p>
          </div>
          <div>
            <p className="text-gray-600">Structural Paths</p>
            <p className="text-2xl font-bold text-blue-600">{model.paths.length}</p>
          </div>
          <div>
            <p className="text-gray-600">Total Indicators</p>
            <p className="text-2xl font-bold text-blue-600">
              {model.constructs.reduce((sum, c) => sum + c.indicators.length, 0)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderMeasurementModel = () => {
    if (!measurementResults) {
      return (
        <div className="text-center py-12">
          <Target className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">No measurement model results yet</p>
          <p className="text-gray-500 text-sm">Run the analysis to see measurement model assessment</p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Measurement Model Assessment</h2>
          <p className="text-gray-600">Reliability and validity of construct measures</p>
        </div>

        {Object.keys(measurementResults.reflective || {}).length > 0 && (
          <>
            <h3 className="text-xl font-bold text-gray-900">Reflective Constructs (Mode A)</h3>
            {Object.entries(measurementResults.reflective).map(([construct, data]: [string, any]) => (
              <div key={construct} className="bg-white rounded-xl border border-gray-200 p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">{construct}</h4>

                <div className="mb-6 overflow-x-auto">
                  <table className="w-full text-sm min-w-[360px]">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2">Indicator</th>
                        <th className="text-right py-2">Loading (λ)</th>
                        <th className="text-right py-2">t-value</th>
                        <th className="text-right py-2">p-value</th>
                        <th className="text-right py-2">Reliability (λ²)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.indicators.map((ind: any, idx: number) => (
                        <tr key={idx} className="border-b hover:bg-gray-50">
                          <td className="py-2">{ind.name}</td>
                          <td className={`text-right font-semibold ${
                            Math.abs(ind.loading) >= 0.708 ? 'text-green-600' :
                            Math.abs(ind.loading) >= 0.60 ? 'text-blue-600' :
                            'text-red-600'
                          }`}>
                            {ind.loading.toFixed(3)}
                          </td>
                          <td className="text-right">{ind.tValue.toFixed(3)}</td>
                          <td className="text-right">{ind.pValue.toFixed(4)}</td>
                          <td className="text-right">{ind.reliability.toFixed(3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    { label: "Cronbach's α", value: data.cronbachAlpha, threshold: 0.70 },
                    { label: 'Composite Reliability', value: data.compositeReliability, threshold: 0.70 },
                    { label: 'rho_A', value: data.rhoA, threshold: 0.70 },
                    { label: 'AVE', value: data.ave, threshold: 0.50 }
                  ].map(({ label, value, threshold }) => (
                    <div key={label} className="p-4 bg-gray-50 rounded-lg">
                      <p className="text-xs text-gray-600 mb-1">{label}</p>
                      <p className={`text-2xl font-bold ${
                        value >= threshold ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {value.toFixed(3)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {Object.keys(measurementResults.formative || {}).length > 0 && (
          <>
            <h3 className="text-xl font-bold text-gray-900 mt-6">Formative Constructs (Mode B)</h3>
            {Object.entries(measurementResults.formative).map(([construct, data]: [string, any]) => (
              <div key={construct} className="bg-white rounded-xl border border-gray-200 p-6">
                <h4 className="text-lg font-semibold text-gray-900 mb-4">{construct}</h4>

                <div className="mb-6 overflow-x-auto">
                  <table className="w-full text-sm min-w-[400px]">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2">Indicator</th>
                        <th className="text-right py-2">Weight (w)</th>
                        <th className="text-right py-2">Loading (λ)</th>
                        <th className="text-right py-2">t-value</th>
                        <th className="text-right py-2">p-value</th>
                        <th className="text-right py-2">VIF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.indicators.map((ind: any, idx: number) => (
                        <tr key={idx} className="border-b hover:bg-gray-50">
                          <td className="py-2">{ind.name}</td>
                          <td className={`text-right font-semibold ${
                            ind.pValue < 0.05 ? 'text-green-600' : 'text-gray-600'
                          }`}>
                            {ind.weight.toFixed(3)}
                          </td>
                          <td className="text-right">{ind.loading.toFixed(3)}</td>
                          <td className="text-right">{ind.tValue.toFixed(3)}</td>
                          <td className="text-right">{ind.pValue.toFixed(4)}</td>
                          <td className={`text-right ${
                            ind.vif < 3 ? 'text-green-600' :
                            ind.vif < 5 ? 'text-yellow-600' :
                            'text-red-600'
                          }`}>
                            {ind.vif.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-900">
                    <strong>Assessment:</strong> Formative indicators should have significant weights (p &lt; 0.05)
                    and VIF values &lt; 5 (ideally &lt; 3) to avoid multicollinearity.
                  </p>
                </div>
              </div>
            ))}
          </>
        )}

        {measurementResults.discriminantValidity && (
          <>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">Discriminant Validity - Fornell-Larcker Criterion</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2">Construct</th>
                      {measurementResults.discriminantValidity.constructNames.map((name: string) => (
                        <th key={name} className="text-center py-2">{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {measurementResults.discriminantValidity.fornellLarcker.map((row: number[], i: number) => (
                      <tr key={i} className="border-b hover:bg-gray-50">
                        <td className="py-2 font-medium">
                          {measurementResults.discriminantValidity.constructNames[i]}
                        </td>
                        {row.map((val: number, j: number) => {
                          const sqrtAVE = measurementResults.discriminantValidity.fornellLarcker[i][i];
                          const isValid = i === j || val < sqrtAVE;
                          return (
                            <td key={j} className={`text-center py-2 ${
                              i === j ? 'bg-blue-100 font-bold text-blue-900' :
                              isValid ? 'text-green-600 font-semibold' :
                              'text-red-600 font-bold'
                            }`}>
                              {val.toFixed(3)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-gray-600 mt-4">
                <strong>Criterion:</strong> Diagonal values (√AVE) should be greater than off-diagonal values (correlations)
              </p>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">Discriminant Validity - HTMT</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2">Construct</th>
                      {measurementResults.discriminantValidity.constructNames.map((name: string) => (
                        <th key={name} className="text-center py-2">{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {measurementResults.discriminantValidity.htmt.map((row: number[], i: number) => (
                      <tr key={i} className="border-b hover:bg-gray-50">
                        <td className="py-2 font-medium">
                          {measurementResults.discriminantValidity.constructNames[i]}
                        </td>
                        {row.map((val: number, j: number) => (
                          <td key={j} className={`text-center py-2 ${
                            i === j ? 'bg-gray-200 font-bold' :
                            val < 0.85 ? 'text-green-600 font-semibold' :
                            val < 0.90 ? 'text-blue-600 font-semibold' :
                            'text-red-600 font-bold'
                          }`}>
                            {val.toFixed(3)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-gray-600 mt-4">
                <strong>Criterion:</strong> HTMT values should be &lt; 0.85 (conservative) or &lt; 0.90 (liberal)
              </p>
            </div>

            {measurementResults.discriminantValidity.crossLoadings && (
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">Cross-Loadings</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-gray-200">
                        <th className="text-left py-2 pr-4">Indicator</th>
                        {measurementResults.discriminantValidity.crossLoadings.constructNames.map((name: string) => (
                          <th key={name} className="text-center py-2 px-2">{name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {measurementResults.discriminantValidity.crossLoadings.rows.map((row: any, i: number) => {
                        let maxIdx = 0, maxAbs = -1;
                        row.loadings.forEach((v: number, k: number) => { if (Math.abs(v) > maxAbs) { maxAbs = Math.abs(v); maxIdx = k; } });
                        return (
                          <tr key={i} className="border-b hover:bg-gray-50">
                            <td className="py-2 pr-4 font-medium whitespace-nowrap">
                              {row.satisfied
                                ? <span className="text-green-600 mr-1">✓</span>
                                : <span className="text-red-600 mr-1" title="Loads higher on another construct">⚠</span>}
                              {row.indicator}
                            </td>
                            {row.loadings.map((val: number, j: number) => (
                              <td key={j} className={`text-center py-2 px-2 ${
                                j === maxIdx ? 'bg-blue-50 font-bold text-blue-800' : 'text-gray-600'
                              }`}>
                                {val.toFixed(3)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-sm text-gray-600 mt-4">
                  <strong>Criterion (Chin, 1998):</strong> each indicator should load highest (bold) on its own construct. A ⚠ marks an indicator that loads higher on another construct — a discriminant-validity concern.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderStructuralModel = () => {
    if (!structuralResults) {
      return (
        <div className="text-center py-12">
          <GitBranch className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">No structural model results yet</p>
          <p className="text-gray-500 text-sm">Run the analysis to see structural model assessment</p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Structural Model Assessment</h2>
          <p className="text-gray-600">Path coefficients and model explanatory power</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Path Coefficients</h3>
          <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[480px]">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Path</th>
                <th className="text-right py-2">Coefficient (β)</th>
                <th className="text-right py-2">t-value</th>
                <th className="text-right py-2">p-value</th>
                <th className="text-right py-2">95% CI</th>
                <th className="text-center py-2">Sig.</th>
              </tr>
            </thead>
            <tbody>
              {structuralResults.paths.map((path: any, idx: number) => {
                const fromName = model.constructs.find(c => c.id === path.from)?.name;
                const toName = model.constructs.find(c => c.id === path.to)?.name;
                return (
                  <tr key={idx} className="border-b hover:bg-gray-50">
                    <td className="py-2 font-medium">{fromName} → {toName}</td>
                    <td className={`text-right font-bold ${
                      Math.abs(path.coefficient) >= 0.20 ? 'text-green-600' :
                      Math.abs(path.coefficient) >= 0.10 ? 'text-blue-600' :
                      'text-gray-600'
                    }`}>
                      {path.coefficient?.toFixed(3) || 'N/A'}
                    </td>
                    <td className="text-right">{path.tValue?.toFixed(3) || 'N/A'}</td>
                    <td className="text-right">{path.pValue?.toFixed(4) || 'N/A'}</td>
                    <td className="text-right">
                      {path.ci ? `[${path.ci[0].toFixed(3)}, ${path.ci[1].toFixed(3)}]` : 'N/A'}
                    </td>
                    <td className={`text-center font-bold ${
                      path.pValue < 0.001 ? 'text-green-600' :
                      path.pValue < 0.01 ? 'text-blue-600' :
                      path.pValue < 0.05 ? 'text-yellow-600' :
                      'text-gray-600'
                    }`}>
                      {path.pValue < 0.001 ? '***' :
                       path.pValue < 0.01 ? '**' :
                       path.pValue < 0.05 ? '*' : 'n.s.'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <p className="text-xs text-gray-600 mt-2">
            *** p &lt; 0.001, ** p &lt; 0.01, * p &lt; 0.05, n.s. = not significant
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Coefficient of Determination (R²)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(structuralResults.rSquared).map(([construct, r2]: [string, any]) => (
              <div key={construct} className="p-4 bg-gray-50 rounded-lg">
                <h4 className="font-semibold text-gray-900 mb-2">{construct}</h4>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600">R²</p>
                    <p className={`text-xl font-bold ${
                      r2 >= 0.67 ? 'text-green-600' :
                      r2 >= 0.33 ? 'text-blue-600' :
                      'text-yellow-600'
                    }`}>
                      {r2.toFixed(3)}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-600">Adj. R²</p>
                    <p className="text-xl font-bold text-gray-700">
                      {structuralResults.adjustedRSquared[construct]?.toFixed(3) || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-600">Q²</p>
                    <p className={`text-xl font-bold ${
                      structuralResults.qSquared[construct] > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {structuralResults.qSquared[construct]?.toFixed(3) || 'N/A'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Effect Sizes (f²)</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Path</th>
                <th className="text-right py-2">f²</th>
                <th className="text-center py-2">Effect Size</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(structuralResults.fSquared).map(([path, fSq]: [string, any]) => (
                <tr key={path} className="border-b hover:bg-gray-50">
                  <td className="py-2 font-medium">{path}</td>
                  <td className={`text-right font-bold ${
                    fSq >= 0.35 ? 'text-green-600' :
                    fSq >= 0.15 ? 'text-blue-600' :
                    fSq >= 0.02 ? 'text-yellow-600' :
                    'text-gray-600'
                  }`}>
                    {fSq.toFixed(3)}
                  </td>
                  <td className="text-center">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      fSq >= 0.35 ? 'bg-green-100 text-green-700' :
                      fSq >= 0.15 ? 'bg-blue-100 text-blue-700' :
                      fSq >= 0.02 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {fSq >= 0.35 ? 'Large' :
                       fSq >= 0.15 ? 'Medium' :
                       fSq >= 0.02 ? 'Small' :
                       'None'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-gray-600 mt-4">
            <strong>Guidelines:</strong> f² ≥ 0.35 (large), f² ≥ 0.15 (medium), f² ≥ 0.02 (small)
          </p>
        </div>

        {structuralResults.vif && Object.keys(structuralResults.vif).length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Structural Collinearity (Inner VIF)</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Predictor → Endogenous</th>
                  <th className="text-right py-2">VIF</th>
                  <th className="text-center py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(structuralResults.vif).map(([pair, vif]: [string, any]) => (
                  <tr key={pair} className="border-b hover:bg-gray-50">
                    <td className="py-2 font-medium">{pair}</td>
                    <td className={`text-right font-bold ${vif >= 5 ? 'text-red-600' : vif >= 3 ? 'text-yellow-600' : 'text-green-600'}`}>
                      {vif.toFixed(3)}
                    </td>
                    <td className="text-center">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${vif >= 5 ? 'bg-red-100 text-red-700' : vif >= 3 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>
                        {vif >= 5 ? 'Critical' : vif >= 3 ? 'Caution' : 'OK'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-gray-600 mt-4">
              <strong>Guidelines:</strong> VIF &lt; 3 ideal, &lt; 5 acceptable. ≥ 5 signals collinearity among predictors — consider removing or merging a construct.
            </p>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Global Fit Indices</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'SRMR', value: structuralResults.globalFit.srmr, good: structuralResults.globalFit.srmr < 0.08 },
              { label: 'NFI', value: structuralResults.globalFit.nfi, good: structuralResults.globalFit.nfi >= 0.90 },
              { label: 'd_ULS', value: structuralResults.globalFit.dULS, good: true },
              { label: 'd_G', value: structuralResults.globalFit.dG, good: true }
            ].map(({ label, value, good }) => (
              <div key={label} className="p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">{label}</p>
                <p className={`text-2xl font-bold ${good ? 'text-green-600' : 'text-red-600'}`}>
                  {value.toFixed(3)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderAdvancedAnalysis = () => {
    if (!advancedResults) {
      return (
        <div className="text-center py-12">
          <Zap className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">No advanced analysis results yet</p>
          <p className="text-gray-500 text-sm">Run the analysis to see predictive assessment</p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Advanced Analysis</h2>
          <p className="text-gray-600">Predictive relevance and model assessment</p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-4">PLSpredict Assessment</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Construct</th>
                <th className="text-right py-2">RMSE</th>
                <th className="text-right py-2">MAE</th>
                <th className="text-right py-2">Q²_predict</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(advancedResults.plsPredict.rmse).map(([construct, rmse]: [string, any]) => (
                <tr key={construct} className="border-b hover:bg-gray-50">
                  <td className="py-2 font-medium">{construct}</td>
                  <td className="text-right">{rmse.toFixed(3)}</td>
                  <td className="text-right">{advancedResults.plsPredict.mae[construct].toFixed(3)}</td>
                  <td className={`text-right font-semibold ${
                    advancedResults.plsPredict.qSquaredPredict[construct] > 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {advancedResults.plsPredict.qSquaredPredict[construct].toFixed(3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-gray-600 mt-4">
            <strong>Lower values</strong> of RMSE and MAE indicate better predictive performance.
            <strong> Q²_predict &gt; 0</strong> indicates predictive relevance.
          </p>
        </div>

        {advancedResults.mediation && advancedResults.mediation.specific.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-1">Mediation — Indirect Effects</h3>
            <p className="text-sm text-gray-600 mb-4">Bootstrap product-of-coefficients with {(settings.confidenceLevel * 100).toFixed(0)}% percentile CIs. An indirect effect is significant when its CI excludes 0.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Indirect path</th>
                    <th className="text-right py-2">Effect</th>
                    <th className="text-right py-2">t</th>
                    <th className="text-right py-2">p</th>
                    <th className="text-right py-2">CI (lower, upper)</th>
                    <th className="text-center py-2">Sig.</th>
                  </tr>
                </thead>
                <tbody>
                  {advancedResults.mediation.specific.map((m: any, i: number) => {
                    const sig = m.ci && (m.ci[0] > 0 || m.ci[1] < 0);
                    return (
                      <tr key={i} className="border-b hover:bg-gray-50">
                        <td className="py-2 font-medium">{m.via}</td>
                        <td className="text-right font-semibold">{m.estimate.toFixed(3)}</td>
                        <td className="text-right">{m.tValue.toFixed(2)}</td>
                        <td className="text-right">{m.pValue.toFixed(3)}</td>
                        <td className="text-right text-gray-600">[{m.ci[0].toFixed(3)}, {m.ci[1].toFixed(3)}]</td>
                        <td className="text-center">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${sig ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{sig ? 'Yes' : 'No'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {advancedResults.mediation.totalEffects.length > 0 && (
              <>
                <h4 className="font-semibold text-gray-800 mt-6 mb-2">Total effects (direct + indirect)</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2">From → To</th>
                        <th className="text-right py-2">Direct</th>
                        <th className="text-right py-2">Indirect</th>
                        <th className="text-right py-2">Total</th>
                        <th className="text-center py-2">Mediation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {advancedResults.mediation.totalEffects.map((t: any, i: number) => {
                        const fromN = model.constructs.find(c => c.id === t.from)?.name ?? t.from;
                        const toN = model.constructs.find(c => c.id === t.to)?.name ?? t.to;
                        const type = Math.abs(t.direct) < 0.05 ? 'Full (indirect-only)' : Math.abs(t.indirect) > 0.02 ? 'Partial' : 'Direct-dominant';
                        return (
                          <tr key={i} className="border-b hover:bg-gray-50">
                            <td className="py-2 font-medium">{fromN} → {toN}</td>
                            <td className="text-right">{t.direct.toFixed(3)}</td>
                            <td className="text-right">{t.indirect.toFixed(3)}</td>
                            <td className="text-right font-semibold">{t.total.toFixed(3)}</td>
                            <td className="text-center text-xs text-gray-600">{type}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {advancedResults.ipma && advancedResults.ipma.targets.length > 0 && (() => {
          const targetName = advancedResults.ipma.byTarget[ipmaTarget] ? ipmaTarget : advancedResults.ipma.targets[advancedResults.ipma.targets.length - 1];
          const ipma = advancedResults.ipma.byTarget[targetName];
          const maxImp = Math.max(0.0001, ...ipma.items.map((it: any) => Math.abs(it.importance)));
          return (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h3 className="text-xl font-bold text-gray-900">Importance-Performance Map (IPMA)</h3>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-600">Target:</span>
                  <select value={targetName} onChange={(e) => setIpmaTarget(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg">
                    {advancedResults.ipma.targets.map((t: string) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                Importance = total effect on <strong>{targetName}</strong>; Performance = construct score rescaled 0–100. Prioritise constructs that are high in importance but low in performance (top-left of the map).
              </p>
              {/* Scatter map */}
              <div className="relative border border-gray-200 rounded-lg bg-gray-50 mb-4" style={{ height: 300 }}>
                <div className="absolute left-2 top-1/2 -translate-y-1/2 -rotate-90 text-xs text-gray-500 origin-center whitespace-nowrap">Importance (total effect)</div>
                <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs text-gray-500">Performance (0–100)</div>
                {/* mean performance reference line */}
                {(() => {
                  const meanPerf = ipma.items.reduce((s: number, it: any) => s + it.performance, 0) / Math.max(1, ipma.items.length);
                  return <div className="absolute top-4 bottom-8 border-l border-dashed border-gray-300" style={{ left: `${8 + (meanPerf / 100) * 84}%` }} title={`Mean performance ${meanPerf.toFixed(1)}`} />;
                })()}
                {ipma.items.map((it: any, i: number) => (
                  <div key={i} className="absolute flex flex-col items-center" style={{
                    left: `${8 + (Math.max(0, Math.min(100, it.performance)) / 100) * 84}%`,
                    top: `${12 + (1 - Math.abs(it.importance) / maxImp) * 76}%`,
                    transform: 'translate(-50%, -50%)',
                  }}>
                    <div className="w-3 h-3 rounded-full bg-blue-600 ring-2 ring-white" />
                    <span className="text-xs text-gray-700 mt-0.5 whitespace-nowrap bg-white/70 px-1 rounded">{it.construct}</span>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-gray-200">
                      <th className="text-left py-2">Construct</th>
                      <th className="text-right py-2">Importance (total effect)</th>
                      <th className="text-right py-2">Performance (0–100)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipma.items.slice().sort((a: any, b: any) => Math.abs(b.importance) - Math.abs(a.importance)).map((it: any, i: number) => (
                      <tr key={i} className="border-b hover:bg-gray-50">
                        <td className="py-2 font-medium">{it.construct}</td>
                        <td className="text-right py-2">{it.importance.toFixed(3)}</td>
                        <td className="text-right py-2">{it.performance.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* Multi-Group Analysis + MICOM */}
        {(() => {
          const indicatorCols = new Set(model.constructs.flatMap(c => c.indicators));
          const groupCandidates = (currentDataset?.columns || []).filter((col: string) => !indicatorCols.has(col));
          return (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-1">Multi-Group Analysis (MGA) &amp; MICOM</h3>
              <p className="text-sm text-gray-600 mb-4">
                Compares the structural paths between two groups (permutation test, Chin &amp; Dibbern 2010) and checks measurement invariance across them (MICOM; Henseler, Ringle &amp; Sarstedt 2016). Establish MICOM before interpreting group path differences.
              </p>
              <div className="flex flex-wrap items-end gap-3 mb-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Grouping variable</label>
                  <select value={mgaGroupVar} onChange={(e) => setMgaGroupVar(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg min-w-[12rem]">
                    <option value="">Select a categorical variable…</option>
                    {groupCandidates.map((c: string) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <button onClick={runMGA} disabled={mgaRunning || !mgaGroupVar}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium disabled:opacity-50 hover:bg-blue-700">
                  {mgaRunning ? `Running… ${mgaProgress}%` : 'Run Multi-Group Analysis'}
                </button>
              </div>
              {mgaRunning && (
                <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
                  <div className="bg-blue-600 h-2 rounded-full transition-all" style={{ width: `${mgaProgress}%` }} />
                </div>
              )}
              {mgaError && <p className="text-sm text-red-600 mb-3">{mgaError}</p>}
              {mgaResults && (
                <div className="space-y-5">
                  {mgaResults.note && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">{mgaResults.note}</p>}
                  <p className="text-sm text-gray-600">
                    Comparing <strong>{mgaResults.group1}</strong> (n={mgaResults.n1}) vs <strong>{mgaResults.group2}</strong> (n={mgaResults.n2}) over {mgaResults.nPermutations} permutations.
                  </p>
                  <div>
                    <h4 className="font-semibold text-gray-800 mb-2">Path differences</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead><tr className="border-b-2 border-gray-200">
                          <th className="text-left py-2">Path</th>
                          <th className="text-right py-2">{mgaResults.group1}</th>
                          <th className="text-right py-2">{mgaResults.group2}</th>
                          <th className="text-right py-2">Diff</th>
                          <th className="text-right py-2">p-value</th>
                        </tr></thead>
                        <tbody>
                          {mgaResults.mga.map((m: any, i: number) => (
                            <tr key={i} className={`border-b ${m.pValue < 0.05 ? 'bg-amber-50' : ''}`}>
                              <td className="py-2 font-medium">
                                {(model.constructs.find(c => c.id === m.from)?.name || m.from)} → {(model.constructs.find(c => c.id === m.to)?.name || m.to)}
                              </td>
                              <td className="text-right py-2">{m.coefGroup1.toFixed(3)}</td>
                              <td className="text-right py-2">{m.coefGroup2.toFixed(3)}</td>
                              <td className="text-right py-2">{m.diff.toFixed(3)}</td>
                              <td className={`text-right py-2 font-medium ${m.pValue < 0.05 ? 'text-amber-700' : 'text-gray-500'}`}>{m.pValue.toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Highlighted rows (p &lt; 0.05) differ significantly between groups.</p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-gray-800 mb-2">MICOM — measurement invariance</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead><tr className="border-b-2 border-gray-200">
                          <th className="text-left py-2">Construct</th>
                          <th className="text-right py-2">c (comp. invariance)</th>
                          <th className="text-center py-2">Step 2</th>
                          <th className="text-center py-2">Equal mean</th>
                          <th className="text-center py-2">Equal variance</th>
                        </tr></thead>
                        <tbody>
                          {mgaResults.micom.map((m: any, i: number) => (
                            <tr key={i} className="border-b">
                              <td className="py-2 font-medium">{m.construct}</td>
                              <td className="text-right py-2">{m.c.toFixed(3)} <span className="text-gray-400">(≥{m.cQuantile5.toFixed(3)})</span></td>
                              <td className={`text-center py-2 ${m.compositionalInvariance ? 'text-green-600' : 'text-red-500'}`}>{m.compositionalInvariance ? '✓' : '✕'}</td>
                              <td className={`text-center py-2 ${m.meanEqual ? 'text-green-600' : 'text-red-500'}`}>{m.meanEqual ? '✓' : '✕'}</td>
                              <td className={`text-center py-2 ${m.varEqual ? 'text-green-600' : 'text-red-500'}`}>{m.varEqual ? '✓' : '✕'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Partial invariance (Step 2 ✓) lets you compare path coefficients; full invariance (all ✓) also lets you pool and compare latent means.
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl p-6 border border-blue-200">
          <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
            <Brain className="w-5 h-5 text-blue-600" />
            AI-Assisted Interpretation
          </h3>
          <div className="text-sm text-gray-700 space-y-2">
            <p>Based on your PLS-SEM results:</p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>Your measurement model shows {
                Object.values(measurementResults.reflective ?? {}).every((c: any) =>
                  c.compositeReliability >= 0.70 && c.ave >= 0.50
                ) ? 'excellent' : 'acceptable'
              } reliability and validity</li>
              <li>The structural model explains {
                (() => {
                  const vals = Object.values(structuralResults.rSquared ?? {});
                  return vals.length > 0
                    ? ((vals.reduce((sum: number, r2: any) => sum + r2, 0) / vals.length) * 100).toFixed(1)
                    : '0.0';
                })()
              }% of variance on average</li>
              <li>Predictive relevance is {
                Object.values(advancedResults?.plsPredict?.qSquaredPredict ?? {}).every((q: any) => q > 0)
                  ? 'confirmed' : 'mixed'
              } across endogenous constructs</li>
            </ul>
          </div>
        </div>
      </div>
    );
  };

  const renderDiagrams = () => {
    if (!measurementResults && !structuralResults) {
      return (
        <div className="text-center py-12">
          <ImageIcon className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No Analysis Results Available</h3>
          <p className="text-gray-600 mb-4">
            Run the PLS-SEM analysis first to generate path diagrams
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">PLS-SEM Path Diagrams</h2>
            <p className="text-gray-600 mt-1">
              Visual representation of measurement and structural models
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 min-w-0">
          <div className="bg-white rounded-lg border border-gray-200 p-6 min-w-0">
            <div className="flex items-center gap-2 mb-4">
              <Target className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">Measurement Model</h3>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Shows constructs, indicators, and outer loadings/weights
            </p>
            <PLSSEMDiagram
              model={model}
              measurementResults={measurementResults}
              structuralResults={structuralResults}
              diagramType="measurement"
            />
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6 min-w-0">
            <div className="flex items-center gap-2 mb-4">
              <GitBranch className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">Structural Model</h3>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Shows path coefficients, R² values, and significance levels
            </p>
            <PLSSEMDiagram
              model={model}
              measurementResults={measurementResults}
              structuralResults={structuralResults}
              diagramType="structural"
            />
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6 min-w-0">
            <div className="flex items-center gap-2 mb-4">
              <Network className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">Full Model</h3>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Complete PLS-SEM model with measurement and structural components.
              Use <b>Edit</b> to click and remove a non-significant path, indicator or construct, then <b>Re-run</b>.
            </p>
            <PLSSEMDiagram
              model={model}
              measurementResults={measurementResults}
              structuralResults={structuralResults}
              diagramType="full"
              onRemovePath={removePath}
              onRemoveConstruct={removeConstruct}
              onRemoveIndicator={removeIndicator}
              onRerun={runAnalysis}
              rerunning={loading}
              edited={modelEdited}
            />
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-semibold mb-1">Diagram Guidelines</p>
              <ul className="space-y-1 list-disc list-inside">
                <li>Blue ovals represent reflective constructs</li>
                <li>Yellow ovals represent formative constructs</li>
                <li>Rectangles represent indicator variables</li>
                <li>Arrow thickness indicates relationship strength</li>
                <li>Significance: * p &lt; 0.05, ** p &lt; 0.01, *** p &lt; 0.001</li>
                <li>Use zoom controls to adjust view</li>
                <li>Export diagrams as PNG or JPEG for publication</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderResults = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Results Summary & Export</h2>
        <p className="text-gray-600">Comprehensive overview and reporting options</p>
      </div>

      {!measurementResults || !structuralResults ? (
        <div className="text-center py-12">
          <FileText className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">No results to display</p>
          <p className="text-gray-500 text-sm">Run the analysis first to generate results</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-6 border border-blue-200">
              <h3 className="font-semibold text-gray-900 mb-2">Measurement Quality</h3>
              <div className="text-3xl font-bold text-blue-600">
                {Object.values(measurementResults.reflective).every((c: any) =>
                  c.compositeReliability >= 0.70 && c.ave >= 0.50
                ) ? '✓' : '⚠'}
              </div>
              <p className="text-sm text-gray-600 mt-2">
                {Object.values(measurementResults.reflective).every((c: any) =>
                  c.compositeReliability >= 0.70 && c.ave >= 0.50
                ) ? 'All constructs meet criteria' : 'Some constructs need review'}
              </p>
            </div>

            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-6 border border-green-200">
              <h3 className="font-semibold text-gray-900 mb-2">Model Explanatory Power</h3>
              <div className="text-3xl font-bold text-green-600">
                {(() => {
                  const r2Vals = Object.values(structuralResults.rSquared ?? {});
                  return r2Vals.length > 0
                    ? (r2Vals.reduce((sum: number, r2: any) => sum + r2, 0) / r2Vals.length * 100).toFixed(0)
                    : '0';
                })()}%
              </div>
              <p className="text-sm text-gray-600 mt-2">Average R² across endogenous constructs</p>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-6 border border-purple-200">
              <h3 className="font-semibold text-gray-900 mb-2">Predictive Relevance</h3>
              <div className="text-3xl font-bold text-purple-600">
                {advancedResults && Object.values(advancedResults.plsPredict.qSquaredPredict).every((q: any) => q > 0) ? '✓' : '⚠'}
              </div>
              <p className="text-sm text-gray-600 mt-2">
                {advancedResults && Object.values(advancedResults.plsPredict.qSquaredPredict).every((q: any) => q > 0)
                  ? 'Model has predictive power' : 'Limited predictive power'}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Export Results</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={() => handleExport('html')}
                className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 rounded-lg transition"
              >
                <Download className="w-5 h-5" />
                HTML Report
              </button>
              <button
                onClick={() => handleExport('csv')}
                className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium py-3 rounded-lg transition"
              >
                <Download className="w-5 h-5" />
                CSV Data
              </button>
              <button
                onClick={() => handleExport('json')}
                className="flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white font-medium py-3 rounded-lg transition"
              >
                <Download className="w-5 h-5" />
                JSON
              </button>
            </div>
            <p className="text-sm text-gray-500 mt-4">
              Export comprehensive reports with all measurement and structural model results,
              including tables, statistics, and interpretation guidelines.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Model Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Model Name</p>
                <p className="font-semibold">{modelName || 'Unnamed'}</p>
              </div>
              <div>
                <p className="text-gray-600">Constructs</p>
                <p className="font-semibold">{model.constructs.length}</p>
              </div>
              <div>
                <p className="text-gray-600">Paths</p>
                <p className="font-semibold">{model.paths.length}</p>
              </div>
              <div>
                <p className="text-gray-600">Bootstrap Samples</p>
                <p className="font-semibold">{settings.bootstrapSamples}</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Responsive header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">PLS-SEM Analysis</h1>
          <p className="text-gray-600 mt-1 text-sm sm:text-base">Partial Least Squares Structural Equation Modeling</p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button
            onClick={saveModel}
            disabled={!modelName}
            className="flex items-center gap-2 px-3 py-2 sm:px-4 bg-gray-600 hover:bg-gray-700 text-white text-sm rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">Save Model</span>
            <span className="sm:hidden">Save</span>
          </button>
          <button
            onClick={runAnalysis}
            disabled={loading || !selectedDataset || model.constructs.length < 2}
            className="flex items-center gap-2 px-3 py-2 sm:px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span className="hidden sm:inline">
                  {bootProgress > 0 && bootProgress < 100 ? `Bootstrapping ${bootProgress}%` : 'Analyzing…'}
                </span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span className="hidden sm:inline">Run Analysis</span>
                <span className="sm:hidden">Run</span>
              </>
            )}
          </button>
        </div>
      </div>

      {loading && bootProgress > 0 && bootProgress < 100 && (
        <div className="mt-2">
          <div className="h-1.5 w-full bg-blue-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 transition-all duration-150" style={{ width: `${bootProgress}%` }} />
          </div>
          <p className="text-xs text-gray-500 mt-1">Running {(settings.bootstrapSamples).toLocaleString()} bootstrap subsamples… {bootProgress}%</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-green-800">{success}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex border-b overflow-x-auto scrollbar-hide">
          {[
            { id: 'setup', label: 'Setup & Data', icon: Database },
            { id: 'model', label: 'Model Builder', icon: Network },
            { id: 'measurement', label: 'Measurement', icon: Target },
            { id: 'structural', label: 'Structural', icon: GitBranch },
            { id: 'advanced', label: 'Advanced', icon: Zap },
            { id: 'diagrams', label: 'Diagrams', icon: ImageIcon },
            { id: 'results', label: 'Results', icon: FileText }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`flex items-center gap-1.5 px-3 sm:px-5 py-3 text-sm font-medium transition border-b-2 whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-900'
                }`}
                title={tab.label}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="hidden md:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-6">
          {activeTab === 'setup' && renderSetupTab()}
          {activeTab === 'model' && renderModelBuilder()}
          {activeTab === 'measurement' && renderMeasurementModel()}
          {activeTab === 'structural' && renderStructuralModel()}
          {activeTab === 'advanced' && renderAdvancedAnalysis()}
          {activeTab === 'diagrams' && renderDiagrams()}
          {activeTab === 'results' && renderResults()}
        </div>
      </div>
    </div>
  );
}
