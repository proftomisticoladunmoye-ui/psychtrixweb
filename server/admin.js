// Admin console API: usage analytics, user management, and compliant
// announcement email to the app's OWN registered users.
//
// Guardrails baked in on purpose:
//  - Every endpoint under /api/admin requires an authenticated admin.
//  - Announcements only ever go to rows in OUR users table (first-party data),
//    never to addresses from anywhere else, and never to users who opted out.
//  - Every announcement carries a working one-click unsubscribe link; the public
//    /api/unsubscribe/:token route honours it immediately, no login needed.
import { randomBytes } from 'node:crypto';
import { query } from './db.js';
import { sendMail, mailEnabled } from './rn-mail.js';

// ---- schema (idempotent; runs on boot so no manual migration is needed) -----
let schemaReady = null;
async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_editor boolean NOT NULL DEFAULT false`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_opt_out boolean NOT NULL DEFAULT false`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribe_token text`);
    await query(`CREATE TABLE IF NOT EXISTS announcements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      sent_by uuid REFERENCES users(id) ON DELETE SET NULL,
      subject text NOT NULL,
      body text NOT NULL,
      audience text NOT NULL,
      recipients int NOT NULL DEFAULT 0,
      sent int NOT NULL DEFAULT 0,
      failed int NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not signed in' });
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin access required' });
  next();
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Count a single-table query, returning 0 if the table doesn't exist.
async function safeCount(sql, params = []) {
  try { const { rows } = await query(sql, params); return rows[0]?.n ?? 0; }
  catch { return 0; }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function baseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  return process.env.PUBLIC_BASE_URL || `${proto}://${req.headers.host}`;
}

