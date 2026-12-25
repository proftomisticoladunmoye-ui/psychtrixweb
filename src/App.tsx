import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useAuth } from './components/AuthProvider';
import { LoginForm } from './components/LoginForm';
import { LandingPage } from './components/LandingPage';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Footer } from './components/Footer';
import { AnalysisGuideButton } from './components/AnalysisGuideButton';

// Route-level code splitting: each module loads on first visit instead of
// shipping one 1.6 MB bundle before the login screen can even paint.
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const PublicSurvey = lazy(() => import('./components/PublicSurvey').then(m => ({ default: m.PublicSurvey })));
const EnhancedDataImport = lazy(() => import('./components/EnhancedDataImport').then(m => ({ default: m.EnhancedDataImport })));
const EnhancedCTTAnalysis = lazy(() => import('./components/EnhancedCTTAnalysis').then(m => ({ default: m.EnhancedCTTAnalysis })));
const ValidityAnalysisTabs = lazy(() => import('./components/ValidityAnalysisTabs'));
const EnhancedIRTAnalysis = lazy(() => import('./components/EnhancedIRTAnalysis').then(m => ({ default: m.EnhancedIRTAnalysis })));
const ReportGenerator = lazy(() => import('./components/ReportGenerator').then(m => ({ default: m.ReportGenerator })));
const Settings = lazy(() => import('./components/Settings').then(m => ({ default: m.Settings })));
const EnhancedAdaptiveTesting = lazy(() => import('./components/EnhancedAdaptiveTesting').then(m => ({ default: m.EnhancedAdaptiveTesting })));
const EnhancedPsychometricsSandbox = lazy(() => import('./components/PublicationGradeSandbox').then(m => ({ default: m.EnhancedPsychometricsSandbox })));
const CulturalAdaptation = lazy(() => import('./components/CulturalAdaptation').then(m => ({ default: m.CulturalAdaptation })));
const Help = lazy(() => import('./components/Help').then(m => ({ default: m.Help })));
const EnhancedPathAnalysis = lazy(() => import('./components/EnhancedPathAnalysis').then(m => ({ default: m.EnhancedPathAnalysis })));
const CommunityForum = lazy(() => import('./components/CommunityForum').then(m => ({ default: m.CommunityForum })));
const PLSSEM = lazy(() => import('./components/PLSSEM').then(m => ({ default: m.PLSSEM })));
const NetworkAnalysis = lazy(() => import('./components/NetworkAnalysis').then(m => ({ default: m.NetworkAnalysis })));
const About = lazy(() => import('./components/About').then(m => ({ default: m.About })));
const ResearchNotesAdmin = lazy(() => import('./components/ResearchNotesAdmin').then(m => ({ default: m.ResearchNotesAdmin })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));

const ViewLoader = () => (
  <div className="flex items-center justify-center py-24">
    <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
  </div>
);

export type ViewType = 'dashboard' | 'data-import' | 'ctt-analysis' | 'validity-analysis' | 'irt-analysis' | 'path-analysis' | 'pls-sem' | 'adaptive-testing' | 'network-analysis' | 'sandbox' | 'cultural-adaptation' | 'forum' | 'reports' | 'settings' | 'help' | 'about' | 'admin' | 'admin-console';

