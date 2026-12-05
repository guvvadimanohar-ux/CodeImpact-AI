import { ArrowRight } from 'lucide-react';
import CommandPreview from '../components/CommandPreview';
import ImpactStory from '../components/ImpactStory';

export default function Home({ enter }) {
  return (
    <main id="main-content" className="landing public-landing" tabIndex={-1}>
      <section className="command-hero" aria-labelledby="landing-title">
        <div className="command-copy">
          <h1 id="landing-title">See what your Python change could affect.</h1>
          <p>Upload a repository, propose a function edit or addition, and trace the callers and tests connected to it.</p>
          <div className="hero-actions">
            <button className="button primary" onClick={enter}>Open dashboard <ArrowRight size={17} /></button>
            <a href="#project-overview" className="button secondary">Project overview</a>
          </div>
        </div>
        <CommandPreview />
      </section>
      <section id="project-overview" className="public-overview" aria-labelledby="overview-heading">
        <ImpactStory>
          <div className="hero-intro">
            <h2 id="overview-heading">From one edit to a test plan</h2>
            <p className="hero-copy">CodeImpact indexes Python source without running it. Explore how a discount change reaches checkout and its tests.</p>
          </div>
        </ImpactStory>
        <div className="overview-footer">
          <p>Generate an optional AI explanation or export the findings as a Markdown report.</p>
          <button className="button secondary" onClick={enter}>Open dashboard <ArrowRight size={16} /></button>
        </div>
      </section>
    </main>
  );
}
