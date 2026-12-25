// Public, server-rendered Help / documentation pages. Crawlable HTML (no React
// bundle), mounted before the SPA fallback — the same approach that makes
// Research Notes indexable. Provides a hub (/help), per-topic pages
// (/help/<slug>) and a dynamic sitemap (/sitemap-help.xml).
const SUPPORT_EMAIL = 'support@psychtrixweb.online';

// Minimal HTML escaper (kept local so these static docs pages have no
// dependency on the Research Notes render chain).
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  return `${proto}://${req.headers.host}`;
}

// ---- documentation content -------------------------------------------------
// Each topic renders one crawlable page. Keep copy accurate and defensible.
const TOPICS = [
  {
    slug: 'getting-started',
    title: 'Getting started with PsychtrixWeb',
    blurb: 'Create an account, open a workspace and run your first analysis in the browser.',
    keywords: ['psychometric analysis getting started', 'online psychometrics tutorial', 'free SEM software guide'],
    sections: [
      { h: 'What PsychtrixWeb is', p: [
        'PsychtrixWeb is a browser-based workspace for psychometric and measurement research. It brings reliability analysis, item response theory, factor analysis, structural equation modelling (SEM), PLS-SEM, path analysis, validity testing and more into one connected workflow — with no installation and no coding required.',
      ] },
      { h: 'Your first analysis in four steps', p: [
        '1. Create a free account and open the dashboard. 2. Import your data as a CSV file and tell the app which columns are items and which identify groups. 3. Choose a method (for example, CTT reliability or a CFA model) and set its options. 4. Run the analysis and read the results, model fit and diagnostics, then export APA-ready tables and figures.',
      ] },
      { h: 'Working offline', p: [
        'Once you have signed in, the app continues to work offline for analysis. Your first sign-in needs a connection; after that your session is cached on your device.',
      ] },
    ],
  },
  {
    slug: 'data-import',
    title: 'Importing your data (CSV)',
    blurb: 'Prepare and upload a tidy CSV, label items and groups, and handle missing values.',
    keywords: ['import CSV psychometrics', 'prepare data for factor analysis', 'missing data handling'],
    sections: [
      { h: 'Prepare a tidy file', p: [
        'Arrange your data so that each row is a respondent and each column is a variable (an item, a scale score, a demographic or a grouping variable). Put short, unique names in the first row. Keep item responses numeric where possible.',
      ] },
      { h: 'Missing values', p: [
        'Blank cells are treated as missing. Most analyses offer listwise deletion or simple imputation; the right choice depends on how much data is missing and whether it is missing at random. For multi-group analysis, keep your grouping column as text or codes — it is never treated as a missing numeric value.',
      ] },
      { h: 'Variable metadata', p: [
        'You can record variable labels, value labels and measurement levels (SPSS-style) so your output is easier to read and share.',
      ] },
    ],
  },
  {
    slug: 'reliability-ctt',
    title: 'Reliability & classical test theory (CTT)',
    blurb: "Cronbach's alpha, McDonald's omega, item-total statistics and split-half reliability.",
    keywords: ['Cronbach alpha online', 'McDonald omega', 'reliability analysis free', 'classical test theory'],
    sections: [
      { h: 'What CTT tells you', p: [
        'Classical test theory evaluates how consistently a set of items measures a construct. It reports internal-consistency reliability and item-level quality so you can refine a scale before deeper modelling.',
      ] },
      { h: 'Key statistics', p: [
        "PsychtrixWeb reports Cronbach's alpha and McDonald's omega, corrected item-total correlations, and \"alpha if item deleted\" so you can spot items that weaken a scale. As a rough guide, alpha and omega around .70 or higher are often considered acceptable for research use, but interpret them alongside the number of items and the construct's breadth.",
      ] },
      { h: 'How to run it', p: [
        'Import your data, open the CTT Analysis tool, select the items that belong to a scale, and run. Review the reliability coefficients and the item table, then revise the item set if needed.',
      ] },
    ],
  },
  {
    slug: 'item-response-theory',
    title: 'Item response theory (IRT)',
    blurb: 'Fit 1PL–4PL and graded-response models; read ICCs, item information and test information.',
    keywords: ['item response theory online', 'IRT 2PL 3PL free', 'item characteristic curve', 'graded response model'],
    sections: [
      { h: 'What IRT models', p: [
        'Item response theory models the relationship between a person\u2019s latent trait (ability or attitude, denoted \u03b8) and the probability of each item response. It supports item-level precision, test information and adaptive testing.',
      ] },
      { h: 'Models available', p: [
        'PsychtrixWeb fits dichotomous models (1PL/Rasch, 2PL, 3PL and 4PL) and the graded response model for ordered polytomous items. You get item parameters (difficulty, discrimination, guessing where relevant), item characteristic curves (ICCs) and item/test information functions.',
      ] },
      { h: 'Reading the output', p: [
        'Use ICCs to see how each item discriminates across the trait range, and the test information function to see where your test measures most precisely. Model-fit indices help you compare competing IRT models.',
      ] },
    ],
  },
  {
    slug: 'factor-analysis',
    title: 'Exploratory & confirmatory factor analysis (EFA/CFA)',
    blurb: 'Explore structure with EFA, then confirm it with CFA and publication-ready path diagrams.',
    keywords: ['confirmatory factor analysis online', 'EFA CFA free', 'factor loadings', 'model fit CFI RMSEA'],
    sections: [
      { h: 'EFA vs CFA', p: [
        'Exploratory factor analysis (EFA) helps you discover how many factors underlie a set of items and which items load where. Confirmatory factor analysis (CFA) tests a factor structure you specify in advance, with formal model-fit evidence.',
      ] },
      { h: 'Model fit', p: [
        'CFA reports chi-square plus approximate-fit indices such as CFI, TLI, RMSEA and SRMR. Commonly cited rules of thumb (for example CFI/TLI \u2265 .95, RMSEA \u2264 .06, SRMR \u2264 .08) are guidelines, not hard cut-offs; interpret them together and in light of your model and sample.',
      ] },
      { h: 'Diagrams', p: [
        'PsychtrixWeb draws path diagrams of your measurement model with standardized loadings, suitable for a manuscript.',
      ] },
    ],
  },
  {
    slug: 'structural-equation-modeling',
    title: 'Structural equation modeling (SEM)',
    blurb: 'Specify latent variables and structural paths, estimate the model and test indirect effects.',
    keywords: ['structural equation modeling free', 'SEM online', 'latent variable model', 'indirect effects bootstrap'],
    sections: [
      { h: 'What SEM does', p: [
        'SEM combines a measurement model (latent variables and their indicators) with a structural model (directional relationships among the latent variables). It lets you test theory-driven models of how constructs relate.',
      ] },
      { h: 'Estimation and effects', p: [
        'You can estimate standardized path coefficients, test direct and indirect (mediated) effects, and report overall model fit. Bootstrapping is available for inference on indirect effects.',
      ] },
      { h: 'Building a model', p: [
        'Use the visual builder to add constructs, assign indicators and draw structural paths, then run. The specification serializes to a real estimator behind the scenes.',
      ] },
    ],
  },
  {
    slug: 'pls-sem',
    title: 'Partial least squares SEM (PLS-SEM)',
    blurb: 'Variance-based SEM with bootstrapping, blindfolding, IPMA and multi-group analysis.',
    keywords: ['PLS-SEM online free', 'partial least squares SEM', 'HTMT discriminant validity', 'IPMA multigroup analysis'],
    sections: [
      { h: 'When to use PLS-SEM', p: [
        'PLS-SEM is a variance-based approach well suited to prediction-oriented and exploratory research, complex models, and formatively measured constructs. It complements covariance-based SEM rather than replacing it.',
      ] },
      { h: 'Assessment', p: [
        'PsychtrixWeb reports measurement-model quality (loadings, composite reliability, AVE), discriminant validity via HTMT and cross-loadings, path coefficients with bootstrapped confidence intervals, and predictive relevance. Advanced options include importance-performance map analysis (IPMA) and multi-group analysis (MGA) with MICOM invariance checks.',
      ] },
      { h: 'How to run it', p: [
        'Define constructs and indicators, draw the structural paths, choose a weighting scheme, then run the algorithm and bootstrap for inference.',
      ] },
    ],
  },
  {
    slug: 'path-analysis',
    title: 'Path analysis, mediation & moderation',
    blurb: 'Test mediation, moderation, serial and parallel models with conditional indirect effects.',
    keywords: ['path analysis online', 'mediation analysis free', 'moderated mediation Hayes', 'serial mediation'],
    sections: [
      { h: 'Observed-variable models', p: [
        'Path analysis tests directional relationships among observed (measured) variables. It is the natural home for mediation and moderation questions.',
      ] },
      { h: 'Models supported', p: [
        'You can estimate simple, parallel and serial mediation, moderation, and moderated-mediation models in the style of common PROCESS templates, with bootstrapped indirect and conditional effects.',
      ] },
      { h: 'Interpretation', p: [
        'Report the indirect effect and its bootstrap confidence interval; an interval excluding zero indicates a statistically significant indirect effect. For moderation, probe the interaction at representative values of the moderator.',
      ] },
    ],
  },
  {
    slug: 'validity-dif',
    title: 'Validity, measurement invariance & DIF',
    blurb: 'Gather validity evidence and check that a measure works the same across groups.',
    keywords: ['construct validity', 'measurement invariance online', 'differential item functioning DIF', 'HTMT'],
    sections: [
      { h: 'Validity evidence', p: [
        'Validity is about whether a measure captures the intended construct. PsychtrixWeb supports content, construct, convergent and discriminant validity evidence, including HTMT for discriminant validity.',
      ] },
      { h: 'Measurement invariance', p: [
        'Before comparing groups, test configural, metric and scalar invariance so that observed differences reflect the construct rather than how the items behave across groups.',
      ] },
      { h: 'DIF', p: [
        'Differential item functioning flags items that function differently for equally able members of different groups — an important fairness check for tests and scales.',
      ] },
    ],
  },
  {
    slug: 'network-analysis',
    title: 'Network psychometrics',
    blurb: 'Estimate regularized networks, centrality and stability for psychological variables.',
    keywords: ['network analysis psychology', 'EBICglasso', 'centrality bootnet', 'network psychometrics'],
    sections: [
      { h: 'The network view', p: [
        'Network psychometrics models psychological constructs as systems of interacting variables (nodes) connected by partial correlations (edges), rather than as reflections of a latent cause.',
      ] },
      { h: 'What you get', p: [
        'Estimate a regularized partial-correlation network, inspect centrality measures (such as strength and expected influence), and assess the stability of your estimates before drawing conclusions.',
      ] },
    ],
  },
  {
    slug: 'adaptive-testing',
    title: 'Computerized adaptive testing (CAT)',
    blurb: 'Build and simulate adaptive tests that tailor items to each respondent.',
    keywords: ['computerized adaptive testing', 'CAT simulation', 'adaptive assessment IRT'],
    sections: [
      { h: 'How CAT works', p: [
        'A computerized adaptive test selects each next item based on the respondent\u2019s estimated trait level, converging on a precise estimate with fewer items than a fixed-form test.',
      ] },
      { h: 'In PsychtrixWeb', p: [
        'Using a calibrated IRT item bank, you can configure item-selection and stopping rules and simulate CAT performance to study measurement precision and test length.',
      ] },
    ],
  },
  {
    slug: 'cultural-adaptation',
    title: 'Cross-cultural adaptation & translation',
    blurb: 'Adapt and validate instruments across languages and cultural contexts.',
    keywords: ['cultural adaptation psychology', 'cross-cultural validation', 'test translation'],
    sections: [
      { h: 'Why it matters', p: [
        'Using a scale in a new language or cultural setting requires more than translation. Adaptation checks that items keep their meaning and that the measure behaves equivalently across contexts.',
      ] },
      { h: 'Tools provided', p: [
        'PsychtrixWeb supports structured translation/adaptation workflows and pairs naturally with measurement-invariance testing to provide evidence that comparisons across groups are justified.',
      ] },
    ],
  },
];

