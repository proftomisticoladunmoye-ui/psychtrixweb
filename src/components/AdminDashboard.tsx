import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Users, UserPlus, Activity, BarChart3, Database, MessageCircle, FileText,
  Download, Search, Send, Mail, ShieldCheck, Shield, Loader2, RefreshCw, Info, AlertTriangle,
  Newspaper, CalendarClock, CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '../lib/supabase';

type Tab = 'overview' | 'users' | 'announce' | 'newsletter';

interface Overview {
  totalUsers: number; newUsers7d: number; newUsers30d: number;
  active7d: number; active30d: number; logins7d: number; optedOut: number;
  totalAnalyses: number; totalDatasets: number; totalForumPosts: number; totalNotes: number;
  signupsSeries: { d: string; n: number }[];
  loginsSeries: { d: string; n: number }[];
  mailConfigured: boolean;
}
interface AdminUser {
  id: string; email: string; created_at: string; is_admin: boolean; is_editor: boolean;
  email_opt_out: boolean; last_seen: string | null; dataset_count: number; analysis_count: number;
}

const fmtDate = (s: string | null) => s ? new Date(s).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

function StatCard({ icon: Icon, label, value, sub, tone = 'blue' }: { icon: any; label: string; value: ReactNode; sub?: string; tone?: string }) {
  const tones: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700', emerald: 'bg-emerald-50 text-emerald-700',
    violet: 'bg-violet-50 text-violet-700', amber: 'bg-amber-50 text-amber-700', gray: 'bg-gray-100 text-gray-700',
  };
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex items-center gap-2">
        <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${tones[tone]}`}><Icon className="w-4 h-4" /></span>
        <span className="text-xs font-medium text-gray-500">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-bold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

// Tiny dependency-free bar chart for a 30-day daily series.
function MiniBars({ series, color }: { series: { d: string; n: number }[]; color: string }) {
  const max = Math.max(1, ...series.map((p) => p.n));
  return (
    <div className="flex items-end gap-0.5 h-24">
      {series.map((p) => (
        <div key={p.d} className="flex-1 group relative flex items-end" title={`${p.d}: ${p.n}`}>
          <div className={`w-full rounded-t ${color}`} style={{ height: `${(p.n / max) * 100}%`, minHeight: p.n ? 2 : 0 }} />
        </div>
      ))}
    </div>
  );
}

export function AdminDashboard({ currentUserId }: { currentUserId?: string }) {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-blue-600" /> Admin Console</h1>
        <p className="text-sm text-gray-500 mt-0.5">Usage, your registered users, and announcements — all first-party data for this app.</p>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        {([['overview', 'Overview', BarChart3], ['users', 'Users', Users], ['announce', 'Announcements', Mail], ['newsletter', 'Newsletter', Newspaper]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border-b-2 -mb-px transition ${
              tab === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            <Icon className="w-4 h-4" />{label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <OverviewTab />}
      {tab === 'users' && <UsersTab currentUserId={currentUserId} />}
      {tab === 'announce' && <AnnounceTab />}
      {tab === 'newsletter' && <NewsletterTab />}
    </div>
  );
}

function OverviewTab() {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true); setErr(null);
    const { status, body } = await apiRequest('/admin/overview');
    if (status === 200) setData(body);
    else setErr(body?.error || (status === 403 ? 'Admin access required.' : 'Could not load analytics.'));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  if (loading) return <Centered><Loader2 className="w-6 h-6 animate-spin text-blue-600" /></Centered>;
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex justify-end"><button onClick={load} className="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Users} label="Registered users" value={data.totalUsers} tone="blue" />
        <StatCard icon={UserPlus} label="New (30 days)" value={data.newUsers30d} sub={`${data.newUsers7d} in the last 7 days`} tone="emerald" />
        <StatCard icon={Activity} label="Active users (30d)" value={data.active30d} sub={`${data.active7d} active in 7 days`} tone="violet" />
        <StatCard icon={Activity} label="Sign-ins (7 days)" value={data.logins7d} tone="amber" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-800 mb-2">New sign-ups · last 30 days</p>
          <MiniBars series={data.signupsSeries} color="bg-blue-500" />
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-800 mb-2">Sign-ins (visits) · last 30 days</p>
          <MiniBars series={data.loginsSeries} color="bg-violet-500" />
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={BarChart3} label="Analyses run" value={data.totalAnalyses} tone="gray" />
        <StatCard icon={Database} label="Datasets" value={data.totalDatasets} tone="gray" />
        <StatCard icon={MessageCircle} label="Forum posts" value={data.totalForumPosts} tone="gray" />
        <StatCard icon={FileText} label="Research notes" value={data.totalNotes} tone="gray" />
      </div>
      <Notice tone="info">
        “Visits” here means sign-ins by your registered users (each login is counted). Anonymous page views aren’t tracked yet — say the word and I can add a privacy-friendly visit counter.
      </Notice>
    </div>
  );
}

function UsersTab({ currentUserId }: { currentUserId?: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const limit = 50;

  const load = async (o = offset, q = search) => {
    setLoading(true);
    const { status, body } = await apiRequest(`/admin/users?search=${encodeURIComponent(q)}&limit=${limit}&offset=${o}`);
    if (status === 200) { setUsers(body.users); setTotal(body.total); }
    setLoading(false);
  };
  useEffect(() => { load(0, search); /* eslint-disable-next-line */ }, []);

  const runSearch = () => { setOffset(0); load(0, search); };

  const toggleRole = async (u: AdminUser, field: 'is_admin' | 'is_editor') => {
    setBusyId(u.id);
    const { status, body } = await apiRequest(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ [field]: !u[field] }) });
    if (status === 200) setUsers((list) => list.map((x) => x.id === u.id ? { ...x, ...body.user } : x));
    else alert(body?.error || 'Could not update role.');
    setBusyId(null);
  };

  const exportCsv = async () => {
    const token = localStorage.getItem('ptx_token');
    const res = await fetch('/api/admin/users.csv', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) { alert('Export failed.'); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'psychtrixweb-users.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-48">
          <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            placeholder="Search by email…" className="w-full pl-8 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400 focus:border-blue-400" />
        </div>
        <button onClick={runSearch} className="px-3 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">Search</button>
        <button onClick={exportCsv} className="px-3 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5"><Download className="w-4 h-4" /> Export CSV</button>
      </div>
      <p className="text-xs text-gray-500">{total} user{total === 1 ? '' : 's'} total</p>

      <div className="overflow-x-auto border border-gray-200 rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left font-medium px-3 py-2">Email</th>
              <th className="text-left font-medium px-3 py-2">Joined</th>
              <th className="text-left font-medium px-3 py-2">Last sign-in</th>
              <th className="text-right font-medium px-3 py-2">Datasets</th>
              <th className="text-right font-medium px-3 py-2">Analyses</th>
              <th className="text-left font-medium px-3 py-2">Roles</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center"><Loader2 className="w-5 h-5 animate-spin text-blue-600 inline" /></td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-400">No users found.</td></tr>
            ) : users.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-3 py-2">
                  <span className="text-gray-900">{u.email}</span>
                  {u.email_opt_out && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">opted out</span>}
                </td>
                <td className="px-3 py-2 text-gray-600">{fmtDate(u.created_at)}</td>
                <td className="px-3 py-2 text-gray-600">{fmtDate(u.last_seen)}</td>
                <td className="px-3 py-2 text-right text-gray-700">{u.dataset_count}</td>
                <td className="px-3 py-2 text-right text-gray-700">{u.analysis_count}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <RoleChip active={u.is_admin} onClick={() => toggleRole(u, 'is_admin')} busy={busyId === u.id} icon={ShieldCheck} label="Admin"
                      disabled={u.id === currentUserId && u.is_admin} />
                    <RoleChip active={u.is_editor} onClick={() => toggleRole(u, 'is_editor')} busy={busyId === u.id} icon={Shield} label="Editor" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > limit && (
        <div className="flex items-center justify-between text-sm">
          <button disabled={offset === 0} onClick={() => { const o = Math.max(0, offset - limit); setOffset(o); load(o); }}
            className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 disabled:opacity-40">Previous</button>
          <span className="text-gray-500">{offset + 1}–{Math.min(offset + limit, total)} of {total}</span>
          <button disabled={offset + limit >= total} onClick={() => { const o = offset + limit; setOffset(o); load(o); }}
            className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
}

function RoleChip({ active, onClick, busy, icon: Icon, label, disabled }: { active: boolean; onClick: () => void; busy: boolean; icon: any; label: string; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={busy || disabled} title={disabled ? 'You cannot remove your own admin access' : `Toggle ${label}`}
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border transition disabled:opacity-50 ${
        active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-500 border-gray-300 hover:border-gray-400'}`}>
      <Icon className="w-3 h-3" />{label}
    </button>
  );
}

