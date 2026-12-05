import { lazy, Suspense, useEffect, useState } from 'react';
import { useAnalysis } from './hooks/useAnalysis';
import DiscardDialog from './components/DiscardDialog';
import WorkspaceNavigation from './components/WorkspaceNavigation';
import Home from './pages/Home';
import WorkspaceStart from './pages/WorkspaceStart';

const WorkspaceAssistant = lazy(() => import('./components/WorkspaceAssistant'));
const Dashboard = lazy(() => import('./pages/Dashboard'));

export default function App() {
  const app = useAnalysis();
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const [discard, setDiscard] = useState(null);
  const [route, setRoute] = useState(() => window.location.pathname === '/dashboard' ? '/dashboard' : '/');
  const inWorkspace = route === '/dashboard' && Boolean(app.workspace);

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState(null, '', path);
    setRoute(path);
  }

  useEffect(() => {
    const onBack = () => setRoute(window.location.pathname === '/dashboard' ? '/dashboard' : '/');
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const dirty = Boolean(app.selection && app.after !== app.selection.source);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f6f8fb' : '#10101b');
    try { localStorage.setItem('codeimpact-theme', theme); } catch { /* Storage may be disabled. */ }
  }, [theme]);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [inWorkspace, route]);

  function guard(action) {
    if (dirty) setDiscard(() => action);
    else action();
  }

  return (
    <>
      <WorkspaceNavigation route={route} navigate={navigate}
        inWorkspace={inWorkspace} hasResults={Boolean(app.analysis)} busy={app.busy} theme={theme}
        toggleTheme={() => setTheme(current => current === 'dark' ? 'light' : 'dark')}
        onReset={() => guard(app.reset)} />
      <Suspense fallback={<main id="main-content" tabIndex={-1} className="workspace loading-workspace"><p className="status" role="status">Loading analysis workspace…</p></main>}>
        {route === '/dashboard' ? (
          inWorkspace ? <Dashboard {...app} theme={theme} select={id => guard(() => app.select(id))} startAddition={() => guard(app.startAddition)} />
            : <WorkspaceStart {...app} />
        ) : <Home enter={() => navigate('/dashboard')} />}
      </Suspense>
      {route === '/dashboard' && <Suspense fallback={null}>
        <WorkspaceAssistant key={app.analysis?.analysis_id ?? app.workspace?.repository.repository_id ?? 'workspace'}
          analysisId={app.analysis?.analysis_id} />
      </Suspense>}
      <DiscardDialog prompt={discard} onClose={() => setDiscard(null)} />
    </>
  );
}
