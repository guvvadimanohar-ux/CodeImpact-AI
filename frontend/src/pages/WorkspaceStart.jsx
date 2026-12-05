import { useRef, useState } from 'react';
import { ArrowRight, Braces, FileArchive, FlaskConical, GitBranch, Upload } from 'lucide-react';

export default function WorkspaceStart({ open, busy, error }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);

  return (
    <main id="main-content" className="landing" tabIndex={-1}>
      <div className="workspace-welcome">
        <h1>Analysis dashboard</h1>
        <p className="muted">Open your repository or explore the built-in shop example.</p>
        <button className="button primary" disabled={Boolean(busy)} onClick={() => open()}>
          <FlaskConical size={17} /> Load demo repository <ArrowRight size={17} />
        </button>
      </div>
      <section className="upload panel" aria-labelledby="upload-title">
        <div className="upload-intro">
          <div className="upload-heading"><FileArchive size={21} /><h2 id="upload-title" tabIndex={-1}>Open a repository</h2></div>
          <p className="upload-note">Choose a ZIP archive containing Python source files. Maximum size: 10 MB.</p>
          {busy && <p className="status" role="status">{busy}…</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className={'dropzone' + (dragging ? ' dragging' : '')}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file && !busy) open(file);
          }}>
          <div className="dropzone-copy"><span className="upload-icon"><Upload size={21} /></span><strong>Drop your ZIP here</strong></div>
          <input aria-label="Python ZIP archive" hidden type="file" accept=".zip,application/zip" ref={input}
            onChange={event => {
              const file = event.target.files[0];
              event.target.value = '';
              if (file) open(file);
            }} />
          <button className="button secondary" disabled={Boolean(busy)} onClick={() => input.current.click()}>Choose ZIP file <ArrowRight size={16} /></button>
        </div>
      </section>
      <ol className="workspace-steps" aria-label="Analysis workflow">
        <li><FileArchive size={19} /><div><strong>Open a repository</strong><p>Upload a Python ZIP or load the demo.</p></div></li>
        <li><Braces size={19} /><div><strong>Propose a change</strong><p>Edit an existing function or add a new one.</p></div></li>
        <li><GitBranch size={19} /><div><strong>Review the impact</strong><p>Trace affected callers and decide which tests to run.</p></div></li>
      </ol>
      <section className="home-help" id="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Upload and analysis FAQ</h2>
        <details><summary>What files can I analyze?</summary><p>CodeImpact indexes Python source files inside your ZIP. You can also explore the built-in demo repository.</p></details>
        <details><summary>Does CodeImpact run my code or tests?</summary><p>CodeImpact reads Python source to map caller relationships. The report identifies tests to run in your own environment.</p></details>
        <details><summary>When does code go to the AI provider?</summary><p>When you request an AI explanation and authorize sharing, the backend can send selected code snippets and analysis context to its configured provider.</p></details>
      </section>
    </main>
  );
}