export function mountAdmin(app) {
  // Ensure the admin columns/tables exist before any admin route touches them.
  app.use('/api/admin', wrap(async (_req, _res, next) => { await ensureSchema(); next(); }));

  // ---- overview analytics ---------------------------------------------------
  app.get('/api/admin/overview', requireAdmin, wrap(async (_req, res) => {
    const totalUsers = await safeCount('SELECT count(*)::int n FROM users');
    const newUsers7d = await safeCount(`SELECT count(*)::int n FROM users WHERE created_at > now() - interval '7 days'`);
    const newUsers30d = await safeCount(`SELECT count(*)::int n FROM users WHERE created_at > now() - interval '30 days'`);
    // "Visiting" = sign-ins. Each session row is a login; distinct users in the
    // window are the active audience. (Honest proxy — we don't track anonymous
    // page views yet.)
    const active7d = await safeCount(`SELECT count(DISTINCT user_id)::int n FROM sessions WHERE created_at > now() - interval '7 days'`);
    const active30d = await safeCount(`SELECT count(DISTINCT user_id)::int n FROM sessions WHERE created_at > now() - interval '30 days'`);
    const logins7d = await safeCount(`SELECT count(*)::int n FROM sessions WHERE created_at > now() - interval '7 days'`);
    const optedOut = await safeCount('SELECT count(*)::int n FROM users WHERE email_opt_out');

    const totalAnalyses = await safeCount('SELECT count(*)::int n FROM analyses');
    const totalDatasets = await safeCount('SELECT count(*)::int n FROM datasets');
    const totalForumPosts = await safeCount('SELECT count(*)::int n FROM forum_posts');
    const totalNotes = await safeCount('SELECT count(*)::int n FROM research_notes');

    // Daily series for the last 30 days (signups + logins), zero-filled.
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    const seriesRow = async (table) => {
      try {
        const { rows } = await query(
          `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') d, count(*)::int n
             FROM ${table} WHERE created_at > now() - interval '30 days'
            GROUP BY 1`, []);
        const map = Object.fromEntries(rows.map((r) => [r.d, r.n]));
        return days.map((d) => ({ d, n: map[d] ?? 0 }));
      } catch { return days.map((d) => ({ d, n: 0 })); }
    };
    const signupsSeries = await seriesRow('users');
    const loginsSeries = await seriesRow('sessions');

    res.json({
      totalUsers, newUsers7d, newUsers30d, active7d, active30d, logins7d, optedOut,
      totalAnalyses, totalDatasets, totalForumPosts, totalNotes,
      signupsSeries, loginsSeries,
      mailConfigured: mailEnabled(),
    });
  }));

  // ---- user list (first-party; admin only) ----------------------------------
  app.get('/api/admin/users', requireAdmin, wrap(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const like = `%${search}%`;

    const total = await safeCount(
      `SELECT count(*)::int n FROM users WHERE ($1 = '' OR email ILIKE $2)`, [search, like]);

    let rows = [];
    try {
      ({ rows } = await query(
        `SELECT u.id, u.email, u.created_at, u.is_admin, u.is_editor,
                COALESCE(u.email_opt_out,false) AS email_opt_out,
                (SELECT max(created_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen,
                (SELECT count(*)::int FROM datasets d WHERE d.user_id = u.id) AS dataset_count,
                (SELECT count(*)::int FROM analyses a WHERE a.user_id = u.id) AS analysis_count
           FROM users u
          WHERE ($1 = '' OR u.email ILIKE $2)
          ORDER BY u.created_at DESC
          LIMIT $3 OFFSET $4`, [search, like, limit, offset]));
    } catch {
      // Fallback when optional tables (datasets/analyses) are absent.
      ({ rows } = await query(
        `SELECT u.id, u.email, u.created_at, u.is_admin, u.is_editor,
                COALESCE(u.email_opt_out,false) AS email_opt_out,
                (SELECT max(created_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen,
                0 AS dataset_count, 0 AS analysis_count
           FROM users u
          WHERE ($1 = '' OR u.email ILIKE $2)
          ORDER BY u.created_at DESC
          LIMIT $3 OFFSET $4`, [search, like, limit, offset]));
    }
    res.json({ users: rows, total, limit, offset });
  }));

  // ---- CSV export of registered users (for follow-up) -----------------------
  app.get('/api/admin/users.csv', requireAdmin, wrap(async (_req, res) => {
    const { rows } = await query(
      `SELECT email, created_at, COALESCE(email_opt_out,false) AS email_opt_out, is_admin, is_editor
         FROM users ORDER BY created_at DESC`);
    const head = 'email,joined,email_opt_out,is_admin,is_editor';
    const csv = [head].concat(rows.map((r) =>
      [r.email, new Date(r.created_at).toISOString(), r.email_opt_out, r.is_admin, r.is_editor]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="psychtrixweb-users.csv"');
    res.send(csv);
  }));

  // ---- role management ------------------------------------------------------
  app.patch('/api/admin/users/:id', requireAdmin, wrap(async (req, res) => {
    const { id } = req.params;
    const { is_admin, is_editor } = req.body ?? {};
    // Never let an admin remove their own admin rights (lock-out guard).
    if (id === req.user.id && is_admin === false) {
      return res.status(400).json({ error: 'You cannot remove your own admin access.' });
    }
    const sets = [], vals = [];
    if (typeof is_admin === 'boolean') { vals.push(is_admin); sets.push(`is_admin = $${vals.length}`); }
    if (typeof is_editor === 'boolean') { vals.push(is_editor); sets.push(`is_editor = $${vals.length}`); }
    if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
    vals.push(id);
    const { rows } = await query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${vals.length}
       RETURNING id, email, is_admin, is_editor`, vals);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  }));

  // ---- announcements --------------------------------------------------------
  // Audience filters all resolve to our own, non-opted-out users.
  async function resolveRecipients(audience) {
    const base = `SELECT id, email, unsubscribe_token FROM users WHERE email_opt_out = false`;
    if (audience === 'active_30') {
      const { rows } = await query(`${base} AND id IN (SELECT DISTINCT user_id FROM sessions WHERE created_at > now() - interval '30 days')`);
      return rows;
    }
    if (audience === 'inactive_30') {
      const { rows } = await query(`${base} AND id NOT IN (SELECT DISTINCT user_id FROM sessions WHERE created_at > now() - interval '30 days')`);
      return rows;
    }
    const { rows } = await query(base); // 'all'
    return rows;
  }

  // How many people a given audience would reach (for the compose screen).
  app.get('/api/admin/announce/preview', requireAdmin, wrap(async (req, res) => {
    const audience = String(req.query.audience || 'all');
    const recipients = await resolveRecipients(audience);
    res.json({ audience, count: recipients.length, mailConfigured: mailEnabled() });
  }));

  app.post('/api/admin/announce', requireAdmin, wrap(async (req, res) => {
    const { subject, body, audience = 'all', test = false } = req.body ?? {};
    if (!subject || !subject.trim()) return res.status(400).json({ error: 'A subject is required' });
    if (!body || !body.trim()) return res.status(400).json({ error: 'A message body is required' });
    if (!mailEnabled()) return res.status(503).json({ error: 'Email is not configured (set SMTP_HOST/PORT/USER/PASS on the server).' });

    // Test send goes only to the admin triggering it.
    let recipients;
    if (test) {
      recipients = [{ id: req.user.id, email: req.user.email, unsubscribe_token: null }];
    } else {
      recipients = await resolveRecipients(audience);
      if (recipients.length > 5000) return res.status(400).json({ error: 'Audience too large for a single send (max 5000). Narrow the audience.' });
    }
    if (!recipients.length) return res.json({ sent: 0, failed: 0, recipients: 0, note: 'No eligible recipients.' });

    // Make sure everyone has an unsubscribe token (generate + persist lazily).
    for (const r of recipients) {
      if (!r.unsubscribe_token) {
        r.unsubscribe_token = randomBytes(18).toString('hex');
        try { await query('UPDATE users SET unsubscribe_token = $1 WHERE id = $2 AND unsubscribe_token IS NULL', [r.unsubscribe_token, r.id]); } catch { /* best effort */ }
      }
    }

    const site = baseUrl(req);
    const contact = process.env.MAIL_CONTACT || 'PsychtrixWeb · psychtrixweb.online';
    const bodyHtml = esc(body).replace(/\n/g, '<br>');

    let sent = 0, failed = 0;
    for (const r of recipients) {
      const unsub = `${site}/api/unsubscribe/${r.unsubscribe_token}`;
      const result = await sendMail({
        to: r.email,
        subject: subject.trim(),
        text: `${body}\n\n— ${contact}\nYou received this because you have a PsychtrixWeb account.\nUnsubscribe: ${unsub}`,
        html:
`<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;max-width:620px">
  <div style="white-space:normal">${bodyHtml}</div>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">
  <p style="font-size:12px;color:#6b7280">${esc(contact)}<br>
  You received this because you have a PsychtrixWeb account.
  <a href="${esc(unsub)}" style="color:#6b7280">Unsubscribe</a>.</p>
</div>`,
      });
      if (result?.error || result?.skipped) failed++; else sent++;
    }

    if (!test) {
      try {
        await query(
          `INSERT INTO announcements (sent_by, subject, body, audience, recipients, sent, failed)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [req.user.id, subject.trim(), body, audience, recipients.length, sent, failed]);
      } catch { /* logging is best-effort */ }
    }
    res.json({ sent, failed, recipients: recipients.length, test: !!test });
  }));

  // Recent announcement history.
  app.get('/api/admin/announcements', requireAdmin, wrap(async (_req, res) => {
    let rows = [];
    try { ({ rows } = await query(`SELECT subject, audience, recipients, sent, failed, created_at FROM announcements ORDER BY created_at DESC LIMIT 20`)); } catch { /* table may be new */ }
    res.json({ announcements: rows });
  }));

  // ---- public unsubscribe (no auth — one click from the email) --------------
  const page = (title, msg) =>
