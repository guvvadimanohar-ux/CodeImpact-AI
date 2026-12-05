import { lazy, Suspense, useState } from 'react';
import { Check, Copy, FileCode2, RotateCcw } from 'lucide-react';

const Monaco = lazy(() => import('./Monaco'));

export default function CodeEditor({ selection, after, edit, busy, theme, preview = false }) {
  const [copyStatus, setCopyStatus] = useState(null);
  if (!selection) return <div className="empty">Select a function to open its source.</div>;

  async function copy(label, code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus({ label, code, success: true });
    } catch {
      setCopyStatus({ label, code, success: false });
    }
  }

  const editors = [
    { label: 'Before', code: selection.source, readOnly: true },
    { label: preview ? 'Combined file' : selection.addition ? 'New function' : 'After', code: after, readOnly: preview || Boolean(busy) },
  ].filter(({ label }) => !selection.addition || label !== 'Before');
  return (
    <div className={selection.addition ? "editors editors-single" : "editors"}>
      {editors.map(({ label, code, readOnly }) => (
        <div className="editor" key={label}>
          <div className="editor-header">
            <span><FileCode2 size={15} /> {label}</span>
            <div className="editor-actions">
              <button className="text-button" type="button" onClick={() => copy(label, code)} aria-label={'Copy ' + label + ' code'}>
                {copyStatus?.label === label && copyStatus.code === code && copyStatus.success
                  ? <><Check size={13} /> Copied</>
                  : <><Copy size={13} /> Copy</>}
              </button>
              {label !== 'Before' && !preview
                ? <button className="text-button" disabled={Boolean(busy) || code === selection.source}
                    onClick={() => edit(selection.source)}><RotateCcw size={13} /> {selection.addition ? "Clear" : "Reset"}</button>
                : <span className="muted">Read-only</span>}
            </div>
          </div>
          <Suspense fallback={<div className="editor-loading" role="status">Loading editor…</div>}>
            <Monaco label={label} code={code} readOnly={readOnly} theme={theme} onChange={label !== 'Before' && !preview ? edit : undefined} />
          </Suspense>
        </div>
      ))}
      {copyStatus?.success && <span className="sr-only" role="status">{copyStatus.label} code copied.</span>}
      {copyStatus && !copyStatus.success && <p className="error editor-feedback" role="alert">
        Clipboard unavailable. Select and copy the code in the editor.
      </p>}
    </div>
  );
}