// Public, no-account view of the full interactive Help/guides so prospective
// users can explore what the platform does before signing up.
function PublicHelpShell({ onHome, onSignIn, onGetStarted }: {
  onHome: () => void; onSignIn: () => void; onGetStarted: () => void;
}) {
  useEffect(() => {
    // Buttons inside Help that jump into an app view (e.g. the community forum)
    // prompt sign-up for signed-out visitors instead of silently doing nothing.
    const handler = () => onGetStarted();
    window.addEventListener('navigate', handler);
    return () => window.removeEventListener('navigate', handler);
  }, [onGetStarted]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200">
        <div className="max-w-screen-2xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button onClick={onHome} className="flex items-center gap-2.5" aria-label="Back to home">
            <img src="/icon-192.png" alt="PsychtrixWeb" className="w-8 h-8 rounded-full" />
            <span className="font-bold text-lg tracking-tight hidden sm:inline">
              <span className="text-gray-900">Psychtrix</span><span className="text-indigo-600">Web</span>
            </span>
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={onHome} className="text-sm font-medium text-gray-600 hover:text-gray-900 px-2 hidden sm:inline">← Back to home</button>
            <button onClick={onSignIn} className="text-sm font-medium text-gray-700 hover:text-gray-900 px-2">Sign in</button>
            <button onClick={onGetStarted} className="text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg px-4 py-2 transition">Create free account</button>
          </div>
        </div>
      </header>
      <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 overflow-auto">
        <div className="max-w-screen-2xl mx-auto">
          <div className="mb-6 rounded-xl border border-indigo-100 bg-indigo-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <p className="text-sm text-indigo-900">
              You're previewing the guides. <span className="font-semibold">Create a free account</span> to import data and run these analyses.
            </p>
            <button onClick={onGetStarted} className="self-start sm:self-auto text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg px-4 py-2 transition whitespace-nowrap">
              Get started free
            </button>
          </div>
          <Suspense fallback={<ViewLoader />}>
            <Help />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

function App() {
  const { user, loading } = useAuth();
  const [showLogin, setShowLogin] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [publicView, setPublicView] = useState<'help' | null>(null);
  const [currentView, setCurrentView] = useState<ViewType>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [chartsReady, setChartsReady] = useState(false);

  useEffect(() => {
    const handleNavigate = (event: any) => {
      setCurrentView(event.detail as ViewType);
    };
    window.addEventListener('navigate', handleNavigate);
    return () => window.removeEventListener('navigate', handleNavigate);
  }, []);

  // Register all Chart.js pieces once a user is signed in, before any chart view
  // renders. Deferring it keeps Chart.js off the signed-out critical path.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    import('./chartSetup').then(() => { if (alive) setChartsReady(true); });
    return () => { alive = false; };
  }, [user]);

  // Public survey route: /survey/:token — no auth required
  const surveyMatch = window.location.pathname.match(/^\/survey\/([^/]+)$/);
  if (surveyMatch) {
    return (
      <Suspense fallback={<ViewLoader />}>
        <PublicSurvey token={surveyMatch[1]} />
      </Suspense>
    );
  }

  // Show loading spinner while checking auth
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading Psychtrix Web...</p>
        </div>
      </div>
    );
  }

  // Signed-out visitors land on the marketing page; the CTAs open the auth form.
  // They can also browse the full interactive Help/guides without an account.
  // Authenticated access to the database is still required for the app itself.
  if (!user) {
    const openSignup = () => { setAuthMode('signup'); setShowLogin(true); };
    const openSignin = () => { setAuthMode('login'); setShowLogin(true); };
    if (showLogin) {
      return (
        <LoginForm
          initialMode={authMode}
          onBack={() => setShowLogin(false)}
          onSuccess={() => setShowLogin(false)}
        />
      );
    }
    if (publicView === 'help') {
      return (
        <PublicHelpShell
          onHome={() => setPublicView(null)}
          onSignIn={openSignin}
          onGetStarted={openSignup}
        />
      );
    }
    return (
      <LandingPage
        onSignIn={openSignin}
        onGetStarted={openSignup}
        onOpenHelp={() => setPublicView('help')}
      />
    );
  }

  // Signed in: wait until Chart.js is registered so chart views never render
  // against an empty registry (which previously white-screened the tab).
  if (!chartsReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading Psychtrix Web...</p>
        </div>
      </div>
    );
  }

  const renderCurrentView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard onNavigate={setCurrentView} />;
      case 'data-import':
        return <EnhancedDataImport />;
      case 'ctt-analysis':
        return <EnhancedCTTAnalysis />;
      case 'validity-analysis':
        return <ValidityAnalysisTabs />;
      case 'irt-analysis':
        return <EnhancedIRTAnalysis />;
      case 'path-analysis':
        return <EnhancedPathAnalysis />;
      case 'pls-sem':
        return <PLSSEM />;
      case 'adaptive-testing':
        return <EnhancedAdaptiveTesting />;
      case 'network-analysis':
        return <NetworkAnalysis />;
      case 'sandbox':
        return <EnhancedPsychometricsSandbox />;
      case 'cultural-adaptation':
        return <CulturalAdaptation />;
      case 'forum':
        return <CommunityForum />;
      case 'reports':
        return <ReportGenerator />;
      case 'settings':
        return <Settings />;
      case 'help':
        return <Help />;
      case 'about':
        return <About />;
      case 'admin':
        return <ResearchNotesAdmin />;
      case 'admin-console':
        return <AdminDashboard currentUserId={user?.id} />;
      default:
        return <Dashboard onNavigate={setCurrentView} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Sidebar
        currentView={currentView}
        onViewChange={setCurrentView}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        isEditor={!!(user?.is_editor || user?.is_admin)}
        isAdmin={!!user?.is_admin}
      />

      <div className={`min-h-screen flex flex-col transition-all duration-300 ${
        sidebarCollapsed ? 'ml-0 lg:ml-16' : 'ml-0 lg:ml-64'
      }`}>
        <Header
          onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
          sidebarCollapsed={sidebarCollapsed}
          onNavigate={setCurrentView}
          user={user}
          onShowLogin={() => setShowLogin(true)}
          currentView={currentView}
        />

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 overflow-auto">
          <div className="max-w-screen-2xl mx-auto">
            <AnalysisGuideButton view={currentView} />
            <Suspense fallback={<ViewLoader />}>
              {renderCurrentView()}
            </Suspense>
          </div>
        </main>

        <Footer />
      </div>
    </div>
  );
}

export default App;