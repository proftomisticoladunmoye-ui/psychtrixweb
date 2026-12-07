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
      { image: '/guides/data-import-manual.png', afterStep: 4, caption: 'Entering data by hand: when pasting, keep “First row is variable names” ticked (3); then name it and click Save Dataset (4).',
        pins: [{ n: 3, x: 24, y: 90 }, { n: 4, x: 80, y: 8 }] },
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
      { text: 'Open “CTT Analysis” (sidebar) and choose your dataset.', why: 'Reliability is computed on the responses in one saved dataset, so point it at the right data first.' },
      { text: 'Set the reliability context (Research α ≥ .80, Clinical ≥ .90, or Exploratory ≥ .70).', why: 'The acceptable threshold depends on the stakes — a clinical decision needs a more reliable scale than early exploration.' },
      { text: 'Tick the items that belong to ONE scale only — never mix two different constructs.', why: 'Cronbach’s α assumes every item measures the same single thing; mixing constructs makes the number meaningless.', tip: 'Reverse-scored items must be recoded first, or they will deflate reliability.' },
      { text: 'Click “Run Classical Test Theory Analysis”.', why: 'This computes the reliability coefficients and item statistics for the selected scale.' },
      { text: 'Read the Reliability Coefficients: Cronbach’s α, McDonald’s ω, and split-half — report both α and ω.', why: 'ω rests on fewer assumptions than α, so reporting both gives a fuller, more honest picture of reliability.' },
    ],
    screens: [
      { image: '/guides/ctt-setup.png', afterStep: 1, caption: 'The CTT setup: choose your dataset (1), set the reliability context (2), tick one scale’s items (3), then run (4).',
        pins: [{ n: 1, x: 50, y: 30 }, { n: 2, x: 50, y: 46 }, { n: 3, x: 13, y: 71 }, { n: 4, x: 50, y: 90 }] },
      { image: '/guides/ctt.png', afterStep: 5, caption: 'After running: the reliability coefficients you report (5).',
        pins: [{ n: 5, x: 14, y: 33 }] },
    ],
  },
  'content-validity': {
    id: 'content-validity',
    title: 'Content Validity (CVR / CVI)',
    whenToUse: 'Use it BEFORE collecting data to confirm, with an expert panel, that your items actually cover the construct — nothing essential missing, nothing irrelevant.',
    prerequisites: 'A list of candidate items and a panel of subject-matter experts (at least 5).',
    steps: [
      { text: 'Open “Validity Analysis” → “Content Validity” tab.', why: 'Content validity is judged by experts before data collection, so it lives in the Validity Analysis workspace.' },
      { text: 'Choose a method: CVR (Lawshe) — essential/useful/not necessary — or CVI (Lynn) — relevance ratings.', why: 'CVR asks whether each item is essential; CVI rates how relevant it is — pick the one your field expects.' },
      { text: 'Click “Add Item” for each scale item.', why: 'Each candidate item is rated on its own, so enter them all before the panel scores them.' },
      { text: 'Add your experts (minimum 5; more is better) and record each expert’s rating for each item.', why: 'The index is an agreement statistic across experts — too few experts makes the cut-off unstable.' },
      { text: 'Read each item’s CVR against the critical value for your panel size — items that clear it have content validity.', why: 'The critical value adjusts for how many experts you have, so clearing it means the agreement is more than chance.', tip: 'Below the cut-off? Reword or drop the item, and report which items changed.' },
    ],
    screens: [
      { image: '/guides/content-validity.png', afterStep: 2, caption: 'Open the Content Validity tab (1), pick a method (2), then add each item (3).',
        pins: [{ n: 1, x: 13, y: 23 }, { n: 2, x: 29, y: 42 }, { n: 3, x: 89, y: 78 }] },
      { image: '/guides/content-validity-result.png', afterStep: 5, caption: 'Each expert’s ratings become per-item counts (4); read each item’s CVR and Status against the critical value (5).',
        pins: [{ n: 4, x: 33, y: 31 }, { n: 5, x: 76, y: 61 }] },
    ],
    reference: 'Lawshe (1975); Lynn (1986).',
  },
  'construct': {
    id: 'construct',
    title: 'Construct Validity (Exploratory Factor Analysis)',
    whenToUse: 'Use it to let the data reveal how many dimensions (factors) your items form and which items group together — ideal early in scale development.',
    prerequisites: 'A dataset with the scale items (aim for ~10 respondents per item, ≥ 100 overall).',
    steps: [
      { text: 'Open “Validity Analysis” → “Construct Validity” tab and choose your dataset.', why: 'EFA uncovers the structure hidden in your item responses, so it reads from a saved dataset.' },
      { text: 'Keep the recommended Extraction (Principal Axis Factoring) and Rotation (Promax).', why: 'Principal Axis recovers latent factors (not just components), and Promax lets correlated factors stay correlated — the realistic case in psychology.' },
      { text: 'Tick all the items you want to factor, then click “Run Exploratory Factor Analysis”.', why: 'EFA looks for the dimensions shared across exactly the items you select.' },
      { text: 'Check the data is factorable: KMO ≥ .60 and a significant Bartlett’s test.', why: 'KMO shows the items share enough common variance and Bartlett’s test confirms they’re correlated at all — if these fail, factoring isn’t justified.' },
      { text: 'Decide how many factors from the eigenvalues/scree plot, then read the loadings matrix to see which items load on which factor.', why: 'The number of factors is your call from the evidence; the loadings then tell you which items define each factor.', tip: 'EFA explores; confirm the structure on fresh data with CFA.' },
    ],
    screens: [
      { image: '/guides/efa-setup.png', afterStep: 1, caption: 'The EFA setup: choose your dataset (1), keep the recommended extraction and rotation (2), and tick all the items to factor (3), then run.',
        pins: [{ n: 1, x: 50, y: 25 }, { n: 2, x: 27, y: 84 }, { n: 3, x: 13, y: 49 }] },
      { image: '/guides/efa.png', afterStep: 4, caption: 'Factorability first — KMO and Bartlett (4) — then the factors extracted below (5).',
        pins: [{ n: 4, x: 18, y: 53 }, { n: 5, x: 14, y: 86 }] },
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
      { image: '/guides/cfa-setup.png', afterStep: 1, caption: 'The CFA setup: choose your dataset and keep First-Order CFA (1), add a factor for each construct (2), and assign its items (3).',
        pins: [{ n: 1, x: 50, y: 16 }, { n: 2, x: 94, y: 47 }, { n: 3, x: 18, y: 70 }] },
      { image: '/guides/cfa.png', afterStep: 5, caption: 'After running: the fitted model (4) and the Model Fit Summary you judge it by (5).',
        pins: [{ n: 4, x: 47, y: 42 }, { n: 5, x: 71, y: 27 }] },
    ],
  },
  'sem': {
    id: 'sem',
    title: 'Structural Equation Modeling (SEM)',
    whenToUse: 'Use it to test relationships BETWEEN latent factors — a whole theory at once, with measurement and structure estimated together.',
    prerequisites: 'A dataset with multiple items per factor.',
    steps: [
      { text: 'Open “Validity Analysis” → “SEM” tab and choose your dataset.', why: 'SEM estimates a whole model from your data, so start by pointing it at the dataset.' },
      { text: 'Use the Visual Builder (draw it) or Classic Builder (dropdowns). Define each latent variable and assign its indicators.', why: 'The measurement part says which items measure which factor — the foundation the structural paths rest on.' },
      { text: 'Add your structural path(s) between factors (e.g. Factor A → Factor B).', why: 'These arrows are your actual hypotheses about how the factors influence one another.' },
      { text: 'Click “Run Structural Equation Model”.', why: 'This estimates the measurement and structural parts together in a single model.' },
      { text: 'Read the model fit first, then the path coefficients (β, SE, z, p) for each hypothesis.', why: 'Coefficients only mean something if the model fits; a poorly-fitting model gives untrustworthy paths.', tip: 'If overall fit is poor, individual path coefficients aren’t trustworthy yet.' },
    ],
    screens: [
      { image: '/guides/sem.png', afterStep: 2, caption: 'Choose your dataset (1), then switch on the Visual Builder and define each factor (2).',
        pins: [{ n: 1, x: 50, y: 47 }, { n: 2, x: 84, y: 32 }] },
      { image: '/guides/sem-paths.png', afterStep: 4, caption: 'Add the structural path between your factors (3), then Run Structural Equation Model (4).',
        pins: [{ n: 3, x: 48, y: 20 }, { n: 4, x: 50, y: 90 }] },
      { image: '/guides/sem-result.png', afterStep: 5, caption: 'Read the overall model fit first (5) — χ²/df, CFI, TLI, RMSEA, SRMR — before trusting any path coefficient.',
        pins: [{ n: 5, x: 12, y: 42 }] },
    ],
  },
  'invariance': {
    id: 'invariance',
    title: 'Measurement Invariance',
    whenToUse: 'Use it to check that a scale means the same thing across groups (gender, culture, language) BEFORE comparing their scores.',
    prerequisites: 'A dataset that includes a grouping variable (a column identifying each person’s group).',
    steps: [
      { text: 'Open “Validity Analysis” → “Measurement Invariance” tab; choose a grouped dataset.', why: 'Invariance compares the measurement model across groups, so the data must carry a group column.' },
      { text: 'Click “Add Factor” and assign items to define the measurement model.', why: 'Invariance tests whether THIS measurement model behaves the same across groups, so you specify it first.' },
      { text: 'Select the grouping variable.', why: 'This column defines the groups whose measurement you’re comparing (e.g. male vs female).' },
      { text: 'Click “Run Measurement Invariance Test” — it fits configural → metric → scalar → strict.', why: 'Each step adds an equality constraint, testing progressively stronger forms of “the scale means the same thing”.' },
      { text: 'Read ΔCFI at each step: a drop > .01 means that level fails. Reaching scalar invariance licenses comparing group means.', why: 'Only once loadings and intercepts are equal (scalar) can a group difference in scores be read as real, not a measurement artefact.', tip: 'If a level fails on just one or two items, free those parameters for partial invariance.' },
    ],
    screens: [
      { image: '/guides/invariance-setup.png', afterStep: 1, caption: 'The invariance setup: choose a grouped dataset (1), add a factor and assign its items (2), and pick the grouping variable (3).',
        pins: [{ n: 1, x: 50, y: 18 }, { n: 2, x: 94, y: 55 }, { n: 3, x: 50, y: 31 }] },
      { image: '/guides/invariance.png', afterStep: 5, caption: 'Fit at each level (4) and the ΔCFI test that passes or fails it (5).',
        pins: [{ n: 4, x: 50, y: 22 }, { n: 5, x: 85, y: 67 }] },
    ],
  },
  'multigroup': {
    id: 'multigroup',
    title: 'Multi-Group SEM',
    whenToUse: 'Use it to test whether the structural relationships (paths between factors) differ across groups — i.e. moderation by group.',
    prerequisites: 'A grouped dataset; establish measurement invariance first.',
    steps: [
      { text: 'Open “Validity Analysis” → “Multi-group SEM” tab; choose a grouped dataset.', why: 'This compares structural paths across groups, so the data needs a grouping column.' },
      { text: 'Add latent variables and assign their indicators (as in SEM).', why: 'Each group’s structural model is built on the same measurement model, so define it once here.' },
      { text: 'Add the structural path(s) to compare, and choose the grouping variable.', why: 'These are the relationships you’re asking whether the groups differ on.' },
      { text: 'Click “Run Multi-Group SEM Analysis”.', why: 'This estimates the model in each group and tests the paths for group differences.' },
      { text: 'Read the Critical Ratio for each path: |CR| > 1.96 means the path differs significantly between groups.', why: 'A large critical ratio says the relationship is genuinely stronger in one group — i.e. group moderates it.', tip: 'Report the effect size, not just the p-value.' },
    ],
    screens: [
      { image: '/guides/multigroup.png', afterStep: 3, caption: 'Pick a grouped dataset (1), define the factors (2), and add the paths to compare (3).',
        pins: [{ n: 1, x: 50, y: 47 }, { n: 2, x: 89, y: 58 }, { n: 3, x: 91, y: 89 }] },
      { image: '/guides/multigroup-result.png', afterStep: 5, caption: 'After running (4), read each path’s Critical Ratio (5): |CR| > 1.96 means the path differs significantly between groups.',
        pins: [{ n: 4, x: 10, y: 12 }, { n: 5, x: 73, y: 52 }] },
    ],
  },
  'dif': {
    id: 'dif',
    title: 'Differential Item Functioning (DIF)',
    whenToUse: 'Use it to check individual items for bias: do two people with the SAME trait level but from different groups respond differently to an item?',
    prerequisites: 'A dataset with a grouping variable and at least 3 items.',
    steps: [
      { text: 'Open “Validity Analysis” → “DIF” tab and choose a grouped dataset.', why: 'DIF compares how two groups respond to each item, so the data must identify each person’s group.' },
      { text: 'Select the grouping variable (its two most frequent categories become reference and focal groups).', why: 'DIF is tested between two groups at a time — the reference and the focal group.' },
      { text: 'Pick a method: Score-based (Mantel–Haenszel / logistic) or IRT-based (2PL).', why: 'Score-based methods match people on total score; IRT-based match on the estimated trait — use what your field reports.' },
      { text: 'Select the items to test (use “Select all”) and click “Run DIF Analysis”.', why: 'Each item is checked for bias separately, after people are matched on ability.' },
      { text: 'Read each item’s DIF class: A = negligible, B = moderate, C = large. Revise B items; usually drop C items.', why: 'The class says how much an item favours one group at equal trait levels — large DIF biases the whole scale.' },
    ],
    screens: [
      { image: '/guides/dif-setup.png', afterStep: 1, caption: 'The DIF setup: choose a grouped dataset (1), pick the grouping variable (2) and a method (3), then tick the items and run.',
        pins: [{ n: 1, x: 28, y: 23 }, { n: 2, x: 74, y: 23 }, { n: 3, x: 29, y: 37 }] },
      { image: '/guides/dif.png', afterStep: 5, caption: 'Run the test (4), then read each item’s DIF class (5).',
        pins: [{ n: 4, x: 50, y: 19 }, { n: 5, x: 59, y: 50 }] },
    ],
    reference: 'Jodoin & Gierl (2001) ΔR² thresholds.',
  },
  'irt': {
    id: 'irt',
    title: 'Item Response Theory (IRT)',
    whenToUse: 'Use it to model each item’s difficulty and discrimination on the same scale as people — the basis for computerized adaptive testing.',
    prerequisites: 'A dataset with the items of one unidimensional scale.',
    steps: [
      { text: 'Open “IRT Analysis” → “IRT Calibration” and choose your dataset.', why: 'IRT estimates item and person parameters from the response data in a saved dataset.' },
      { text: 'Pick a model that matches your data: 1PL/2PL/3PL for right-wrong items; GRM or GPCM for ordered Likert items.', why: 'The model must fit the response format — a graded model (GRM/GPCM) for Likert answers, a binary model for correct/incorrect.' },
      { text: 'Select the items of ONE scale (IRT assumes they measure a single trait).', why: 'Standard IRT is unidimensional — mixing traits violates its core assumption and distorts every parameter.' },
      { text: 'Click “Run IRT Calibration”.', why: 'This places items and people on the same latent scale and estimates each item’s parameters.' },
      { text: 'Read the item parameters — discrimination (a), thresholds (b), and information — and the category response curves.', why: 'Discrimination shows how sharply an item separates people; thresholds show where on the trait it’s informative — the basis for adaptive testing.' },
    ],
    screens: [
      { image: '/guides/irt-setup.png', afterStep: 1, caption: 'The IRT setup: choose your dataset (1), pick a model that fits your data (2), tick one scale’s items (3), then run the calibration (4).',
        pins: [{ n: 1, x: 15, y: 33 }, { n: 2, x: 63, y: 33 }, { n: 3, x: 10, y: 55 }, { n: 4, x: 50, y: 92 }] },
      { image: '/guides/irt-curves.png', afterStep: 5, caption: 'Step 5: the item parameters and the category response curves.',
        pins: [{ n: 5, x: 50, y: 70 }] },
    ],
  },
  'adaptive': {
    id: 'adaptive',
    title: 'Computerized Adaptive Testing (CAT)',
    whenToUse: 'Use it to simulate an adaptive test that picks each item at the test-taker’s current level — a precise score in far fewer items.',
    prerequisites: 'Calibrated IRT item parameters (run an IRT calibration first).',
    steps: [
      { text: 'Open “Adaptive Testing” (sidebar) and choose your calibrated item bank / dataset.', why: 'CAT picks items using their IRT parameters, so it needs a bank you’ve already calibrated.' },
      { text: 'Set the item-selection rule (maximum information) and a stopping rule (target standard error or max items).', why: 'Selection decides which item to ask next; stopping decides when the score is precise enough to finish.' },
      { text: 'Run the adaptive simulation.', why: 'It walks a simulated test-taker through the bank, choosing each item at their current estimated level.' },
      { text: 'Review the resulting test length and measurement precision versus a fixed-length test.', why: 'The payoff of CAT is the same precision in far fewer items — this is where you see it.' },
    ],
    screens: [
      { image: '/guides/adaptive-setup.png', afterStep: 1, caption: 'The CAT home: open Item Bank to choose your calibrated bank (1), then Advanced Settings to set the selection and stopping rules (2).',
        pins: [{ n: 1, x: 16, y: 52 }, { n: 2, x: 85, y: 52 }] },
      { image: '/guides/adaptive.png', afterStep: 3, caption: 'The live CAT session (3): after each answer θ updates and the standard error — the measurement precision (4) — shrinks, with items used vs remaining as the test length.',
        pins: [{ n: 3, x: 5, y: 13 }, { n: 4, x: 73, y: 42 }] },
      { image: '/guides/adaptive-trajectory.png', afterStep: 4, caption: 'The ability estimate (θ) converging as each item is chosen at the test-taker’s current level — reaching target precision in far fewer items than a fixed-length test.' },
    ],
  },
  'path': {
    id: 'path',
    title: 'Path Analysis & Mediation',
    whenToUse: 'Use it for relationships among OBSERVED variables (direct measures / sum scores) — especially mediation: does X affect Y through a mediator M?',
    prerequisites: 'A dataset whose variables are single, directly-measured scores.',
    steps: [
      { text: 'Open “Path Analysis” (sidebar) and choose your dataset.', why: 'Path analysis works on observed scores, so start from the dataset holding them.' },
      { text: 'Use the Classic (Dropdowns) builder, or pick a Hayes template (e.g. Mediation Model 4).', why: 'A Hayes template wires up a standard mediation/moderation model for you, saving you from drawing every path by hand.' },
      { text: 'Add your paths: for mediation, X → M, M → Y, and the direct X → Y.', why: 'Mediation asks whether X reaches Y through M, so you need all three links to test it.' },
      { text: 'Click “Run Path Analysis”.', why: 'This estimates every path coefficient and the indirect effect at once.' },
      { text: 'Read the path coefficients: if X→M and M→Y are significant but the direct X→Y is not, you have full mediation (indirect = a × b).', why: 'That pattern means X’s effect on Y runs entirely through M — the hallmark of full mediation.', tip: 'Judge mediation on the indirect effect itself — ideally a bootstrap 95% CI excluding zero.' },
    ],
    screens: [
      { image: '/guides/path-config.png', afterStep: 1, caption: 'Open Path Analysis and pick your dataset (1).',
        pins: [{ n: 1, x: 52, y: 53 }] },
      { image: '/guides/path-setup.png', afterStep: 4, caption: 'In the Classic builder, pick a Hayes template — here Mediation Model 4 (2) — set the paths/mediator (3), then Run Path Analysis (4).',
        pins: [{ n: 2, x: 20, y: 28 }, { n: 3, x: 17, y: 76 }, { n: 4, x: 50, y: 88 }] },
      { image: '/guides/path.png', afterStep: 5, caption: 'Path coefficients (5): both indirect paths are significant (***) and the direct one isn’t (ns) — full mediation.',
        pins: [{ n: 5, x: 88, y: 68 }] },
    ],
  },
  'pls-sem': {
    id: 'pls-sem',
    title: 'PLS-SEM (Partial Least Squares SEM)',
    whenToUse: 'Use PLS-SEM when your goal is PREDICTION rather than theory testing, when the sample is small, when constructs are formative, or when the model is complex or the data non-normal. Prefer covariance-based SEM (the SEM tab) when confirming an established theory with good fit.',
    prerequisites: 'A dataset with the indicators of each construct.',
    steps: [
      { text: 'Open “PLS-SEM” (sidebar). On the Setup & Data tab, name your model and choose your dataset; the tabs across the top walk you through Model Builder → Measurement → Structural → Results.', why: 'PLS-SEM is a guided workflow — each tab is one stage, in order, from data to results.' },
      { text: 'Define each construct and assign its indicators (mark each construct reflective or formative).', why: 'Reflective vs formative changes how the construct is estimated and validated, so set it before estimating.' },
      { text: 'Draw the structural paths between constructs (your hypotheses).', why: 'These paths are the relationships PLS-SEM will estimate and (via bootstrap) test.' },
      { text: 'Run the PLS-SEM estimation.', why: 'This fits the measurement and structural models and prepares the quality metrics.' },
      { text: 'Assess the measurement model — outer loadings/weights, reliability (CR), convergent validity (AVE), discriminant validity (HTMT).', why: 'You can trust the structural results only once the constructs themselves measure well.' },
      { text: 'Then the structural model — path coefficients and their significance, and R² (variance explained) for each outcome construct. The Results tab summarises measurement quality, explanatory power (R²) and predictive relevance, and exports an HTML/CSV/JSON report.', why: 'PLS-SEM is about prediction, so R² and predictive relevance are the headline results.', tip: 'Report HTMT < .85 for discriminant validity and bootstrap the path significances.' },
    ],
    screens: [
      { image: '/guides/pls-sem.png', afterStep: 1, caption: 'On Setup & Data, name your model and pick your dataset; the tabs (1) lead through to Results.',
        pins: [{ n: 1, x: 22, y: 33 }] },
      { image: '/guides/pls-sem-builder.png', afterStep: 2, caption: 'In Model Builder, define each construct and assign its indicators, reflective or formative (2); Run Analysis is top-right (4).',
        pins: [{ n: 2, x: 57, y: 52 }, { n: 4, x: 90, y: 6 }] },
      { image: '/guides/pls-sem-paths.png', afterStep: 3, caption: 'Draw the structural paths between constructs — here Wellbeing → Anxiety (3).',
        pins: [{ n: 3, x: 50, y: 24 }] },
      { image: '/guides/pls-sem-measurement.png', afterStep: 5, caption: 'The Measurement tab (5): outer loadings, Cronbach’s α, Composite Reliability and AVE per construct.',
        pins: [{ n: 5, x: 38, y: 86 }] },
      { image: '/guides/pls-sem-result.png', afterStep: 6, caption: 'The Results tab (6): measurement quality, R² explanatory power, predictive relevance, and one-click export.',
        pins: [{ n: 6, x: 51, y: 60 }] },
    ],
    reference: 'Hair et al. (2017), PLS-SEM.',
  },
  'network': {
    id: 'network',
    title: 'Network Analysis',
    whenToUse: 'Use it to view a construct as a web of directly-connected variables, WITHOUT assuming a latent factor behind them — increasingly popular for symptoms, attitudes and personality.',
    prerequisites: 'A dataset with the variables/items to connect.',
    steps: [
      { text: 'Open “Network Analysis” (sidebar). Upload a CSV (or pick a saved dataset) — the first row should hold the variable names; the panel lists the network psychometrics features available.', why: 'The network is estimated directly from your variables, so it starts from raw item data.' },
      { text: 'Select the items/variables to include as nodes.', why: 'Each variable becomes a node, so choose exactly the set whose interconnections you want to see.' },
      { text: 'Estimate the network (e.g. a regularized partial-correlation network, EBICglasso).', why: 'Regularization keeps only the edges the data clearly support, so the graph isn’t a tangle of spurious links.' },
      { text: 'Run the analysis to draw the network graph — edges are the partial correlations between variables, nodes are coloured by community, and the summary cards report the node, edge and community counts and sparsity.', why: 'An edge means two variables are related even after accounting for all the others — a direct, not incidental, connection.' },
      { text: 'Read centrality (strength, closeness, betweenness) to find the most influential nodes, and check edge stability.', why: 'Central nodes are the ones that, if changed, move the rest of the network most — often the intervention targets.' },
    ],
    screens: [
      { image: '/guides/network.png', afterStep: 1, caption: 'Upload your CSV or pick a saved dataset (1).',
        pins: [{ n: 1, x: 50, y: 53 }] },
      { image: '/guides/network-setup.png', afterStep: 3, caption: 'Configure estimation: the chosen variables become the nodes (2), set the method, then Estimate Network (3).',
        pins: [{ n: 2, x: 8, y: 15 }, { n: 3, x: 50, y: 95 }] },
      { image: '/guides/network-result.png', afterStep: 4, caption: 'The estimated network (4): nodes coloured by community, edges are partial correlations, with the count/sparsity cards above.',
        pins: [{ n: 4, x: 40, y: 65 }] },
      { image: '/guides/network-centrality.png', afterStep: 5, caption: 'Centrality metrics (5): strength, closeness and betweenness per node — the most influential nodes to target.',
        pins: [{ n: 5, x: 24, y: 24 }] },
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