function AnnounceTab() {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'active_30' | 'inactive_30'>('all');
  const [count, setCount] = useState<number | null>(null);
  const [mailConfigured, setMailConfigured] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const loadPreview = async (a = audience) => {
    const { status, body } = await apiRequest(`/admin/announce/preview?audience=${a}`);
    if (status === 200) { setCount(body.count); setMailConfigured(body.mailConfigured); }
  };
  const loadHistory = async () => {
    const { status, body } = await apiRequest('/admin/announcements');
    if (status === 200) setHistory(body.announcements || []);
  };
  useEffect(() => { loadPreview(); loadHistory(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { loadPreview(audience); /* eslint-disable-next-line */ }, [audience]);

  const send = async (test: boolean) => {
    if (!subject.trim() || !body.trim()) { setResult('Add a subject and a message first.'); return; }
    if (!test && !window.confirm(`Send this announcement to ${count ?? '…'} user(s)? Each email includes a working unsubscribe link.`)) return;
    setSending(true); setResult(null);
    const { status, body: res } = await apiRequest('/admin/announce', { method: 'POST', body: JSON.stringify({ subject, body, audience, test }) });
    if (status === 200) {
      setResult(test ? `Test sent to you (${res.sent} sent, ${res.failed} failed).` : `Done — ${res.sent} sent, ${res.failed} failed of ${res.recipients}.`);
      if (!test) loadHistory();
    } else setResult(res?.error || 'Send failed.');
    setSending(false);
  };

  const audiences = useMemo(() => ([
    { id: 'all', label: 'All users' },
    { id: 'active_30', label: 'Active (last 30 days)' },
    { id: 'inactive_30', label: 'Inactive — win them back' },
  ] as const), []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-3">
        {!mailConfigured && (
          <Notice tone="warn">Email isn’t configured on the server yet. Set <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code> and <code>SMTP_PASS</code> (and optionally <code>MAIL_CONTACT</code>) in your Render environment, then sends will work.</Notice>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Audience</label>
          <div className="flex flex-wrap gap-2">
            {audiences.map((a) => (
              <button key={a.id} onClick={() => setAudience(a.id)}
                className={`px-3 py-1.5 rounded-lg text-sm border transition ${audience === a.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'}`}>
                {a.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-1">{count == null ? 'Counting…' : <><strong>{count}</strong> recipient{count === 1 ? '' : 's'}</>} (opted-out users are always excluded).</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160}
            placeholder="e.g. What’s new in PsychtrixWeb this month"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400 focus:border-blue-400" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10}
            placeholder={'Hi there,\n\nWe just shipped step-by-step guides for every analysis, a faster SEM builder, and more.\n\nSign back in to try them: https://www.psychtrixweb.online\n\n— The PsychtrixWeb team'}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400 focus:border-blue-400 font-mono" />
          <p className="text-xs text-gray-400 mt-1">Plain text with line breaks. An unsubscribe link and your contact line are added automatically.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => send(false)} disabled={sending || !mailConfigured}
            className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5 disabled:opacity-50">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send to {count ?? '…'}
          </button>
          <button onClick={() => send(true)} disabled={sending || !mailConfigured}
            className="px-4 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50">Send test to me</button>
          {result && <span className="text-sm text-gray-600">{result}</span>}
        </div>
        <Notice tone="info">
          Emails go only to your own registered users, never a purchased or scraped list. Everyone can unsubscribe in one click and is then skipped on future sends — that keeps you compliant and keeps your sender reputation healthy.
        </Notice>
      </div>

      <div>
        <p className="text-sm font-semibold text-gray-800 mb-2">Recent announcements</p>
        {history.length === 0 ? <p className="text-sm text-gray-400">None sent yet.</p> : (
          <ul className="space-y-2">
            {history.map((h, i) => (
              <li key={i} className="bg-white border border-gray-200 rounded-lg p-2.5 text-sm">
                <p className="font-medium text-gray-800 truncate">{h.subject}</p>
                <p className="text-xs text-gray-500">{fmtDate(h.created_at)} · {h.audience} · {h.sent}/{h.recipients} sent{h.failed ? ` · ${h.failed} failed` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface NewsletterStatus {
  enabled: boolean; send_dow: number; send_hour: number; dowLabel: string;
  lastSentAt: string | null; lastSentWeek: string | null; nextRun: string | null;
  recipientCount: number; mailConfigured: boolean;
  currentTip: { tool: string; title: string; body: string };
  history: { week: string; kind: string; subject: string; recipients: number; sent: number; failed: number; created_at: string }[];
}

const DOW_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtDateTime = (s: string | null) => s ? new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function NewsletterTab() {
  const [data, setData] = useState<NewsletterStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<'test' | 'now' | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setErr(null);
    const { status, body } = await apiRequest('/admin/newsletter');
    if (status === 200) setData(body);
    else setErr(body?.error || (status === 403 ? 'Admin access required.' : 'Could not load newsletter settings.'));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const saveSettings = async (patch: Partial<Pick<NewsletterStatus, 'enabled' | 'send_dow' | 'send_hour'>>) => {
    if (!data) return;
    setSaving(true); setResult(null);
    const prev = data;
    setData({ ...data, ...patch }); // optimistic
    const { status, body } = await apiRequest('/admin/newsletter/settings', { method: 'POST', body: JSON.stringify(patch) });
    if (status === 200) setData((d) => d ? { ...d, ...body } : d);
    else { setData(prev); setResult(body?.error || 'Could not save.'); }
    setSaving(false);
  };

  const sendTest = async () => {
    setBusy('test'); setResult(null);
    const { status, body } = await apiRequest('/admin/newsletter/test', { method: 'POST', body: '{}' });
    setResult(status === 200 ? `Test sent to you (${body.sentTo}). Check your inbox, then enable the weekly send below.` : (body?.error || 'Test failed.'));
    setBusy(null);
  };

  const sendNow = async () => {
    if (!data) return;
    if (!window.confirm(`Send this week’s newsletter now to ${data.recipientCount} user(s)? Each email includes a one-click unsubscribe link. This also counts as this week’s send, so the automatic one won’t duplicate it.`)) return;
    setBusy('now'); setResult(null);
    const { status, body } = await apiRequest('/admin/newsletter/send-now', { method: 'POST', body: '{}' });
    if (status === 200) { setResult(`Done — ${body.sent} sent, ${body.failed} failed of ${body.recipients}.`); load(); }
    else setResult(body?.error || 'Send failed.');
    setBusy(null);
  };

  if (loading) return <Centered><Loader2 className="w-6 h-6 animate-spin text-blue-600" /></Centered>;
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!data.mailConfigured && (
          <Notice tone="warn">Email isn’t configured on the server yet. Set <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code> and <code>SMTP_PASS</code> (and optionally <code>MAIL_CONTACT</code>) in your Render environment, then the newsletter can send.</Notice>
        )}

        {/* Automation card */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5"><CalendarClock className="w-4 h-4 text-blue-600" /> Weekly automation</p>
              <p className="text-xs text-gray-500 mt-0.5">A branded tips-and-updates email goes out automatically each week to your registered users (opted-out users are always skipped).</p>
            </div>
            <button
              onClick={() => saveSettings({ enabled: !data.enabled })}
              disabled={saving || !data.mailConfigured}
              aria-pressed={data.enabled}
              title={data.enabled ? 'Automation is on — click to pause' : 'Automation is off — click to enable'}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition disabled:opacity-50 ${data.enabled ? 'bg-emerald-500' : 'bg-gray-300'}`}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${data.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </div>

          <div className={`text-sm font-medium ${data.enabled ? 'text-emerald-700' : 'text-gray-500'} flex items-center gap-1.5`}>
            {data.enabled ? <><CheckCircle2 className="w-4 h-4" /> On — next send {fmtDateTime(data.nextRun)}</> : <>Paused — turn on to start weekly sends</>}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Send day</label>
              <select value={data.send_dow} onChange={(e) => saveSettings({ send_dow: Number(e.target.value) })} disabled={saving}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400">
                {DOW_LABELS.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Hour (UTC)</label>
              <select value={data.send_hour} onChange={(e) => saveSettings({ send_hour: Number(e.target.value) })} disabled={saving}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-400">
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
              </select>
            </div>
            <p className="text-xs text-gray-500 pb-2">Reaches <strong>{data.recipientCount}</strong> user{data.recipientCount === 1 ? '' : 's'} · last sent {fmtDateTime(data.lastSentAt)}</p>
          </div>
        </div>

        {/* This week's content preview */}
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-gray-800 mb-2">This week’s tip <span className="text-xs font-normal text-gray-400">(rotates automatically)</span></p>
          <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">{data.currentTip.tool}</p>
            <p className="text-sm font-semibold text-gray-900 mt-0.5">{data.currentTip.title}</p>
            <p className="text-sm text-gray-600 mt-1 leading-relaxed">{data.currentTip.body}</p>
          </div>
          <p className="text-xs text-gray-400 mt-2">Each email also lists your most recent Research Note publications and a one-click unsubscribe link.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={sendTest} disabled={busy !== null || !data.mailConfigured}
            className="px-4 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Send test to me
          </button>
          <button onClick={sendNow} disabled={busy !== null || !data.mailConfigured}
            className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy === 'now' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send now to {data.recipientCount}
          </button>
          {result && <span className="text-sm text-gray-600">{result}</span>}
        </div>

        <Notice tone="info">
          Emails go only to your own registered users — never a purchased or scraped list. Everyone can unsubscribe in one click and is then skipped forever. “Send now” is the manual option for when you need to reach people between weekly sends.
        </Notice>
      </div>

      {/* Recent sends */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-gray-800">Recent sends</p>
          <button onClick={load} className="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>
        {data.history.length === 0 ? <p className="text-sm text-gray-400">None sent yet.</p> : (
          <ul className="space-y-2">
            {data.history.map((h, i) => (
              <li key={i} className="bg-white border border-gray-200 rounded-lg p-2.5 text-sm">
                <p className="font-medium text-gray-800 truncate">{h.subject}</p>
                <p className="text-xs text-gray-500">
                  {fmtDate(h.created_at)} · <span className="capitalize">{h.kind}</span> · {h.sent}/{h.recipients} sent{h.failed ? ` · ${h.failed} failed` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-center py-16">{children}</div>;
}
function Notice({ tone, children }: { tone: 'info' | 'warn' | 'error'; children: ReactNode }) {
  const map = {
    info: 'bg-blue-50 border-blue-200 text-blue-800', warn: 'bg-amber-50 border-amber-200 text-amber-900', error: 'bg-red-50 border-red-200 text-red-800',
  } as const;
  const Icon = tone === 'error' || tone === 'warn' ? AlertTriangle : Info;
  return <div className={`border rounded-lg p-3 text-sm flex gap-2 ${map[tone]}`}><Icon className="w-4 h-4 flex-shrink-0 mt-0.5" /><div>{children}</div></div>;
}
