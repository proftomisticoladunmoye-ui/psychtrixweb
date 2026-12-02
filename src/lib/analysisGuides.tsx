// Single source of truth for the step-by-step "how to run this analysis" guides.
// Rendered both in the Help section and in the in-context guide launcher
// (AnalysisGuideButton) that appears on every analysis screen.

export interface GuideStep {
  text: string;      // the action for this numbered step
  why?: string;      // the "what & why" — the reason / concept behind this step
  tip?: string;      // optional note / best-practice
  image?: string;    // optional plain screenshot served from /public/guides (legacy)
}

// A numbered badge pinned onto a screenshot. `n` matches the step number it
// points to; x/y are percentages of the image (0–100) for its centre.
export interface GuidePin { n: number; x: number; y: number }

// An annotated screenshot: the real screen with numbered badges pinned on the
// exact buttons/fields, so the picture matches the numbered steps.
export interface GuideScreen {
  image: string;        // screenshot served from /public/guides
  caption?: string;     // short caption under the image
  afterStep?: number;   // render inline right after this step number (1-based); omitted = at the end
  pins?: GuidePin[];    // numbered badges, matching step numbers
}

export interface AnalysisGuide {
  id: string;
  title: string;
  whenToUse: string;          // "Use this when…"
  prerequisites?: string;     // data / setup needed first
  steps: GuideStep[];         // numbered 1..n in order
  screens?: GuideScreen[];    // annotated screenshots (numbered badges match the steps)
  reference?: string;         // key citation / method note
}

