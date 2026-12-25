// Fan-out notification when an admin publishes a Research Note.
//
// Two channels, both best-effort and fire-and-forget — a notification failure
// must never break publishing:
//   1. In-app: one row in `notifications` per registered user (the header bell).
//   2. Email: a one-off message to every user who has not opted out, each
//      carrying a one-click unsubscribe link. This reuses the same first-party,
//      opt-out-honoured infrastructure as admin announcements (email_opt_out +
//      unsubscribe_token on the users table, drained by /api/unsubscribe/:token).
import { randomBytes } from 'crypto';
import { query } from './db.js';
import { canonicalPath } from './rn-data.js';
import { sendMail, mailEnabled } from './rn-mail.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The header bell and the announcement opt-out may predate any formal migration,
// so make sure the columns we rely on exist before writing. Runs once (cached).
let _ensured = null;
function ensureSchema() {
  if (_ensured) return _ensured;
  _ensured = (async () => {
    await query(`CREATE TABLE IF NOT EXISTS notifications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type text NOT NULL DEFAULT 'system',
      title text NOT NULL,
      message text,
      link text,
      read boolean NOT NULL DEFAULT false,
      read_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    // Defensive, in case the table pre-existed with a narrower shape.
    await query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link text`).catch(() => {});
    await query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at timestamptz`).catch(() => {});
    await query(`CREATE INDEX IF NOT EXISTS notifications_user_read_idx ON notifications (user_id, read)`).catch(() => {});
    // Opt-out columns (mirrors admin announcements); idempotent.
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_opt_out boolean NOT NULL DEFAULT false`).catch(() => {});
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS unsubscribe_token text`).catch(() => {});
  })().catch((e) => { _ensured = null; throw e; });
  return _ensured;
}

// Notify all users that `note` has just been published. `note` must carry
// id, title, slug and note_number. `baseUrl` is the public origin.
export async function notifyNotePublished({ note, baseUrl }) {
  if (!note) return;
  const path = canonicalPath(note);
  const title = 'New Research Note published';
  const message = note.title || 'A new Research Note is now available.';

  try {
    await ensureSchema();
  } catch (e) {
    console.error('[rn-notify] schema ensure failed:', e?.message);
    return; // without the schema we can neither insert nor safely query recipients
  }

  // 1) In-app notification for every user — a single bulk insert.
  try {
    await query(
      `INSERT INTO notifications (user_id, type, title, message, link, read, created_at)
       SELECT id, 'research_note', $1, $2, $3, false, now() FROM users`,
      [title, message, path]);
  } catch (e) {
    console.error('[rn-notify] in-app insert failed:', e?.message);
  }

  // 2) Email to non-opted-out users, each with a one-click unsubscribe link.
  if (!mailEnabled()) return;
  let recipients = [];
  try {
    ({ rows: recipients } = await query(
      `SELECT id, email, unsubscribe_token FROM users
        WHERE email_opt_out = false AND email IS NOT NULL AND email <> ''`));
  } catch (e) {
    console.error('[rn-notify] recipient query failed:', e?.message);
    return;
  }

  const site = String(baseUrl || '').replace(/\/$/, '');
  const url = `${site}${path}`;
  const contact = process.env.MAIL_CONTACT || 'PsychtrixWeb · psychtrixweb.online';

  for (const r of recipients) {
    if (!r.unsubscribe_token) {
      r.unsubscribe_token = randomBytes(18).toString('hex');
      try {
        await query('UPDATE users SET unsubscribe_token = $1 WHERE id = $2 AND unsubscribe_token IS NULL', [r.unsubscribe_token, r.id]);
      } catch { /* best effort */ }
    }
    const unsub = `${site}/api/unsubscribe/${r.unsubscribe_token}`;
    await sendMail({
      to: r.email,
      subject: `New Research Note: ${note.title}`,
      text:
`A new Research Note has just been published on PsychtrixWeb:

${note.title}

Read it here:
${url}

— ${contact}
You received this because you have a PsychtrixWeb account.
Unsubscribe: ${unsub}`,
      html:
`<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;max-width:620px">
  <p>A new Research Note has just been published on PsychtrixWeb:</p>
  <p style="font-size:18px;font-weight:600;color:#111827;margin:16px 0 4px">${esc(note.title)}</p>
  <p style="margin:18px 0"><a href="${esc(url)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Read the Research Note</a></p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">
  <p style="font-size:12px;color:#6b7280">${esc(contact)}<br>
  You received this because you have a PsychtrixWeb account.
  <a href="${esc(unsub)}" style="color:#6b7280">Unsubscribe</a>.</p>
</div>`,
    });
  }
}
