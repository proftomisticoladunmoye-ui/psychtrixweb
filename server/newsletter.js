// Weekly "tips & updates" newsletter to PsychtrixWeb's OWN registered users.
//
// Same guardrails as admin announcements (admin.js):
//   - Recipients are only rows in OUR users table (first-party), never a
//     purchased/scraped list, and never users who opted out (email_opt_out).
//   - Every email carries the one-click unsubscribe link handled by the public
//     /api/unsubscribe/:token route — "they stop you after receiving from you".
//   - Idempotent per ISO week: the automation can fire from the in-process timer
//     AND from an external cron hitting /api/cron/newsletter, but a given week is
//     only ever sent once (atomic claim on the settings row).
//
// Automation ships DISABLED. An admin enables it (and picks the weekday/hour)
// from the Admin Console → Newsletter tab, after sending themselves a test.
import { randomBytes } from 'node:crypto';
import { query } from './db.js';
import { sendMail, mailEnabled } from './rn-mail.js';
import { pad3, canonicalPath } from './rn-data.js';

const SITE = process.env.PUBLIC_BASE_URL || 'https://www.psychtrixweb.online';
const CONTACT = process.env.MAIL_CONTACT || 'PsychtrixWeb · psychtrixweb.online';
const BRAND = 'Psychtrix Web';
const TAGLINE = 'Publication-Grade Psychometrics';
const ACCENT = '#2563eb';

// ---------------------------------------------------------------------------
// Tip library — one practical tip per rotation about a PsychtrixWeb tool / use.
// `tool` is just a human label shown in the CTA; links go to the app home.
// ---------------------------------------------------------------------------
export const TIPS = [
  { key: 'reliability', tool: 'CTT Analysis',
    title: 'Report ω, not just Cronbach’s α',
    body: 'Cronbach’s α assumes every item contributes equally — rarely true. In CTT Analysis, PsychtrixWeb also gives you McDonald’s ω, which rests on weaker assumptions. Report both for a fuller, more honest picture of a scale’s reliability.' },
  { key: 'efa', tool: 'Construct Validity (EFA)',
    title: 'Let the data reveal your factors',
    body: 'Early in scale development, use Exploratory Factor Analysis to see how many dimensions your items really form. Check KMO ≥ .60 and a significant Bartlett’s test first — if those fail, factoring isn’t justified yet.' },
  { key: 'cfa', tool: 'Confirmatory Factor Analysis',
    title: 'Test the structure you believe in',
    body: 'Once you have a hypothesis about which items load on which factor, CFA puts it to the test. Judge fit across ALL indices (CFI/TLI ≥ .95, RMSEA ≤ .08, SRMR ≤ .08) and report every one honestly — don’t hide a weak index.' },
  { key: 'sem', tool: 'Structural Equation Modeling',
    title: 'Test a whole theory at once',
    body: 'SEM estimates your measurement model and the paths between latent factors together. Always read overall model fit first — path coefficients from a poorly-fitting model aren’t trustworthy. The visual builder makes specifying it quick.' },
  { key: 'invariance', tool: 'Measurement Invariance',
    title: 'Before you compare groups, check the ruler',
    body: 'Comparing scores across gender, culture or language only makes sense if the scale means the same thing in each group. Run Measurement Invariance (configural → metric → scalar) first; a ΔCFI drop > .01 flags a level that fails.' },
  { key: 'dif', tool: 'Differential Item Functioning',
    title: 'Catch biased items one at a time',
    body: 'DIF asks whether two people with the SAME trait level but from different groups respond differently to an item. PsychtrixWeb flags each item A/B/C — revise the B items, usually drop the C ones.' },
  { key: 'irt', tool: 'Item Response Theory',
    title: 'Put items and people on one scale',
    body: 'IRT models each item’s difficulty and discrimination on the same latent scale as your respondents — use GRM/GPCM for Likert items, a binary model for right/wrong. It’s also the foundation for adaptive testing.' },
  { key: 'cat', tool: 'Computerized Adaptive Testing',
    title: 'Same precision, far fewer items',
    body: 'Once you’ve calibrated an item bank with IRT, the CAT simulator picks each item at the test-taker’s current level — reaching your target precision in a fraction of a fixed-length test. A great way to shorten a long questionnaire.' },
  { key: 'mediation', tool: 'Path Analysis & Mediation',
    title: 'Does X reach Y through M?',
    body: 'For observed variables, Path Analysis tests mediation directly. Pick a Hayes template (e.g. Model 4), add your X → M → Y paths, and judge mediation on the indirect effect itself — ideally a bootstrap 95% CI that excludes zero.' },
  { key: 'plssem', tool: 'PLS-SEM',
    title: 'When prediction matters more than fit',
    body: 'Choose PLS-SEM for prediction, small samples, formative constructs or complex models. Validate the measurement model first (CR, AVE, HTMT < .85), then read R² and the bootstrapped path significances on the Results tab.' },
  { key: 'network', tool: 'Network Analysis',
    title: 'See a construct as a web, not a factor',
    body: 'Network Analysis draws your variables as nodes connected by partial correlations — no latent factor assumed. Read centrality (strength, closeness, betweenness) to find the most influential nodes, often the best intervention targets.' },
  { key: 'content', tool: 'Content Validity',
    title: 'Validate items before you collect data',
    body: 'Use CVR/CVI with an expert panel (aim for 7–10) to confirm your items cover the construct — nothing essential missing, nothing irrelevant. Each item’s CVR is checked against the critical value for your panel size.' },
  { key: 'guides', tool: 'Step-by-step guides',
    title: 'Every analysis now has a visual walkthrough',
    body: 'New to a method? Each analysis screen has a “Step-by-step guide” button with numbered screenshots showing exactly where to click — from data import to reading the output. A fast way to learn a technique you haven’t used before.' },
  { key: 'import', tool: 'Data Import',
    title: 'Start clean: tidy data, clear names',
    body: 'Every analysis reads from a saved dataset — respondents in rows, items in columns, responses as numbers. When pasting, keep “First row is variable names” ticked so your headers aren’t read as data, and use one consistent missing-value code.' },
];