const TOPIC_BY_SLUG = new Map(TOPICS.map((t) => [t.slug, t]));

// ---- shared layout ---------------------------------------------------------
const CSS = `
:root{--ink:#1a2130;--muted:#5b6472;--line:#e6e9ef;--bg:#ffffff;--soft:#f6f8fb;--brand:#0e63d6;--brand-soft:#e8f0fd;--accent:#0e9f6e}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.72 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.wrap{max-width:900px;margin:0 auto;padding:0 20px}
a{color:var(--brand);text-decoration:none}a:hover{text-decoration:underline}
header.site{border-bottom:1px solid var(--line);background:#fff;position:sticky;top:0;z-index:10}
header.site .wrap{display:flex;align-items:center;justify-content:space-between;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;color:var(--ink)}
.brand img{width:34px;height:34px;border-radius:50%}
.brand small{display:block;font-weight:500;color:var(--muted);font-size:12px}
nav.top a{color:var(--muted);font-size:14px;margin-left:18px}
.crumbs{font-size:13px;color:var(--muted);padding:20px 0 0}
h1{font-size:34px;line-height:1.15;margin:14px 0 6px}
.lede{font-size:19px;color:var(--muted);margin:0 0 10px}
h2{font-size:22px;margin:34px 0 10px}
h3{font-size:15px;letter-spacing:.02em;color:var(--ink);margin:22px 0 6px}
p{margin:0 0 14px}
.hub-hero{padding:14px 0 6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin:22px 0}
.card{border:1px solid var(--line);border-radius:12px;padding:18px;background:#fff}
.card:hover{border-color:#cfd8e6}
.card h3{margin:0 0 6px;font-size:17px}
.card p{color:var(--muted);font-size:14.5px;margin:0}
.keywords span{display:inline-block;background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:3px 10px;margin:4px 6px 0 0;color:var(--muted);font-size:13px}
.cta{background:var(--brand-soft);border:1px solid #cfe0fb;border-radius:12px;padding:20px 22px;margin:30px 0}
.btn{display:inline-block;background:var(--brand);color:#fff;border-radius:9px;padding:10px 16px;font-weight:600}
.btn:hover{background:#0b53b4;text-decoration:none}
.related a{display:block;padding:10px 0;border-bottom:1px solid var(--line);color:var(--ink)}
footer.site{border-top:1px solid var(--line);color:var(--muted);font-size:13px;padding:28px 0;margin-top:44px}
footer.site a{color:var(--muted)}
`;

