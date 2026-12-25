import React, { useState } from 'react';
import {
  BarChart3, Activity, LayoutGrid, Share2, Triangle, ShieldCheck,
  Upload, SlidersHorizontal, Play, Download, Check, ArrowRight,
  Menu, X,
} from 'lucide-react';

interface LandingPageProps {
  onSignIn: () => void;
  onGetStarted: () => void;
  /** Open the full interactive Help/guides without an account. */
  onOpenHelp: () => void;
}

const display = "font-['Space_Grotesk',system-ui,sans-serif]";

// Logistic ICC helper ---------------------------------------------------------
const Pr = (a: number, b: number, c: number, th: number) =>
  c + (1 - c) / (1 + Math.exp(-1.7 * a * (th - b)));
function iccPath(a: number, b: number, c: number, box: { x: number; y: number; w: number; h: number }) {
  let d = '';
  for (let i = 0; i <= 60; i++) {
    const th = -3 + (6 * i) / 60;
    const px = box.x + ((th + 3) / 6) * box.w;
    const py = box.y + box.h - Pr(a, b, c, th) * box.h;
    d += (i ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1) + ' ';
  }
  return d;
}

const Logo = ({ className = 'w-9 h-9' }: { className?: string }) => (
  <img src="/icon-512.png" alt="PsychtrixWeb" className={`${className} rounded-full`} />
);
const Wordmark = () => (
  <span className={`${display} font-bold text-[19px] tracking-tight`}>
    <span className="text-white">Psychtrix</span><span className="text-[#8b7bff]">Web</span>
  </span>
);