// Deterministic weekly rotation so each week shows a different tip.
export function tipForWeek(weekStr) {
  // weekStr like "2026-W49" → stable integer
  const m = /(\d{4})-W(\d{1,2})/.exec(weekStr || '');
  const n = m ? (Number(m[1]) * 53 + Number(m[2])) : 0;
  return TIPS[n % TIPS.length];
}

// ISO week string in UTC, e.g. "2026-W49".
export function isoWeek(d = new Date()) {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay() || 7;           // Mon=1..Sun=7
  date.setUTCDate(date.getUTCDate() + 4 - day); // nearest Thursday
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

// ---- schema (idempotent; runs on boot) ------------------------------------
let schemaReady = null;
function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    // These columns also exist via admin.js; re-asserting is harmless/idempotent.
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_opt_out boolean NOT NULL DEFAULT false`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribe_token text`);
    await query(`CREATE TABLE IF NOT EXISTS newsletter_settings (
      id int PRIMARY KEY DEFAULT 1,
      enabled boolean NOT NULL DEFAULT false,
      send_dow int NOT NULL DEFAULT 2,     -- 0=Sun … 2=Tue … 6=Sat (UTC)
      send_hour int NOT NULL DEFAULT 15,   -- hour of day, UTC
      last_sent_week text,
      last_sent_at timestamptz,
      updated_by uuid,
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT newsletter_settings_singleton CHECK (id = 1)
    )`);
    await query(`INSERT INTO newsletter_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
    await query(`CREATE TABLE IF NOT EXISTS newsletter_sends (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      week text,
      kind text NOT NULL DEFAULT 'auto',   -- 'auto' | 'manual' | 'test'
      subject text NOT NULL,
      tip_key text,
      recipients int NOT NULL DEFAULT 0,
      sent int NOT NULL DEFAULT 0,
      failed int NOT NULL DEFAULT 0,
      triggered_by uuid,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

async function getSettings() {
  await ensureSchema();
  const { rows } = await query('SELECT * FROM newsletter_settings WHERE id = 1');
  return rows[0];
}

// ---- recipients (own users, not opted out, with an email) -----------------
async function resolveRecipients() {
  const { rows } = await query(
    `SELECT id, email, unsubscribe_token FROM users
      WHERE email_opt_out = false AND email IS NOT NULL AND email <> ''`);
  return rows;
}

async function recipientCount() {
  const { rows } = await query(
    `SELECT count(*)::int n FROM users WHERE email_opt_out = false AND email IS NOT NULL AND email <> ''`);
  return rows[0]?.n ?? 0;
}

// ---- recent Research Notes (the "research note publications" update) -------
async function recentNotes(limit = 3) {
  try {
    const { rows } = await query(
      `SELECT n.note_number, n.slug, n.title, n.note_type, n.published_at,
              COALESCE((SELECT string_agg(a.full_name, ', ' ORDER BY na.position)
                          FROM research_note_authors na JOIN rn_authors a ON a.id = na.author_id
                         WHERE na.note_id = n.id), '') AS authors
         FROM research_notes n
        WHERE n.status = 'published'
        ORDER BY n.published_at DESC NULLS LAST
        LIMIT $1`, [limit]);
    return rows;
  } catch { return []; }
}

// ---- rendering ------------------------------------------------------------
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function notesBlockHtml(notes) {
  if (!notes.length) return '';
  const items = notes.map((n) => {
    const url = SITE + canonicalPath(n);
    const num = n.note_number != null ? `No. ${pad3(n.note_number)} · ` : '';
    const who = n.authors ? `<div style="font-size:12px;color:#6b7280;margin-top:2px">${esc(n.authors)}</div>` : '';
    return `<tr><td style="padding:10px 0;border-bottom:1px solid #eef2f7">
      <div style="font-size:12px;color:#6b7280">${esc(num + (n.note_type || 'Research Note'))}</div>
      <a href="${esc(url)}" style="font-size:15px;font-weight:600;color:#111827;text-decoration:none">${esc(n.title)}</a>
      ${who}
    </td></tr>`;
  }).join('');
  return `
  <h3 style="margin:28px 0 6px;font-size:16px;color:#111827">📄 From the Research Notes</h3>
  <p style="margin:0 0 6px;font-size:13px;color:#6b7280">Recent open-access publications in the PsychtrixWeb Research Note series.</p>
  <table role="presentation" width="100%" style="border-collapse:collapse">${items}</table>
  <p style="margin:10px 0 0"><a href="${esc(SITE)}/research-notes" style="font-size:13px;color:${ACCENT};font-weight:600;text-decoration:none">Browse all Research Notes →</a></p>`;
}

function notesBlockText(notes) {
  if (!notes.length) return '';
  const lines = notes.map((n) => {
    const url = SITE + canonicalPath(n);
    const num = n.note_number != null ? `No. ${pad3(n.note_number)} — ` : '';
    return `• ${num}${n.title}${n.authors ? ` (${n.authors})` : ''}\n  ${url}`;
  }).join('\n');
  return `\n\nFROM THE RESEARCH NOTES\n${lines}\nBrowse all: ${SITE}/research-notes`;
}

// Build the full branded email (html + text) for a given tip + notes + unsub link.
export function renderNewsletter({ tip, notes, unsubUrl }) {
  const subject = `PsychtrixWeb tip: ${tip.title}`;
  const html =
`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937">
<table role="presentation" width="100%" style="border-collapse:collapse;background:#f1f5f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" style="max-width:600px;width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
  <tr><td style="background:${ACCENT};padding:18px 24px">
    <div style="font-size:18px;font-weight:700;color:#ffffff;letter-spacing:.2px">⚖️ ${esc(BRAND)}</div>
    <div style="font-size:12px;color:#dbeafe;margin-top:2px">${esc(TAGLINE)}</div>
  </td></tr>
  <tr><td style="padding:24px">
    <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.6px;color:${ACCENT}">Tip of the week · ${esc(tip.tool)}</div>
    <h1 style="margin:6px 0 10px;font-size:22px;line-height:1.3;color:#111827">${esc(tip.title)}</h1>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#374151">${esc(tip.body)}</p>
    <table role="presentation" style="border-collapse:collapse"><tr><td style="border-radius:8px;background:${ACCENT}">
      <a href="${esc(SITE)}" style="display:inline-block;padding:11px 20px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">Open PsychtrixWeb →</a>
    </td></tr></table>
    ${notesBlockHtml(notes)}
  </td></tr>
  <tr><td style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e5e7eb">
    <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.6">
      ${esc(CONTACT)}<br>
      You’re receiving this because you have a PsychtrixWeb account.
      <a href="${esc(unsubUrl)}" style="color:#6b7280">Unsubscribe</a> at any time.
    </p>
  </td></tr>
</table>
<p style="font-size:11px;color:#9ca3af;margin:14px 0 0">© ${new Date().getUTCFullYear()} Psychtrix Initiative Limited</p>
</td></tr></table>
</body></html>`;

  const text =
`PSYCHTRIXWEB — TIP OF THE WEEK (${tip.tool})

${tip.title}

${tip.body}

Open PsychtrixWeb: ${SITE}${notesBlockText(notes)}

— ${CONTACT}
You’re receiving this because you have a PsychtrixWeb account.
Unsubscribe: ${unsubUrl}`;

  return { subject, html, text };
}

// Ensure a recipient has an unsubscribe token and return the ACTUAL stored one.
// COALESCE keeps any existing token (so a token already issued by an admin
// announcement stays valid) and RETURNING hands back whatever is now in the row
// — never a freshly-generated value that wasn't persisted.
async function ensureToken(r) {
  if (r.unsubscribe_token) return r.unsubscribe_token;
  const token = randomBytes(18).toString('hex');
  try {
    const { rows } = await query(
      'UPDATE users SET unsubscribe_token = COALESCE(unsubscribe_token, $1) WHERE id = $2 RETURNING unsubscribe_token',
      [token, r.id]);
    return rows[0]?.unsubscribe_token || token;
  } catch { return token; }
}

// ---- the core send --------------------------------------------------------
// kind: 'auto' | 'manual'. Returns { sent, failed, recipients, subject, skipped? }.
async function sendToAll({ kind, triggeredBy, week }) {
  if (!mailEnabled()) return { skipped: 'smtp-not-configured', sent: 0, failed: 0, recipients: 0 };
  const tip = tipForWeek(week);
  const notes = await recentNotes(3);
  const recipients = await resolveRecipients();
  const subject = `PsychtrixWeb tip: ${tip.title}`;

  let sent = 0, failed = 0;
  for (const r of recipients) {
    const token = await ensureToken(r);
    const unsubUrl = `${SITE}/api/unsubscribe/${token}`;
    const mail = renderNewsletter({ tip, notes, unsubUrl });
    const result = await sendMail({ to: r.email, subject: mail.subject, html: mail.html, text: mail.text });
    if (result?.error || result?.skipped) failed++; else sent++;
  }

  try {
    await query(
      `INSERT INTO newsletter_sends (week, kind, subject, tip_key, recipients, sent, failed, triggered_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [week, kind, subject, tip.key, recipients.length, sent, failed, triggeredBy || null]);
  } catch { /* logging best-effort */ }

  return { sent, failed, recipients: recipients.length, subject };
}

// Atomically "claim" this week so only one caller (any instance / cron / timer)
// actually sends it. Returns true if the claim succeeded.
async function claimWeek(week) {
  const { rows } = await query(
    `UPDATE newsletter_settings SET last_sent_week = $1, last_sent_at = now()
      WHERE id = 1 AND last_sent_week IS DISTINCT FROM $1 RETURNING id`, [week]);
  return rows.length > 0;
}

// Claim + send this week's issue exactly once (shared by the timer and cron).
// Respects weekly idempotency via the atomic claim; releases the claim if the
// send couldn't go out at all, so a later tick / cron can retry the same week.
async function claimAndSend({ triggeredBy = null } = {}) {
  const week = isoWeek();
  const claimed = await claimWeek(week);
  if (!claimed) return { skipped: 'already-sent-this-week' };
  const r = await sendToAll({ kind: 'auto', triggeredBy, week });
  if (r.skipped || (r.recipients > 0 && r.sent === 0)) {
    await query(`UPDATE newsletter_settings SET last_sent_week = NULL WHERE id = 1 AND last_sent_week = $1`, [week]);
  }
  return r;
}

// In-process timer path: fire only when the configured weekday + hour arrive.
export async function runWeeklyIfDue({ triggeredBy = null } = {}) {
  const s = await getSettings();
  if (!s.enabled) return { skipped: 'disabled' };
  const now = new Date();
  if (now.getUTCDay() !== s.send_dow || now.getUTCHours() < s.send_hour) return { skipped: 'not-due' };
  if (s.last_sent_week === isoWeek(now)) return { skipped: 'already-sent-this-week' };
  return claimAndSend({ triggeredBy });
}

// External cron path: the cron schedule itself is the trigger, so we don't
// re-check the weekday/hour — just honour the enabled flag + weekly idempotency.
export async function runWeeklyForCron() {
  const s = await getSettings();
  if (!s.enabled) return { skipped: 'disabled' };
  return claimAndSend({ triggeredBy: null });
}

// Admin "send now": send immediately regardless of schedule/enabled, then mark
// the week done so the automatic run won't duplicate it this week.
export async function runManualNow({ triggeredBy = null } = {}) {
  const week = isoWeek();
  const r = await sendToAll({ kind: 'manual', triggeredBy, week });
  if (!r.skipped) {
    await query(`UPDATE newsletter_settings SET last_sent_week = $1, last_sent_at = now() WHERE id = 1`, [week]);
  }
  return r;
}

// Send the current week's newsletter to a single address (admin preview).
export async function sendTestTo(user) {
  if (!mailEnabled()) return { skipped: 'smtp-not-configured' };
  const week = isoWeek();
  const tip = tipForWeek(week);
  const notes = await recentNotes(3);
  const token = await ensureToken({ id: user.id, unsubscribe_token: null });
  const unsubUrl = `${SITE}/api/unsubscribe/${token}`;
  const mail = renderNewsletter({ tip, notes, unsubUrl });
  const result = await sendMail({ to: user.email, subject: `[Test] ${mail.subject}`, html: mail.html, text: mail.text });
  try {
    await query(
      `INSERT INTO newsletter_sends (week, kind, subject, tip_key, recipients, sent, failed, triggered_by)
       VALUES ($1,'test',$2,$3,1,$4,$5,$6)`,
      [week, mail.subject, tip.key, result?.error || result?.skipped ? 0 : 1, result?.error || result?.skipped ? 1 : 0, user.id]);
  } catch { /* best effort */ }
  return result?.error ? { error: result.error } : result?.skipped ? { skipped: result.skipped } : { sent: 1 };
}

// Compute the next scheduled send time (UTC) from the settings, for display.
function nextRun(s) {
  if (!s.enabled) return null;
  const now = new Date();
  for (let add = 0; add < 8; add++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + add, s.send_hour, 0, 0));
    if (d.getUTCDay() === s.send_dow && d > now) return d.toISOString();
  }
  return null;
}

// ---- admin + cron routes --------------------------------------------------
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not signed in' });
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin access required' });
  next();
}
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function mountNewsletter(app) {
  app.use('/api/admin/newsletter', wrap(async (_req, _res, next) => { await ensureSchema(); next(); }));

  // Status + schedule + recent sends + current tip preview.
  app.get('/api/admin/newsletter', requireAdmin, wrap(async (_req, res) => {
    const s = await getSettings();
    const count = await recipientCount();
    let history = [];
    try { ({ rows: history } = await query(
      `SELECT week, kind, subject, recipients, sent, failed, created_at
         FROM newsletter_sends ORDER BY created_at DESC LIMIT 12`)); } catch { /* new table */ }
    const tip = tipForWeek(isoWeek());
    res.json({
      enabled: s.enabled, send_dow: s.send_dow, send_hour: s.send_hour,
      dowLabel: DOW[s.send_dow], lastSentAt: s.last_sent_at, lastSentWeek: s.last_sent_week,
      nextRun: nextRun(s), recipientCount: count, mailConfigured: mailEnabled(),
      currentTip: { tool: tip.tool, title: tip.title, body: tip.body },
      history,
    });
  }));

  // Update schedule / enable toggle.
  app.post('/api/admin/newsletter/settings', requireAdmin, wrap(async (req, res) => {
    const { enabled, send_dow, send_hour } = req.body ?? {};
    const sets = [], vals = [];
    if (typeof enabled === 'boolean') { vals.push(enabled); sets.push(`enabled = $${vals.length}`); }
    if (Number.isInteger(send_dow) && send_dow >= 0 && send_dow <= 6) { vals.push(send_dow); sets.push(`send_dow = $${vals.length}`); }
    if (Number.isInteger(send_hour) && send_hour >= 0 && send_hour <= 23) { vals.push(send_hour); sets.push(`send_hour = $${vals.length}`); }
    if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
    vals.push(req.user.id);
    sets.push(`updated_by = $${vals.length}`);
    await query(`UPDATE newsletter_settings SET ${sets.join(', ')}, updated_at = now() WHERE id = 1`, vals);
    const s = await getSettings();
    res.json({ enabled: s.enabled, send_dow: s.send_dow, send_hour: s.send_hour, dowLabel: DOW[s.send_dow], nextRun: nextRun(s) });
  }));

  // Send a test to the signed-in admin only.
  app.post('/api/admin/newsletter/test', requireAdmin, wrap(async (req, res) => {
    if (!mailEnabled()) return res.status(503).json({ error: 'Email is not configured (set SMTP_HOST/PORT/USER/PASS).' });
    const r = await sendTestTo(req.user);
    if (r.error) return res.status(502).json({ error: r.error });
    res.json({ ok: true, sentTo: req.user.email });
  }));

  // Manual "send now to everyone" — the admin's "when necessary" button.
  app.post('/api/admin/newsletter/send-now', requireAdmin, wrap(async (req, res) => {
    if (!mailEnabled()) return res.status(503).json({ error: 'Email is not configured (set SMTP_HOST/PORT/USER/PASS).' });
    const r = await runManualNow({ triggeredBy: req.user.id });
    if (r.skipped === 'smtp-not-configured') return res.status(503).json({ error: 'Email is not configured.' });
    res.json({ sent: r.sent, failed: r.failed, recipients: r.recipients });
  }));

  // External scheduler hook (e.g. a Render Cron Job). Protected by a shared
  // secret — NOT an admin session. Set NEWSLETTER_CRON_SECRET in the env.
  app.post('/api/cron/newsletter', wrap(async (req, res) => {
    await ensureSchema();
    const secret = process.env.NEWSLETTER_CRON_SECRET;
    if (!secret) return res.status(503).json({ error: 'Cron secret not configured' });
    const given = req.get('x-cron-key') || req.query.key;
    if (given !== secret) return res.status(401).json({ error: 'Unauthorized' });
    const r = await runWeeklyForCron();
    res.json(r);
  }));
}

// ---- in-process scheduler -------------------------------------------------
// Dependency-free: a timer that checks hourly whether the weekly send is due.
// Idempotency (claimWeek) makes this safe alongside an external cron and across
// restarts/instances. Enabled only once an admin flips `enabled` on.
export function startNewsletterScheduler() {
  const tick = async () => {
    try { await runWeeklyIfDue({}); }
    catch (e) { console.error('[newsletter] scheduler tick failed:', e?.message); }
  };
  // First check shortly after boot, then every 15 minutes.
  setTimeout(tick, 60 * 1000).unref?.();
  const h = setInterval(tick, 15 * 60 * 1000);
  h.unref?.();
  return h;
}