function head({ title, description, canonical, keywords, jsonld }) {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${keywords ? `<meta name="keywords" content="${esc(keywords)}">` : ''}
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" type="image/png" href="/icon-192.png">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="/icon-512.png"><meta property="og:site_name" content="PsychtrixWeb">
<meta name="twitter:card" content="summary">
<style>${CSS}</style>
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head><body>`;
}

function chrome(base, inner) {
  return `
<header class="site"><div class="wrap">
  <a class="brand" href="/"><img src="/icon-192.png" alt="PsychtrixWeb logo"><span>PsychtrixWeb<small>Psychometric Analysis Platform</small></span></a>
  <nav class="top"><a href="/help">Docs</a><a href="/research-notes">Research Notes</a><a href="/">Open the app</a></nav>
</div></header>
<main class="wrap">${inner}</main>
<footer class="site"><div class="wrap">
  &copy; ${new Date().getFullYear()} PsychtrixWeb &middot; A Psychtrix Initiative Limited Product &middot;
  <a href="/help">Documentation</a> &middot; <a href="/research-notes">Research Notes</a> &middot;
  <a href="/about">About</a> &middot; <a href="/privacy">Privacy</a> &middot;
  <a href="/responsible-use">Responsible use</a> &middot; <a href="mailto:${SUPPORT_EMAIL}">Contact</a>
</div></footer></body></html>`;
}

function renderHub(base) {
  const canonical = `${base}/help`;
  const cards = TOPICS.map((t) =>
    `<a class="card" href="/help/${t.slug}"><h3>${esc(t.title)}</h3><p>${esc(t.blurb)}</p></a>`).join('\n');
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'Is PsychtrixWeb free to use?',
        acceptedAnswer: { '@type': 'Answer', text: 'Core analysis is available in the browser at little to no cost. Create a free account to begin.' } },
      { '@type': 'Question', name: 'Do I need to install anything?',
        acceptedAnswer: { '@type': 'Answer', text: 'No. PsychtrixWeb runs in your web browser; after your first sign-in it also works offline for analysis.' } },
      { '@type': 'Question', name: 'What methods does PsychtrixWeb support?',
        acceptedAnswer: { '@type': 'Answer', text: 'Reliability and CTT, item response theory, EFA/CFA, SEM, PLS-SEM, path analysis with mediation and moderation, validity and DIF, network psychometrics, adaptive testing and cross-cultural adaptation.' } },
    ],
  };
  const inner = `
<div class="hub-hero">
  <h1>PsychtrixWeb documentation</h1>
  <p class="lede">Guides for every method in the platform &mdash; from importing data to defensible, APA-ready results. No installation, no coding required.</p>
</div>
<div class="grid">${cards}</div>

<p class="lede" style="margin-top:28px">Looking for something specific? Read <a href="/about">about PsychtrixWeb</a>, our <a href="/privacy">privacy &amp; data</a> commitments, or our <a href="/responsible-use">responsible-use</a> guidance.</p>

<h2 id="faq">Frequently asked questions</h2>
<h3>Is PsychtrixWeb free?</h3><p>Core analysis is available in the browser at little to no cost. <a href="/">Create a free account</a> to begin.</p>
<h3>Do I need to install anything?</h3><p>No &mdash; it runs entirely in your web browser.</p>
<h3>Can I use it for a thesis or journal article?</h3><p>Yes. Tables and figures are designed for research reporting; always report your methods and interpret results in context.</p>

<div class="cta"><strong>Ready to analyse your data?</strong><br>Open the workspace and run your first analysis in minutes.<br><br><a class="btn" href="/">Open PsychtrixWeb</a></div>`;
  return head({
    title: 'Documentation & method guides | PsychtrixWeb',
    description: 'How to run reliability, IRT, EFA/CFA, SEM, PLS-SEM, path analysis, validity and more in PsychtrixWeb — the free, browser-based psychometric analysis platform.',
    canonical, keywords: 'psychometric analysis documentation, how to run SEM, IRT guide, CFA tutorial, PLS-SEM help, free psychometrics platform',
    jsonld,
  }) + chrome(base, inner);
}

function renderTopic(topic, base) {
  const canonical = `${base}/help/${topic.slug}`;
  const body = topic.sections.map((s) =>
    `<h2>${esc(s.h)}</h2>${s.p.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('\n');
  const others = TOPICS.filter((t) => t.slug !== topic.slug).slice(0, 6)
    .map((t) => `<a href="/help/${t.slug}">${esc(t.title)}</a>`).join('\n');
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'TechArticle',
    headline: topic.title, description: topic.blurb, url: canonical,
    inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'PsychtrixWeb', url: base },
    publisher: { '@type': 'Organization', name: 'Psychtrix Initiative Limited' },
  };
  const inner = `
<div class="crumbs"><a href="/help">Documentation</a> &rsaquo; ${esc(topic.title)}</div>
<h1>${esc(topic.title)}</h1>
<p class="lede">${esc(topic.blurb)}</p>
<div class="keywords">${topic.keywords.map((k) => `<span>${esc(k)}</span>`).join('')}</div>
${body}
<div class="cta"><strong>Try it in PsychtrixWeb</strong><br>Create a free account and run this analysis in your browser.<br><br><a class="btn" href="/">Open the app</a></div>
<h2>More guides</h2>
<div class="related">${others}</div>`;
  return head({
    title: `${topic.title} | PsychtrixWeb docs`,
    description: topic.blurb, canonical,
    keywords: topic.keywords.join(', '),
    jsonld,
  }) + chrome(base, inner);
}

