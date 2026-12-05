import { useState } from 'react';
import { Braces, FlaskConical, GitBranch } from 'lucide-react';

const modes = [
  { label: 'Source', title: 'Inspect the proposed edit', detail: 'Compare a Python function before and after the change.', icon: Braces },
  { label: 'Impact', title: 'Trace the caller chain', detail: 'Follow the change from a function to the code that calls it.', icon: GitBranch },
  { label: 'Tests', title: 'Decide what to test', detail: 'Start with existing tests that cover the affected callers.', icon: FlaskConical },
];

export default function CommandPreview() {
  const [selected, setSelected] = useState(0);
  const current = modes[selected];
  const Icon = current.icon;

  return (
    <section className="command-display" aria-labelledby="command-caption">
      <header className="command-toolbar">
        <h2 id="command-caption">Analysis preview</h2>
        <div className="command-modes" role="group" aria-label="Analysis stage">
          {modes.map(({ label }, index) => (
            <button type="button" key={label} onClick={() => setSelected(index)} aria-pressed={index === selected}>{label}</button>
          ))}
        </div>
      </header>
      <div className="command-viewport" aria-hidden="true">
        <div className="command-scope">
          <div className="scope-sweep" key={selected} />
          <div className="scope-core"><Icon key={selected} size={39} /></div>
          {modes.map(({ label, icon: Marker }, index) => (
            <span key={label} className={'scope-marker marker-' + index} data-active={index === selected}>
              <Marker size={19} />
            </span>
          ))}
        </div>
      </div>
      <div className="command-readout" aria-live="polite">
        <div key={selected}>
          <strong>{current.title}</strong>
          <p>{current.detail}</p>
        </div>
      </div>
    </section>
  );
}