export const GUIDES: Record<string, AnalysisGuide> = {
  'data-import': {
    id: 'data-import',
    title: 'Importing your data',
    whenToUse: 'Always first — every analysis reads from a dataset. Bring a questionnaire or test dataset into PsychtrixWeb, with respondents in rows and items in columns.',
    prerequisites: 'A data file where each row is a respondent and each column is an item/variable, coded as numbers.',
    steps: [
      { text: 'Open “Data Import” from the sidebar.', why: 'This is the home for your data — every analysis tool picks up whatever you load here.' },
      { text: 'Upload a file with “Select CSV File”, or click “Enter Data Manually” to type or paste.', why: 'CSV/Excel is quickest for data you already have; manual entry suits a small dataset you’re keying in by hand.' },
      { text: 'If you paste data, keep “First row is variable names” ticked.', why: 'Otherwise your header row (the item names) is read as if it were a respondent, shifting every value.' },
      { text: 'Give the dataset a clear name and click “Save Dataset”.', why: 'The name is how you’ll recognise this data in every analysis, so make it specific.', tip: 'Use numbers for responses (e.g. 1–5), clear column names, and one consistent missing-value code.' },
      { text: 'Your saved dataset appears under “Your Datasets”, ready for every tool.', why: 'CTT, validity, IRT, SEM and the rest all read from this same list.' },
    ],
    screens: [
      { image: '/guides/data-import.png', caption: 'The badges mark where steps 1, 2 and 5 happen on the Data Import screen.',
        pins: [{ n: 1, x: 2.5, y: 22 }, { n: 2, x: 52, y: 50 }, { n: 5, x: 12, y: 63 }] },
    ],
  },
  'ctt': {
    id: 'ctt',
    title: 'Reliability (CTT Analysis)',
    whenToUse: 'Use it to check the internal consistency — the reliability — of a scale: do the items “hang together” and measure consistently? Report it for any scale before trusting its scores.',
    prerequisites: 'An imported dataset containing the items of one scale.',
    steps: [
      { text: 'Open “CTT Analysis” (sidebar) and choose your dataset.' },
      { text: 'Set the reliability context (Research α ≥ .80, Clinical ≥ .90, or Exploratory ≥ .70).' },
      { text: 'Tick the items that belong to ONE scale only — never mix two different constructs.', tip: 'Reverse-scored items must be recoded first, or they will deflate reliability.' },
      { text: 'Click “Run Classical Test Theory Analysis”.' },
      { text: 'Read the Reliability Coefficients: Cronbach’s α, McDonald’s ω, and split-half — report both α and ω.', image: '/guides/ctt.png' },
    ],
  },
  'content-validity': {
    id: 'content-validity',
    title: 'Content Validity (CVR / CVI)',
    whenToUse: 'Use it BEFORE collecting data to confirm, with an expert panel, that your items actually cover the construct — nothing essential missing, nothing irrelevant.',
    prerequisites: 'A list of candidate items and a panel of subject-matter experts (at least 5).',
    steps: [
      { text: 'Open “Validity Analysis” → “Content Validity” tab.' },
      { text: 'Choose a method: CVR (Lawshe) — essential/useful/not necessary — or CVI (Lynn) — relevance ratings.', image: '/guides/content-validity.png' },
      { text: 'Click “Add Item” for each scale item.' },
      { text: 'Add your experts (minimum 5; more is better) and record each expert’s rating for each item.' },
      { text: 'Read each item’s CVR against the critical value for your panel size — items that clear it have content validity.', tip: 'Below the cut-off? Reword or drop the item, and report which items changed.' },
    ],
    reference: 'Lawshe (1975); Lynn (1986).',
  },
  'construct': {
    id: 'construct',
    title: 'Construct Validity (Exploratory Factor Analysis)',
    whenToUse: 'Use it to let the data reveal how many dimensions (factors) your items form and which items group together — ideal early in scale development.',
    prerequisites: 'A dataset with the scale items (aim for ~10 respondents per item, ≥ 100 overall).',
    steps: [
      { text: 'Open “Validity Analysis” → “Construct Validity” tab and choose your dataset.' },
      { text: 'Keep the recommended Extraction (Principal Axis Factoring) and Rotation (Promax).' },
      { text: 'Tick all the items you want to factor, then click “Run Exploratory Factor Analysis”.' },
      { text: 'Check the data is factorable: KMO ≥ .60 and a significant Bartlett’s test.', image: '/guides/efa.png' },
      { text: 'Decide how many factors from the eigenvalues/scree plot, then read the loadings matrix to see which items load on which factor.', tip: 'EFA explores; confirm the structure on fresh data with CFA.' },
    ],
  },
  'cfa': {
    id: 'cfa',
    title: 'Confirmatory Factor Analysis (CFA)',
    whenToUse: 'Use it to TEST a hypothesized factor structure — you specify which items load on which factors, and fit indices judge whether the model holds.',
    prerequisites: 'A dataset and a theory about which items measure which factor.',
    steps: [
      { text: 'Open “Validity Analysis” → “CFA” tab, choose your dataset and keep “First-Order CFA”.', why: 'CFA tests a structure you already believe in, so you tell it the factors rather than letting the data find them.' },
      { text: 'Click “Add Factor” for each construct and give it a name.', why: 'Each latent factor is one thing your scale measures (e.g. Wellbeing, Anxiety).' },
      { text: 'Assign the right items to each factor using its “Add item” menu.', why: 'This is your hypothesis: which questions are meant to measure which factor.' },
      { text: 'Click “Run Confirmatory Factor Analysis” — the model is drawn as a path diagram.', why: 'The diagram shows each factor, its items and the estimated loadings, so you can see the fitted model.' },
      { text: 'Judge fit across ALL indices, then check the loadings are significant.', why: 'Good fit (CFI/TLI ≥ .95, RMSEA ≤ .08, SRMR ≤ .08) means your hypothesised structure reproduces the data well.', tip: 'Report every index honestly — don’t hide a weak one.' },
    ],
    screens: [
      { image: '/guides/cfa.png', caption: 'After running: the fitted model (4) and the Model Fit Summary you judge it by (5).',
        pins: [{ n: 4, x: 47, y: 42 }, { n: 5, x: 71, y: 27 }] },
    ],
  },
  'sem': {
    id: 'sem',
    title: 'Structural Equation Modeling (SEM)',
    whenToUse: 'Use it to test relationships BETWEEN latent factors — a whole theory at once, with measurement and structure estimated together.',
    prerequisites: 'A dataset with multiple items per factor.',
    steps: [
      { text: 'Open “Validity Analysis” → “SEM” tab and choose your dataset.' },
      { text: 'Use the Visual Builder (draw it) or Classic Builder (dropdowns). Define each latent variable and assign its indicators.', image: '/guides/sem.png' },
      { text: 'Add your structural path(s) between factors (e.g. Factor A → Factor B).' },
      { text: 'Click “Run Structural Equation Model”.' },
      { text: 'Read the model fit first, then the path coefficients (β, SE, z, p) for each hypothesis.', tip: 'If overall fit is poor, individual path coefficients aren’t trustworthy yet.' },
    ],
  },
  'invariance': {
    id: 'invariance',
    title: 'Measurement Invariance',
    whenToUse: 'Use it to check that a scale means the same thing across groups (gender, culture, language) BEFORE comparing their scores.',
    prerequisites: 'A dataset that includes a grouping variable (a column identifying each person’s group).',
    steps: [
      { text: 'Open “Validity Analysis” → “Measurement Invariance” tab; choose a grouped dataset.' },
      { text: 'Click “Add Factor” and assign items to define the measurement model.' },
      { text: 'Select the grouping variable.' },
      { text: 'Click “Run Measurement Invariance Test” — it fits configural → metric → scalar → strict.', image: '/guides/invariance.png' },
      { text: 'Read ΔCFI at each step: a drop > .01 means that level fails. Reaching scalar invariance licenses comparing group means.', tip: 'If a level fails on just one or two items, free those parameters for partial invariance.' },
    ],
  },
  'multigroup': {
    id: 'multigroup',
    title: 'Multi-Group SEM',
    whenToUse: 'Use it to test whether the structural relationships (paths between factors) differ across groups — i.e. moderation by group.',
    prerequisites: 'A grouped dataset; establish measurement invariance first.',
    steps: [
      { text: 'Open “Validity Analysis” → “Multi-group SEM” tab; choose a grouped dataset.', image: '/guides/multigroup.png' },
      { text: 'Add latent variables and assign their indicators (as in SEM).' },
      { text: 'Add the structural path(s) to compare, and choose the grouping variable.' },
      { text: 'Click “Run Multi-Group SEM Analysis”.' },
      { text: 'Read the Critical Ratio for each path: |CR| > 1.96 means the path differs significantly between groups.', tip: 'Report the effect size, not just the p-value.' },
    ],
  },
  'dif': {
    id: 'dif',
    title: 'Differential Item Functioning (DIF)',
    whenToUse: 'Use it to check individual items for bias: do two people with the SAME trait level but from different groups respond differently to an item?',
    prerequisites: 'A dataset with a grouping variable and at least 3 items.',
    steps: [
      { text: 'Open “Validity Analysis” → “DIF” tab and choose a grouped dataset.' },
      { text: 'Select the grouping variable (its two most frequent categories become reference and focal groups).' },
      { text: 'Pick a method: Score-based (Mantel–Haenszel / logistic) or IRT-based (2PL).' },
      { text: 'Select the items to test (use “Select all”) and click “Run DIF Analysis”.' },
      { text: 'Read each item’s DIF class: A = negligible, B = moderate, C = large. Revise B items; usually drop C items.', image: '/guides/dif.png' },
    ],
    reference: 'Jodoin & Gierl (2001) ΔR² thresholds.',
  },
  'irt': {
    id: 'irt',
    title: 'Item Response Theory (IRT)',
    whenToUse: 'Use it to model each item’s difficulty and discrimination on the same scale as people — the basis for computerized adaptive testing.',
    prerequisites: 'A dataset with the items of one unidimensional scale.',
    steps: [
      { text: 'Open “IRT Analysis” → “IRT Calibration” and choose your dataset.' },
      { text: 'Pick a model that matches your data: 1PL/2PL/3PL for right-wrong items; GRM or GPCM for ordered Likert items.' },
      { text: 'Select the items of ONE scale (IRT assumes they measure a single trait).' },
      { text: 'Click “Run IRT Calibration”.', image: '/guides/irt.png' },
      { text: 'Read the item parameters — discrimination (a), thresholds (b), and information — and the category response curves.', image: '/guides/irt-curves.png' },
    ],
  },
  'adaptive': {
    id: 'adaptive',
    title: 'Computerized Adaptive Testing (CAT)',
    whenToUse: 'Use it to simulate an adaptive test that picks each item at the test-taker’s current level — a precise score in far fewer items.',
    prerequisites: 'Calibrated IRT item parameters (run an IRT calibration first).',
    steps: [
      { text: 'Open “Adaptive Testing” (sidebar) and choose your calibrated item bank / dataset.' },
      { text: 'Set the item-selection rule (maximum information) and a stopping rule (target standard error or max items).' },
      { text: 'Run the adaptive simulation.' },
      { text: 'Review the resulting test length and measurement precision versus a fixed-length test.' },
    ],
  },
  'path': {
    id: 'path',
    title: 'Path Analysis & Mediation',
    whenToUse: 'Use it for relationships among OBSERVED variables (direct measures / sum scores) — especially mediation: does X affect Y through a mediator M?',
    prerequisites: 'A dataset whose variables are single, directly-measured scores.',
    steps: [
      { text: 'Open “Path Analysis” (sidebar) and choose your dataset.', image: '/guides/path-config.png' },
      { text: 'Use the Classic (Dropdowns) builder, or pick a Hayes template (e.g. Mediation Model 4).' },
      { text: 'Add your paths: for mediation, X → M, M → Y, and the direct X → Y.' },
      { text: 'Click “Run Path Analysis”.' },
      { text: 'Read the path coefficients: if X→M and M→Y are significant but the direct X→Y is not, you have full mediation (indirect = a × b).', image: '/guides/path.png', tip: 'Judge mediation on the indirect effect itself — ideally a bootstrap 95% CI excluding zero.' },
    ],
  },
  'pls-sem': {
    id: 'pls-sem',
    title: 'PLS-SEM (Partial Least Squares SEM)',
    whenToUse: 'Use PLS-SEM when your goal is PREDICTION rather than theory testing, when the sample is small, when constructs are formative, or when the model is complex or the data non-normal. Prefer covariance-based SEM (the SEM tab) when confirming an established theory with good fit.',
    prerequisites: 'A dataset with the indicators of each construct.',
    steps: [
      { text: 'Open “PLS-SEM” (sidebar). On the Setup & Data tab, name your model and choose your dataset; the tabs across the top walk you through Model Builder → Measurement → Structural → Results.', image: '/guides/pls-sem.png' },
      { text: 'Define each construct and assign its indicators (mark each construct reflective or formative).' },
      { text: 'Draw the structural paths between constructs (your hypotheses).' },
      { text: 'Run the PLS-SEM estimation.' },
      { text: 'Assess the measurement model — outer loadings/weights, reliability (CR), convergent validity (AVE), discriminant validity (HTMT).' },
      { text: 'Then the structural model — path coefficients and their significance, and R² (variance explained) for each outcome construct. The Results tab summarises measurement quality, explanatory power (R²) and predictive relevance, and exports an HTML/CSV/JSON report.', tip: 'Report HTMT < .85 for discriminant validity and bootstrap the path significances.', image: '/guides/pls-sem-result.png' },
    ],
    reference: 'Hair et al. (2017), PLS-SEM.',
  },
  'network': {
    id: 'network',
    title: 'Network Analysis',
    whenToUse: 'Use it to view a construct as a web of directly-connected variables, WITHOUT assuming a latent factor behind them — increasingly popular for symptoms, attitudes and personality.',
    prerequisites: 'A dataset with the variables/items to connect.',
    steps: [
      { text: 'Open “Network Analysis” (sidebar). Upload a CSV (or pick a saved dataset) — the first row should hold the variable names; the panel lists the network psychometrics features available.', image: '/guides/network.png' },
      { text: 'Select the items/variables to include as nodes.' },
      { text: 'Estimate the network (e.g. a regularized partial-correlation network, EBICglasso).' },
      { text: 'Run the analysis to draw the network graph — edges are the partial correlations between variables, nodes are coloured by community, and the summary cards report the node, edge and community counts and sparsity.', image: '/guides/network-result.png' },
      { text: 'Read centrality (strength, closeness, betweenness) to find the most influential nodes, and check edge stability.' },
    ],
    reference: 'Epskamp et al., qgraph / bootnet.',
  },
};

// Which guide(s) each app view maps to (for the contextual launcher). A view
// with several tabs (Validity Analysis) maps to several guides.
export const VIEW_GUIDES: Record<string, string[]> = {
  'data-import': ['data-import'],
  'ctt-analysis': ['ctt'],
  'validity-analysis': ['content-validity', 'construct', 'cfa', 'sem', 'invariance', 'multigroup', 'dif'],
  'irt-analysis': ['irt'],
  'adaptive-testing': ['adaptive'],
  'path-analysis': ['path'],
  'pls-sem': ['pls-sem'],
  'network-analysis': ['network'],
};
