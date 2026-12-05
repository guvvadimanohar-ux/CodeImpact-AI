import { ArrowLeft, ArrowUp, GitPullRequest, Menu, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export default function WorkspaceNavigation({ route, navigate, inWorkspace, hasResults, busy, onReset, theme, toggleTheme }) {
  const [ scrolled, setScrolled ] = useState(false);
  const mobile = useRef(null);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 520);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [inWorkspace]);

  const links = inWorkspace
    ? [['source-panel', 'Code'], ['dependency-graph', 'Graph'], ...(hasResults ? [['analysis-results', 'Results']] : [])]
    : route === '/dashboard' ? [['upload-title', 'Upload'], ['faq', 'Help']] : route === '/' ? [['project-overview', 'Overview']] : [];

  const renderLinks = () => links.map(([id, label]) => (
    <a key={id} href={'#' + id} onClick={() => { if (mobile.current) mobile.current.open = false; }}>{label}</a>
  ));

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/" className="brand" onClick={event => { event.preventDefault(); navigate('/'); }}>
            <span className="brand-icon"><GitPullRequest size={19} /></span> CodeImpact<span>AI</span>
          </a>
          <nav className="desktop-nav" aria-label="Page sections">{renderLinks()}</nav>
          <div className="header-actions">
            <button className="icon-button theme-toggle" type="button" onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {inWorkspace && <button className="button secondary small repository-button" type="button"
              onClick={onReset} disabled={Boolean(busy)}><ArrowLeft size={15} /><span>Change repository</span></button>}
            {route !== '/dashboard' && <button className="button secondary small" onClick={() => navigate('/dashboard')}>Dashboard</button>}
            {links.length > 0 && <details className="mobile-nav" ref={mobile}>
              <summary className="icon-button" aria-label="Page sections"><Menu size={18} /></summary>
              <nav aria-label="Page sections">{renderLinks()}</nav>
            </details>}
          </div>
        </div>
      </header>
      {scrolled && <a className="icon-button back-to-top" href="#main-content" aria-label="Back to top"><ArrowUp size={18} /></a>}
    </>
  );
}