export function LandingPage({ onSignIn, onGetStarted, onOpenHelp }: LandingPageProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-[#0b1330]" style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>

      {/* ================= NAV ================= */}
      <header className="sticky top-0 z-50 bg-[#0b1020]/90 backdrop-blur border-b border-white/10">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="leading-none">
              <Wordmark />
              <div className="text-[11px] text-slate-400 mt-1 hidden sm:block">Psychometric Analysis Platform</div>
            </div>
          </div>
          <nav className="hidden lg:flex items-center gap-8 text-[15px] text-slate-300">
            <a href="#methods" className="hover:text-white transition">Methods</a>
            <a href="#outputs" className="hover:text-white transition">Outputs</a>
            <a href="/research-notes" className="hover:text-white transition">Research Notes</a>
            <button onClick={onOpenHelp} className="hover:text-white transition">Guides</button>
            <a href="#cta" className="hover:text-white transition">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <button onClick={onSignIn} className="hidden sm:inline text-[15px] font-medium text-white hover:text-slate-200 px-2">Sign in</button>
            <button onClick={onGetStarted} className="text-[15px] font-semibold text-white rounded-lg px-4 py-2 bg-gradient-to-b from-[#6d5cf6] to-[#5a49e6] shadow-[0_8px_22px_-8px_rgba(90,73,230,.75)] hover:-translate-y-px transition">Start free</button>
            <button onClick={() => setMenuOpen(!menuOpen)} className="lg:hidden text-white p-1" aria-label="Menu">
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="lg:hidden bg-[#0b1020] border-t border-white/10 px-5 py-4 flex flex-col gap-3 text-slate-300">
            <a href="#methods" onClick={() => setMenuOpen(false)} className="py-1 hover:text-white">Methods</a>
            <a href="#outputs" onClick={() => setMenuOpen(false)} className="py-1 hover:text-white">Outputs</a>
            <a href="/research-notes" className="py-1 hover:text-white">Research Notes</a>
            <button onClick={() => { setMenuOpen(false); onOpenHelp(); }} className="text-left py-1 hover:text-white">Guides</button>
            <a href="#cta" onClick={() => setMenuOpen(false)} className="py-1 hover:text-white">Pricing</a>
            <button onClick={onSignIn} className="text-left py-1 text-white font-medium">Sign in</button>
          </nav>
        )}
      </header>

      {/* ================= HERO ================= */}
      <section id="top" className="relative overflow-hidden bg-[#0b1020]"
        style={{ background: 'radial-gradient(900px 480px at 85% -8%, rgba(47,211,192,.14), transparent 60%), radial-gradient(760px 520px at 6% 6%, rgba(123,108,246,.22), transparent 58%), linear-gradient(180deg,#080d20,#0e1636)' }}>
        <div className="absolute inset-0 opacity-50 pointer-events-none"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px)', backgroundSize: '34px 34px', maskImage: 'radial-gradient(900px 600px at 70% 30%,#000,transparent 80%)' }} />
        <div className="relative max-w-[1220px] mx-auto px-5 sm:px-8 grid lg:grid-cols-[0.92fr_1.08fr] gap-12 items-center py-14 lg:py-20">
          {/* copy */}
          <div>
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#2fd3c0] bg-[#2fd3c0]/10 border border-[#2fd3c0]/25 rounded-full px-3 py-1.5 mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2fd3c0]" /> The psychometric workspace
            </span>
            <h1 className={`${display} text-white font-semibold text-[40px] sm:text-[52px] leading-[1.05] tracking-tight mb-5`}>
              Turn responses into <span className="text-[#8b7bff]">published findings.</span>
            </h1>
            <p className="text-slate-300 text-[18px] leading-relaxed max-w-[32em] mb-8">
              A complete measurement workspace for classical test theory, item response theory, factor analysis, SEM and PLS‑SEM — from data to defensible results, right in your browser.
            </p>
            <div className="flex flex-wrap gap-3 mb-7">
              <button onClick={onGetStarted} className="inline-flex items-center gap-2 text-white font-semibold rounded-xl px-6 py-3.5 bg-gradient-to-b from-[#6d5cf6] to-[#5a49e6] shadow-[0_10px_28px_-8px_rgba(90,73,230,.8)] hover:-translate-y-px transition">
                Start analysing free <ArrowRight className="w-4 h-4" />
              </button>
              <a href="#methods" className="inline-flex items-center text-white font-semibold rounded-xl px-6 py-3.5 bg-white/5 border border-white/10 hover:bg-white/10 transition">
                Explore the methods
              </a>
            </div>
            <button onClick={onOpenHelp} className="inline-flex items-center gap-1.5 text-[14px] text-slate-300 hover:text-white mb-7 transition">
              Prefer to look first? Browse the full guides — no sign‑up needed <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-slate-400">
              {['Validated engines', 'Works in the browser', 'APA‑ready outputs'].map(t => (
                <span key={t} className="inline-flex items-center gap-2"><Check className="w-4 h-4 text-[#2fd3c0]" />{t}</span>
              ))}
            </div>
          </div>

          {/* app-window visual */}
          <HeroWorkspace />
        </div>

        {/* method chip bar */}
        <div className="relative border-t border-white/10 bg-[#080d20]/40">
          <div className="max-w-[1220px] mx-auto px-5 sm:px-8 py-5 flex items-center gap-3 flex-wrap">
            <span className="text-[13px] text-slate-400 mr-1">Explore methods:</span>
            {['Reliability & CTT', 'IRT 1PL–4PL', 'EFA / CFA', 'SEM & Path', 'PLS‑SEM', 'DIF', 'Network psychometrics'].map(c => (
              <span key={c} className="text-[13px] text-slate-200 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5">{c}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ================= METHODS ================= */}
      <section id="methods" className="max-w-[1220px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
        <SectionHead kicker="One workspace, many methods" title="The methods your study actually needs"
          lead="From reliability checks to full structural models, each method is implemented in a connected workflow with the diagnostics and outputs researchers expect." />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          <MethodCard accent="#7c6cf6" wash="#efeefe" icon={<BarChart3 className="w-5 h-5" style={{ color: '#7c6cf6' }} />}
            title="Classical test theory" desc="Evaluate internal consistency and item quality using established CTT methods."
            tags={["Cronbach's α", "McDonald's ω", 'Item‑total', 'Split‑half']} />
          <MethodCard accent="#2fd3c0" wash="#e8faf7" icon={<Activity className="w-5 h-5" style={{ color: '#13b7a5' }} />}
            title="Item response theory" desc="Model item performance and test information with modern IRT models."
            tags={['1PL', '2PL', '3PL', '4PL', 'ICC', 'Information']} />
          <MethodCard accent="#f5b544" wash="#fdf4e3" icon={<LayoutGrid className="w-5 h-5" style={{ color: '#d99413' }} />}
            title="Factor analysis" desc="Explore and confirm the underlying factor structure of your measures."
            tags={['EFA', 'CFA', 'Factor retention']} />
          <MethodCard accent="#5a49e6" wash="#eceafe" icon={<Share2 className="w-5 h-5" style={{ color: '#5a49e6' }} />}
            title="SEM & path analysis" desc="Model complex relationships among latent and observed variables with SEM and path models."
            tags={['SEM', 'Path analysis', 'Model fit', 'Indirect effects']} />
          <MethodCard accent="#ff6e86" wash="#ffecef" icon={<Triangle className="w-5 h-5" style={{ color: '#ef4d68' }} />}
            title="PLS‑SEM" desc="Estimate and predict relationships with variance‑based SEM for exploratory and applied studies."
            tags={['Bootstrapping', 'Blindfolding', 'IPMA', 'MGA']} />
          <MethodCard accent="#2fd3c0" wash="#e8faf7" icon={<ShieldCheck className="w-5 h-5" style={{ color: '#13b7a5' }} />}
            title="Validity & DIF" desc="Gather validity evidence and examine measurement fairness across groups."
            tags={['Construct validity', 'HTMT', 'Invariance', 'DIF']} />
        </div>
      </section>

      {/* ================= WHY ================= */}
      <section id="why" className="bg-[#0b1020] text-white"
        style={{ background: 'radial-gradient(700px 400px at 90% 10%, rgba(123,108,246,.18),transparent 60%), linear-gradient(180deg,#0e1636,#080d20)' }}>
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
          <SectionHead dark kicker="Why researchers choose PsychtrixWeb" title="Numbers you can defend in review"
            lead="Built for rigorous analysis, transparent reporting and research‑ready outputs." />
          <div className="grid md:grid-cols-3 gap-5">
            <WhyCard big="r = .96–.998" bigColor="#2fd3c0" title="Illustrative validation benchmark"
              desc="Simulation‑tested engine benchmarks; recovery of known parameters depends on the model, sample size and data quality." />
            <WhyCard big="APA" bigColor="#8b7bff" title="Built for the write‑up"
              desc="Tables, model‑fit summaries, factor loadings and figures designed to drop straight into your manuscript." />
            <WhyCard big="Private" bigColor="#f5b544" title="Privacy by design"
              desc="Analyses run in your browser and work offline; results sync only to your own project space — you decide who can access, share or export." />
          </div>
        </div>
      </section>

      {/* ================= WORKFLOW ================= */}
      <section id="workflow" className="max-w-[1220px] mx-auto px-5 sm:px-8 py-20 lg:py-24">
        <SectionHead kicker="From data to findings" title="A clear path through every analysis" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { n: '01', icon: <Upload className="w-5 h-5" />, t: 'Import your data', d: 'Upload CSV data and set items, constructs and scoring options.' },
            { n: '02', icon: <SlidersHorizontal className="w-5 h-5" />, t: 'Specify the model', d: 'Choose the method — CTT, IRT, EFA/CFA, SEM, PLS‑SEM — and set key options.' },
            { n: '03', icon: <Play className="w-5 h-5" />, t: 'Run & interpret', d: 'Execute the analysis, then read model fit, estimates and diagnostics with guidance.' },
            { n: '04', icon: <Download className="w-5 h-5" />, t: 'Export', d: 'Download APA‑ready tables, publication figures and reproducible reports.' },
          ].map((s, i) => (
            <div key={s.n} className="relative bg-white border border-[#e1e8f5] rounded-2xl p-6">
              <div className="w-10 h-10 rounded-xl bg-[#efeefe] text-[#5a49e6] grid place-items-center mb-4">{s.icon}</div>
              <div className="text-[12px] font-medium text-[#5a49e6] mb-1 font-['Space_Grotesk',system-ui,sans-serif]">{s.n}</div>
              <h3 className="font-semibold text-[16px] mb-1.5">{s.t}</h3>
              <p className="text-[14px] text-[#46507a] leading-relaxed">{s.d}</p>
              {i < 3 && <ArrowRight className="hidden lg:block absolute -right-3 top-9 w-5 h-5 text-[#c2cee6]" />}
            </div>
          ))}
        </div>
      </section>

      {/* ================= OUTPUTS ================= */}
      <section id="outputs" className="max-w-[1220px] mx-auto px-5 sm:px-8 pb-20 lg:pb-24">
        <SectionHead kicker="See the results" title="Output that looks like your paper" />
        <div className="grid md:grid-cols-3 gap-5">
          <OutputCard title="Item characteristic & information curves"
            desc="Examine item behaviour and test precision across the ability range."
            svg={<IccPreview />} />
          <OutputCard title="Structural model with bootstrapped paths"
            desc="Estimate latent relationships, test indirect effects and report model fit."
            svg={<PathPreview />} />
          <OutputCard title="Discriminant validity / HTMT matrix"
            desc="Evaluate construct distinctness using HTMT and related evidence."
            svg={<HtmtPreview />} />
        </div>
        {/* quote band */}
        <div className="mt-12 rounded-2xl border border-[#e1e8f5] bg-white px-7 py-8 flex items-center gap-5">
          <span className={`${display} text-5xl text-[#7c6cf6] leading-none`}>“</span>
          <p className={`${display} text-[20px] sm:text-[23px] text-[#0b1330] leading-snug`}>
            One connected workflow — from measurement design to defensible results.
          </p>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section id="cta" className="relative overflow-hidden text-white"
        style={{ background: 'linear-gradient(120deg,#5a49e6,#3f32b8 55%,#1b2a6b)' }}>
        <div className="absolute inset-0 opacity-100 pointer-events-none"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px)', backgroundSize: '40px 40px', maskImage: 'radial-gradient(600px 300px at 80% 20%,#000,transparent)' }} />
        <div className="relative max-w-[1220px] mx-auto px-5 sm:px-8 py-20 text-center">
          <h2 className={`${display} text-[34px] sm:text-[42px] font-semibold mb-4`}>Your next study deserves better tools</h2>
          <p className="text-white/80 text-[18px] max-w-[34em] mx-auto mb-8">
            Create a free account and run your first analysis in minutes. No install, no license, no data leaving your browser.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button onClick={onGetStarted} className="inline-flex items-center gap-2 font-semibold rounded-xl px-6 py-3.5 bg-white text-[#5a49e6] shadow-[0_10px_30px_-10px_rgba(0,0,0,.4)] hover:-translate-y-px transition">
              Create your free account <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={onSignIn} className="inline-flex items-center font-semibold rounded-xl px-6 py-3.5 border border-white/40 text-white hover:bg-white/10 transition">
              Sign in
            </button>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="bg-[#080d20] text-slate-400">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8 pt-16 pb-8">
          <div className="grid md:grid-cols-[1.6fr_1fr_1fr_1fr_1fr] gap-8">
            <div>
              <div className="flex items-center gap-3 mb-4"><Logo className="w-8 h-8" /><Wordmark /></div>
              <p className="text-[14px] max-w-[26em]">A complete, browser‑based workspace for psychometric and measurement research.</p>
            </div>
            <FootCol head="Product" items={[
              { label: 'Overview', href: '#top' }, { label: 'Methods', href: '#methods' },
              { label: 'Workflow', href: '#workflow' }, { label: 'Outputs', href: '#outputs' },
            ]} />
            <FootCol head="Resources" items={[
              { label: 'Documentation', href: '/help' }, { label: 'Research Notes', href: '/research-notes' },
              { label: 'Interactive guides', onClick: onOpenHelp }, { label: 'FAQ', href: '/help#faq' },
            ]} />
            <FootCol head="Company" items={[
              { label: 'About', href: '/help#about' },
              { label: 'Contact', href: 'mailto:support@psychtrixweb.online' },
            ]} />
            <FootCol head="Legal" items={[
              { label: 'Privacy & data', href: '/help#privacy' },
              { label: 'Responsible use', href: '/help#responsible-use' },
            ]} />
          </div>
          <div className="border-t border-white/10 mt-10 pt-6 flex flex-col sm:flex-row justify-between gap-2 text-[13px]">
            <span>© {new Date().getFullYear()} PsychtrixWeb. All rights reserved.</span>
            <span>A Psychtrix Initiative Limited Product</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ---------- small building blocks ---------- */
function SectionHead({ kicker, title, lead, dark }: { kicker: string; title: string; lead?: string; dark?: boolean }) {
  return (
    <div className="max-w-[640px] mb-12">
      <div className="flex items-center gap-2.5 mb-3.5">
        <span className="w-6 h-[2px] rounded bg-[#6d5cf6]" />
        <span className={`text-[14px] font-semibold ${dark ? 'text-[#2fd3c0]' : 'text-[#5a49e6]'}`}>{kicker}</span>
      </div>
      <h2 className={`${display} text-[30px] sm:text-[38px] font-semibold tracking-tight mb-3 ${dark ? 'text-white' : 'text-[#0b1330]'}`}>{title}</h2>
      {lead && <p className={`text-[17px] leading-relaxed ${dark ? 'text-slate-400' : 'text-[#46507a]'}`}>{lead}</p>}
    </div>
  );
}

function MethodCard({ accent, wash, icon, title, desc, tags }:
  { accent: string; wash: string; icon: React.ReactNode; title: string; desc: string; tags: string[] }) {
  return (
    <div className="relative bg-white border border-[#e1e8f5] rounded-2xl p-6 pl-7 hover:-translate-y-0.5 hover:border-[#cfd9ee] transition">
      <span className="absolute left-0 top-6 bottom-6 w-[3px] rounded" style={{ background: accent }} />
      <div className="w-11 h-11 rounded-xl grid place-items-center mb-4" style={{ background: wash }}>{icon}</div>
      <h3 className="font-semibold text-[18px] mb-1.5">{title}</h3>
      <p className="text-[14.5px] text-[#46507a] leading-relaxed mb-3.5">{desc}</p>
      <div className="flex flex-wrap gap-2">
        {tags.map(t => <span key={t} className="text-[12px] text-[#46507a] bg-[#f3f6fc] border border-[#e1e8f5] rounded-md px-2.5 py-1">{t}</span>)}
      </div>
    </div>
  );
}

function WhyCard({ big, bigColor, title, desc }: { big: string; bigColor: string; title: string; desc: string }) {
  return (
    <div className="border border-white/10 rounded-2xl p-7 bg-white/[.025]">
      <div className={`${display} font-semibold text-[34px] tracking-tight mb-2`} style={{ color: bigColor }}>{big}</div>
      <h3 className="text-[18px] font-semibold text-white mb-2">{title}</h3>
      <p className="text-slate-400 text-[14.5px] leading-relaxed">{desc}</p>
    </div>
  );
}

function OutputCard({ title, desc, svg }: { title: string; desc: string; svg: React.ReactNode }) {
  return (
    <div className="bg-white border border-[#e1e8f5] rounded-2xl overflow-hidden">
      <div className="bg-[#0b1020] h-[172px] flex items-center justify-center p-3 border-b border-[#e1e8f5]">{svg}</div>
      <div className="p-5">
        <h3 className="font-semibold text-[16px] mb-1.5">{title}</h3>
        <p className="text-[13.5px] text-[#46507a] leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

function FootCol({ head, items }: { head: string; items: { label: string; href?: string; onClick?: () => void }[] }) {
  return (
    <div>
      <h4 className="text-white text-[13px] font-semibold mb-4">{head}</h4>
      <ul className="space-y-2.5">
        {items.map(i => (
          <li key={i.label}>
            {i.onClick
              ? <button onClick={i.onClick} className="text-[14px] text-left hover:text-white transition">{i.label}</button>
              : <a href={i.href} className="text-[14px] hover:text-white transition">{i.label}</a>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- hero workspace mock ---------- */
function HeroWorkspace() {
  const box = { x: 40, y: 12, w: 300, h: 128 };
  const curves = [
    { a: 1.34, b: -1.0, c: 0.0, col: '#2fd3c0', label: 'Item 5 (a = 1.34)' },
    { a: 1.02, b: 0.2, c: 0.0, col: '#8b7bff', label: 'Item 12 (a = 1.02)' },
    { a: 0.79, b: 1.0, c: 0.12, col: '#f5b544', label: 'Item 18 (a = 0.79)' },
  ];
  return (
    <div className="rounded-2xl border border-white/10 overflow-hidden shadow-[0_40px_80px_-36px_rgba(0,0,0,.75)]"
      style={{ background: 'linear-gradient(180deg,#0f1838,#0b1230)' }}>
      {/* top bar */}
      <div className="flex items-center gap-3 px-4 h-11 border-b border-white/10 bg-white/[.02]">
        <Logo className="w-5 h-5" />
        <Wordmark />
        <div className="ml-auto hidden sm:flex gap-4 text-[12px] text-slate-400">
          {['Project', 'Data', 'Analysis', 'Results', 'Reports'].map((t, i) => (
            <span key={t} className={i === 2 ? 'text-white font-medium' : ''}>{t}</span>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[112px_1fr] sm:grid-cols-[132px_1fr]">
        {/* sidebar */}
        <div className="border-r border-white/10 py-3 px-2 text-[12px] space-y-1">
          {['Overview', 'Data & Items', 'IRT Analysis', 'Model Fit', 'Results', 'Reports'].map(s => (
            <div key={s} className={`px-2.5 py-1.5 rounded-lg ${s === 'IRT Analysis' ? 'bg-[#6d5cf6]/20 text-white' : 'text-slate-400'}`}>{s}</div>
          ))}
        </div>
        {/* main */}
        <div className="p-3.5">
          <div className="text-[12px] text-slate-400 mb-2">Item Response Theory · <span className="text-slate-200">3PL · 24 items · N = 420</span></div>
          <div className="grid grid-cols-[1fr_118px] gap-3">
            {/* chart */}
            <div className="rounded-lg bg-[#0a0f24] border border-white/10 p-2">
              <svg viewBox="0 0 360 160" className="w-full">
                {/* grid */}
                {[0, 1, 2, 3].map(i => <line key={i} x1={box.x} y1={box.y + box.h * i / 3} x2={box.x + box.w} y2={box.y + box.h * i / 3} stroke="rgba(255,255,255,.07)" />)}
                {[-3, -1.5, 0, 1.5, 3].map(t => {
                  const px = box.x + ((t + 3) / 6) * box.w;
                  return <text key={t} x={px} y={box.y + box.h + 13} fill="#8795bd" fontSize="9" textAnchor="middle" fontFamily="monospace">{t}</text>;
                })}
                <text x={box.x + box.w / 2} y={box.y + box.h + 26} fill="#aeb8d8" fontSize="10" textAnchor="middle">θ (ability)</text>
                <text x="12" y={box.y + box.h / 2} fill="#aeb8d8" fontSize="10" textAnchor="middle" transform={`rotate(-90 12 ${box.y + box.h / 2})`}>P(θ)</text>
                {curves.map(c => <path key={c.label} d={iccPath(c.a, c.b, c.c, box)} fill="none" stroke={c.col} strokeWidth="2.4" strokeLinecap="round" />)}
              </svg>
            </div>
            {/* model fit */}
            <div className="rounded-lg bg-[#0a0f24] border border-white/10 p-2.5 text-[11px]">
              <div className="text-slate-400 mb-1.5">Model Fit · 3PL</div>
              {[['RMSEA', '0.034'], ['CFI', '0.982'], ['TLI', '0.979'], ['AIC', '10,915']].map(([k, v]) => (
                <div key={k} className="flex justify-between py-[3px]"><span className="text-slate-300">{k}</span><span className="text-[#2fd3c0]">{v}</span></div>
              ))}
              <div className="mt-2 text-center rounded-md bg-[#2fd3c0]/10 border border-[#2fd3c0]/25 text-[#2fd3c0] py-1.5 font-semibold">Good fit</div>
            </div>
          </div>
          {/* legend + key output */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2.5 text-[11px]">
            {curves.map(c => (
              <span key={c.label} className="inline-flex items-center gap-1.5 text-slate-300"><span className="w-3 h-[3px] rounded" style={{ background: c.col }} />{c.label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- output previews ---------- */
function IccPreview() {
  const box = { x: 34, y: 8, w: 270, h: 112 };
  const cs = [{ a: 1.3, b: -1, c: 0, col: '#2fd3c0' }, { a: 1.0, b: 0.2, c: 0, col: '#8b7bff' }, { a: 0.8, b: 1.2, c: 0.1, col: '#f5b544' }];
  return (
    <svg viewBox="0 0 320 136" className="w-full h-full">
      {[0, 1, 2, 3].map(i => <line key={i} x1={box.x} y1={box.y + box.h * i / 3} x2={box.x + box.w} y2={box.y + box.h * i / 3} stroke="rgba(255,255,255,.08)" />)}
      <text x="10" y={box.y + box.h / 2} fill="#aeb8d8" fontSize="9" textAnchor="middle" transform={`rotate(-90 10 ${box.y + box.h / 2})`}>P(θ)</text>
      {[-3, 0, 3].map(t => <text key={t} x={box.x + ((t + 3) / 6) * box.w} y={box.y + box.h + 12} fill="#8795bd" fontSize="8" textAnchor="middle" fontFamily="monospace">{t}</text>)}
      {cs.map((c, i) => <path key={i} d={iccPath(c.a, c.b, c.c, box)} fill="none" stroke={c.col} strokeWidth="2.2" />)}
    </svg>
  );
}
function PathPreview() {
  return (
    <svg viewBox="0 0 320 136" className="w-full h-full">
      <defs><marker id="lp-a" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="#8795bd" /></marker></defs>
      <line x1="78" y1="40" x2="140" y2="64" stroke="#8795bd" strokeWidth="1.5" markerEnd="url(#lp-a)" />
      <line x1="78" y1="96" x2="140" y2="72" stroke="#8795bd" strokeWidth="1.5" markerEnd="url(#lp-a)" />
      <line x1="180" y1="68" x2="238" y2="68" stroke="#8795bd" strokeWidth="1.5" markerEnd="url(#lp-a)" />
      <text x="104" y="46" fill="#2fd3c0" fontSize="11" fontFamily="monospace">.62</text>
      <text x="104" y="96" fill="#2fd3c0" fontSize="11" fontFamily="monospace">.49</text>
      <text x="203" y="60" fill="#2fd3c0" fontSize="11" fontFamily="monospace">.71</text>
      {[['F1', 52, 40, '#8b7bff'], ['F2', 52, 96, '#8b7bff'], ['F3', 160, 68, '#2fd3c0'], ['F4', 262, 68, '#f5b544']].map(([t, x, y, col]) => (
        <g key={t as string}>
          <circle cx={x as number} cy={y as number} r="18" fill="#0e1636" stroke={col as string} strokeWidth="2" />
          <text x={x as number} y={(y as number) + 4} fill="#eaeefa" fontSize="12" textAnchor="middle" fontFamily="'Space Grotesk'">{t}</text>
        </g>
      ))}
    </svg>
  );
}
function HtmtPreview() {
  const vals = [[1, .36, .52, .28], [.36, 1, .51, .33], [.52, .51, 1, .47], [.28, .33, .47, 1]];
  const labs = ['F1', 'F2', 'F3', 'F4']; const sz = 26, ox = 44, oy = 16;
  return (
    <svg viewBox="0 0 320 136" className="w-full h-full">
      {labs.map((l, i) => <text key={'r' + i} x={ox - 6} y={oy + i * sz + sz / 2 + 3} fill="#8795bd" fontSize="9" textAnchor="end">{l}</text>)}
      {labs.map((l, i) => <text key={'c' + i} x={ox + i * sz + sz / 2} y={oy - 4} fill="#8795bd" fontSize="9" textAnchor="middle">{l}</text>)}
      {vals.map((row, i) => row.map((v, j) => (
        <g key={i + '-' + j}>
          <rect x={ox + j * sz} y={oy + i * sz} width={sz - 3} height={sz - 3} rx="3"
            fill={i === j ? 'rgba(47,211,192,.22)' : `rgba(123,108,246,${(0.12 + Math.min(1, v) * 0.75).toFixed(2)})`}
            stroke={i === j ? '#2fd3c0' : 'none'} />
          <text x={ox + j * sz + (sz - 3) / 2} y={oy + i * sz + (sz - 3) / 2 + 3} fill="#eaeefa" fontSize="8.5" textAnchor="middle" fontFamily="monospace">{i === j ? '—' : v.toFixed(2)}</text>
        </g>
      )))}
      <text x={ox + 4 * sz + 14} y={oy + 16} fill="#2fd3c0" fontSize="10">HTMT</text>
      <text x={ox + 4 * sz + 14} y={oy + 30} fill="#8795bd" fontSize="9">&lt; .85</text>
    </svg>
  );
}