// ---- standalone company / legal pages --------------------------------------
// About, Privacy and Responsible use get their own crawlable URLs (not anchors
// buried in the documentation hub), so the footer links point at real pages.
const PAGES = [
  {
    slug: 'about',
    title: 'About PsychtrixWeb',
    description: 'PsychtrixWeb brings publication-grade psychometrics and advanced statistics to researchers, students and psychologists — free, in the browser.',
    keywords: 'about PsychtrixWeb, Psychtrix Initiative, free psychometrics platform, psychometric software Africa',
    body: `
<p>PsychtrixWeb exists to bring publication-grade psychometrics and advanced statistics within reach of psychologists, researchers and students who have long faced the high cost of commercial software &mdash; a barrier felt most acutely across Africa and other under-resourced research communities.</p>
<p>By delivering reference-standard analysis in the browser, at little to no cost, we aim to let the quality of a researcher&rsquo;s work be decided by the strength of their ideas and data &mdash; not by the budget of their institution.</p>
<p>The platform covers reliability and classical test theory, item response theory, exploratory and confirmatory factor analysis, structural equation modelling, PLS-SEM, path analysis, validity and DIF, network psychometrics, adaptive testing and cross-cultural adaptation &mdash; in one connected, APA-ready workflow.</p>
<p>PsychtrixWeb is a product of Psychtrix Initiative Limited.</p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy & data',
    description: 'How PsychtrixWeb handles your data: analyses run in your browser, results sync only to your own project space, and we never sell your data.',
    keywords: 'PsychtrixWeb privacy, research data privacy, psychometrics data protection',
    body: `
<p>Analyses run in your browser and continue to work offline after your first sign-in. Your datasets and results sync only to your own project space, and you decide who can access, share or export them.</p>
<p><strong>We do not sell your data.</strong> We use your email address only to operate your account and to send messages you have not opted out of; every such email carries a one-click unsubscribe link, and you can opt out at any time from your account settings.</p>
<p>If you have a question about your data or want it removed, contact us at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>`,
  },
  {
    slug: 'responsible-use',
    title: 'Responsible use',
    description: 'Guidance on using PsychtrixWeb responsibly: statistical tooling supports, but does not replace, sound study design and expert judgement.',
    keywords: 'responsible use psychometrics, ethical measurement, statistical interpretation guidance',
    body: `
<p>PsychtrixWeb provides statistical tooling; sound measurement still depends on study design, data quality and careful interpretation. Reported benchmarks are illustrative, and parameter recovery depends on the model, sample size and data.</p>
<p>Use results to inform, not replace, expert judgement, and follow the ethical and reporting standards of your field. When you publish, report your methods, assumptions and limitations so that others can evaluate and reproduce your work.</p>`,
  },
];
const PAGE_BY_SLUG = new Map(PAGES.map((p) => [p.slug, p]));

function renderPage(page, base) {
  const canonical = `${base}/${page.slug}`;
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'WebPage',
    name: page.title, description: page.description, url: canonical, inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: 'PsychtrixWeb', url: base },
    publisher: { '@type': 'Organization', name: 'Psychtrix Initiative Limited' },
  };
  const inner = `
<div class="hub-hero">
  <h1>${esc(page.title)}</h1>
  <p class="lede">${esc(page.description)}</p>
</div>
${page.body}
<div class="cta"><strong>Ready to analyse your data?</strong><br>Open the workspace and run your first analysis in minutes.<br><br><a class="btn" href="/">Open PsychtrixWeb</a></div>`;
  return head({
    title: `${page.title} | PsychtrixWeb`,
    description: page.description, canonical, keywords: page.keywords, jsonld,
  }) + chrome(base, inner);
}

export function mountHelp(app) {
  app.get('/help', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderHub(baseUrl(req)));
  });

  for (const page of PAGES) {
    app.get(`/${page.slug}`, (req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(renderPage(page, baseUrl(req)));
    });
  }

  app.get('/sitemap-help.xml', (req, res) => {
    const base = baseUrl(req);
    const urls = [`  <url><loc>${base}/help</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`]
      .concat(PAGES.map((p) => `  <url><loc>${base}/${p.slug}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`))
      .concat(TOPICS.map((t) => `  <url><loc>${base}/help/${t.slug}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`))
      .join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  });

  app.get('/help/:slug', (req, res) => {
    const topic = TOPIC_BY_SLUG.get(req.params.slug);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!topic) { res.status(404); return res.send(renderHub(baseUrl(req))); }
    res.send(renderTopic(topic, baseUrl(req)));
  });
}
