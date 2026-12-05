import { useState } from 'react';
import { ArrowRight, FlaskConical, Sparkles } from 'lucide-react';

export const readable = value => value.replace(/_/g, ' ');
const warningText = warning => typeof warning === 'string' ? warning : warning.message ?? warning.detail ?? warning.code;

export function Warnings({ warnings = [] }) {
  const messages = warnings.map(warningText).filter(Boolean);
  if (!messages.length) return null;
  return <details className="warnings"><summary>{messages.length} analysis {messages.length === 1 ? 'warning' : 'warnings'}</summary>
    <ul>{messages.map((message, index) => <li key={index}>{message}</li>)}</ul></details>;
}

export function NodeDetails({ node, impact, nodes, explanation }) {
  if (!node) return <p className="empty">Select a graph node or a ranked impact to inspect it.</p>;
  return (
    <div className="node-details">
      <div className="node-title"><code>{node.name}</code><span className="chip">{node.type}</span></div>
      <p className="path">{node.file}{node.line && ':' + node.line}</p>
      {node.endpoint && <p className="path">{node.endpoint}</p>}
      {impact && <>
        <p><span className="chip">{impact.impact_type}</span> <strong>{impact.risk_score}/100</strong> risk indicator</p>
        {impact.call_chain?.length > 0 && <>
          <h3>Call chain</h3>
          <ol className="chain">{impact.call_chain.map((id, index) => <li key={id}>
            {index > 0 && <ArrowRight size={13} />} <code title={id}>{nodes.get(id)?.name ?? id}</code>
          </li>)}</ol>
        </>}
      </>}
      {explanation && <><h3>AI prediction</h3><p>{explanation.explanation}</p>
        {explanation.possible_failure && <p>{explanation.possible_failure}</p>}
        {explanation.suggested_validation && <p className="muted">{explanation.suggested_validation}</p>}</>}
    </div>
  );
}

export function ImpactList({ analysis, nodes, inspect, inspected }) {
  if (!analysis) return <p className="empty">Run an analysis to rank the affected callers.</p>;
  const ranked = (analysis.impacted_nodes ?? []).filter(item => item.impact_type !== 'changed')
    .sort((a, b) => b.risk_score - a.risk_score);
  return <>
    {analysis.change?.type && <p className="change-type">{readable(analysis.change.type)}
      {analysis.change.severity != null && ' · Change severity ' + analysis.change.severity}</p>}
    {analysis.metrics && <p className="muted">
      {analysis.metrics.affected_modules} affected modules
    </p>}
    {ranked.length ? <ul className="ranked">{ranked.map(item => (
      <li key={item.node_id}><button aria-pressed={inspected === item.node_id} onClick={() => inspect(item.node_id)}>
        <span><code>{item.name}</code><small>{nodes.get(item.node_id)?.file} · {item.impact_type}</small></span>
        <span className="score">{item.risk_score}</span>
      </button></li>
    ))}</ul> : <p className="empty">No affected callers were found.</p>}
  </>;
}

export function AIExplanation({ analysis, busy, explain, nodes, inspect }) {
  const [consent, setConsent] = useState(false);
  const complete = analysis.ai_status === 'complete';
  return (
    <section className="panel workspace-panel">
      <h2><Sparkles size={17} /> AI explanation</h2>
      {complete ? <>
        {analysis.summary && <p>{analysis.summary}</p>}
        {analysis.explanations?.map((item, index) => <div className="result-item" key={index}>
          <button className="text-button" onClick={() => inspect(item.node_id)}>{nodes.get(item.node_id)?.name ?? item.node_id}</button>
          <p>{item.explanation}</p>{item.possible_failure && <p>{item.possible_failure}</p>}
          {item.suggested_validation && <p className="muted">{item.suggested_validation}</p>}
        </div>)}
        {!analysis.summary && !analysis.explanations?.length && <p className="empty">The AI returned no explanation.</p>}
      </> : <>
        {analysis.ai_status && analysis.ai_status !== 'not_requested' && <p className="status">AI status · {readable(analysis.ai_status)}</p>}
        <label className="inline consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}
          disabled={Boolean(busy)} /> Allow selected code snippets to be sent to the AI provider.</label>
        <button className="button secondary small" onClick={explain} disabled={!consent || Boolean(busy)}>
          {busy === 'Generating explanation' ? 'Generating…' : 'Generate explanation'}
        </button>
      </>}
    </section>
  );
}

export function TestChecklist({ analysis, nodes, inspect }) {
  return (
    <section className="panel workspace-panel">
      <h2><FlaskConical size={17} /> Test recommendations</h2>
      <h3>Potentially affected existing tests</h3>
      {analysis.tests?.affected_tests?.length ? <ul className="test-list">{analysis.tests.affected_tests.map(id =>
        <li key={id}><button className="text-button" onClick={() => inspect(id)} title={id}>{nodes.get(id)?.name ?? id}</button>
          {nodes.get(id)?.file && <small className="path">{nodes.get(id).file}</small>}</li>
      )}</ul> : <p className="empty">No potentially affected existing tests were returned.</p>}
      {analysis.tests?.total_tests > 0 && <p className="muted">
        {analysis.tests.affected_test_count} of {analysis.tests.total_tests} detected tests selected. Test execution is separate.
      </p>}
      <h3>Suggested validation</h3>
      {analysis.checklist?.length ? <ul className="test-list">{analysis.checklist.map((item, index) => (
        <li key={index}><label className="inline"><input type="checkbox" /> {item.title}
          {item.priority && <span className="chip">{item.priority}</span>}</label>
          {item.reason && <p className="muted">{item.reason}</p>}</li>
      ))}</ul> : <p className="empty">Suggested scenarios appear here when the API provides them.</p>}
    </section>
  );
}