`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title></head>
<body style="font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#1f2937;margin:0">
<div style="max-width:480px;margin:12vh auto;padding:28px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;text-align:center">
<h1 style="font-size:20px;margin:0 0 8px">${esc(title)}</h1><p style="color:#4b5563">${msg}</p>
<p><a href="/" style="color:#2563eb">Back to PsychtrixWeb</a></p></div></body></html>`;

  app.get('/api/unsubscribe/:token', wrap(async (req, res) => {
    const { rows } = await query('UPDATE users SET email_opt_out = true WHERE unsubscribe_token = $1 RETURNING email', [req.params.token]);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!rows.length) return res.status(404).send(page('Link not recognised', 'This unsubscribe link is invalid or has expired.'));
    const resub = `/api/resubscribe/${encodeURIComponent(req.params.token)}`;
    res.send(page('You’re unsubscribed',
      `<strong>${esc(rows[0].email)}</strong> will no longer receive announcement emails.<br><br>Changed your mind? <a href="${resub}" style="color:#2563eb">Re-subscribe</a>.`));
  }));

  app.get('/api/resubscribe/:token', wrap(async (req, res) => {
    const { rows } = await query('UPDATE users SET email_opt_out = false WHERE unsubscribe_token = $1 RETURNING email', [req.params.token]);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!rows.length) return res.status(404).send(page('Link not recognised', 'This link is invalid or has expired.'));
    res.send(page('You’re re-subscribed', `<strong>${esc(rows[0].email)}</strong> will receive announcement emails again.`));
  }));
}
