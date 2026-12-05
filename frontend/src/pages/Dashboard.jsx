import { useMemo, useRef, useState } from 'react';
import { Activity, Braces, Download, FlaskConical, FolderGit2, GitBranch, ListFilter, Play, Plus, Printer, ShieldAlert } from 'lucide-react';
import CodeEditor from '../components/CodeEditor';
import DependencyGraph from '../components/DependencyGraph';
import ImpactBreakdown from '../components/ImpactBreakdown';
import { AIExplanation, ImpactList, NodeDetails, TestChecklist, Warnings } from '../components/Results';

export default function Dashboard({ workspace, selection, after, additionPreview, stageAddition, analysis, busy, error, select, startAddition, setAdditionFile, edit, run, explain, exportReport, theme }) {
  const { repository, graph, functions, files = [] } = workspace;
  const adding = selection?.addition;
  const addedFunction = analysis?.added_function;
  const newEdges = analysis?.new_edges;
  const impactNodes = analysis?.impacted_nodes;
  const proposedGraph = useMemo(() => addedFunction ? {
    nodes: [...graph.nodes, addedFunction],
    edges: [...graph.edges, ...(newEdges ?? [])],
  } : graph, [graph, addedFunction, newEdges]);
  const [query, setQuery] = useState('');
  const [inspected, setInspected] = useState(null);
  const detail = useRef(null);
  const nodes = useMemo(() => new Map(proposedGraph.nodes.map(node => [node.id, node])), [proposedGraph]);
  const impacts = useMemo(() => new Map((impactNodes ?? []).map(item => [item.node_id, item])), [impactNodes]);
  const needle = query.trim().toLowerCase();
  const options = functions.filter(item => {
    const id = item.id ?? item.function_id;
    return id === selection?.function_id || !needle || [item.name, item.file, id]
      .some(value => value?.toLowerCase().includes(needle));
  });
  const metrics = [
    [Braces, 'Functions', repository.stats?.functions],
    [Activity, 'Affected nodes', analysis?.metrics?.affected_nodes],
    [ShieldAlert, 'Highest caller risk', analysis?.metrics?.highest_risk == null ? null : analysis.metrics.highest_risk + '/100'],
    [FlaskConical, 'Affected tests', analysis?.tests?.affected_test_count == null ? null
      : analysis.tests.affected_test_count + ' / ' + analysis.tests.total_tests],
  ];
  const validDraft = selection && after.trim() && after !== selection.source && after.length <= 50000 && !busy;
  const canStage = validDraft && adding && selection.file.trim();
  const canRun = validDraft && (!adding || additionPreview);

  function inspect(id, scroll = false) {
    setInspected(id);
    if (scroll) detail.current?.scrollIntoView({ block: 'nearest' });
  }

  return (
    <main id="main-content" tabIndex={-1} className="workspace">
      <div className="workspace-header">
        <div><p className="eyebrow"><FolderGit2 size={15} /> Repository workspace</p><h1>{repository.name}</h1>
          {repository.stats && <p className="muted">
            {[
              ['python_files', 'Python files'], ['endpoints', 'endpoints'], ['tests', 'tests'], ['edges', 'relationships'],
            ].filter(([key]) => repository.stats[key] != null).map(([key, label]) => repository.stats[key] + ' ' + label).join(' · ')}
          </p>}
        </div>
        <div className="report-actions">
          {analysis && <button className="button secondary" onClick={() => window.print()}><Printer size={16} /> Print summary</button>}
          <button className="button secondary" onClick={exportReport} disabled={!analysis?.analysis_id || Boolean(busy)}><Download size={16} /> Export Markdown</button>
        </div>
      </div>
      <div className="metrics">{metrics.map(([Icon, label, value]) => <div className="metric panel" key={label}>
        <span><Icon size={16} /> {label}</span><strong key={String(value)}>{value ?? '—'}</strong>
      </div>)}</div>
      {analysis && <section className="print-change">
        <h2>Proposed change</h2>
        <code>{analysis.changed_function}</code>
        {analysis.change?.diff && <pre>{analysis.change.diff}</pre>}
      </section>}
      <Warnings warnings={[...(repository.warnings ?? []), ...(analysis?.warnings ?? [])]} />
      {busy && <p className="status" role="status">{busy}…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <section id="source-panel" className="panel workspace-panel source-panel">
        <div className="section-heading"><h2><Braces size={18} /> Proposed code change</h2>
          <div className="report-actions">
          {adding
            ? <button className="button secondary" disabled={Boolean(busy)} onClick={() => select('')}>Edit existing</button>
            : <button className="button secondary" disabled={Boolean(busy)} onClick={startAddition}><Plus size={15} /> Add function</button>}
          {!adding && <button className="button primary" disabled={!canRun} onClick={run}><Play size={15} /> Analyze impact</button>}
          </div>
        </div>
        {adding ? <div className="addition-controls">
          <label htmlFor="addition-path">Target Python file</label>
          <input id="addition-path" list="python-files" type="text" maxLength={1024} value={selection.file}
            disabled={Boolean(busy)} placeholder="services/pricing.py" onChange={event => setAdditionFile(event.target.value)} />
          <datalist id="python-files">{files.map(file => <option key={file} value={file} />)}</datalist>
          <p className="muted">Choose an existing file or enter a new path. Paste one top-level function below.</p>
        </div> : <>
        <div className="function-controls">
          <label>Search functions<input type="search" placeholder="Name or file path" value={query}
            onChange={event => setQuery(event.target.value)} /></label>
          <label>Function<select value={selection?.function_id ?? ''} disabled={Boolean(busy) || !functions.length}
            onChange={event => select(event.target.value)}>
            <option value="">{functions.length ? 'Select a function' : 'No functions available'}</option>
            {options.map(item => {
              const id = item.id ?? item.function_id;
              return <option key={id} value={id}>{item.name ?? id}{item.file ? ' · ' + item.file : ''}</option>;
            })}
          </select></label>
        </div>
        {needle && !options.some(item => (item.id ?? item.function_id) !== selection?.function_id) &&
          <p className="muted">No additional functions match this search.</p>}
        {selection && <p className="path">{selection.file}{selection.line && ':' + selection.line}</p>}
        </>}
        {after.length > 50000 && <p className="error" role="alert">Limit the proposed source to 50,000 characters.</p>}
        <CodeEditor key={adding ? 'addition' : selection?.function_id} {...{ selection, after, edit, busy, theme }} />
        {adding && <div className="addition-stage">
          <button className="button secondary" disabled={!canStage || Boolean(additionPreview)} onClick={stageAddition}>
            <Plus size={15} /> {additionPreview ? 'Added to preview' : 'Add to file preview'}
          </button>
          {additionPreview && <section aria-labelledby="combined-file-title">
            <div className="section-heading">
              <div>
                <h3 id="combined-file-title">Proposed file</h3>
                <p className="path">{additionPreview.file} · New function starts at line {additionPreview.first_line}</p>
              </div>
              <button className="button primary" disabled={!canRun} onClick={run}><Play size={15} /> Analyze project impact</button>
            </div>
            <CodeEditor key={additionPreview.file} selection={{ addition: true, source: additionPreview.combined }}
              after={additionPreview.combined} theme={theme} preview />
          </section>}
        </div>}
      </section>
      <div className="analysis-grid">
        <section id="dependency-graph" className="panel workspace-panel graph-panel">
          <h2><GitBranch size={18} /> Dependency graph</h2>
          <p className="muted">Arrows point from caller to dependency.</p>
          <DependencyGraph graph={proposedGraph} impacts={impacts} inspected={inspected} inspect={inspect} theme={theme} analysis={analysis} />
        </section>
        <div className="side-panels">
          {analysis?.added_function && <section className="panel workspace-panel">
            <h2>New function dependencies</h2>
            {analysis.dependencies.length ? <ul className="test-list">{analysis.dependencies.map(item => (
              <li key={item.id}><button className="text-button" onClick={() => inspect(item.id, true)}>{item.name}</button>
                <small className="path">{item.file}</small></li>
            ))}</ul> : <p className="empty">No existing repository functions were resolved as dependencies.</p>}
            {!analysis.metrics.affected_nodes && <p className="muted">No existing callers were found. Add a call to this function or a dedicated test to exercise it.</p>}
          </section>}
          <ImpactBreakdown analysis={analysis} />
          <section className="panel workspace-panel">
            <h2><ListFilter size={18} /> Ranked impacts</h2>
            <ImpactList {...{ analysis, nodes, inspected }} inspect={id => inspect(id, true)} />
          </section>
          <section className="panel workspace-panel" ref={detail}>
            <h2>Node details</h2>
            <NodeDetails node={nodes.get(inspected)} impact={impacts.get(inspected)} nodes={nodes}
              explanation={analysis?.explanations?.find(item => item.node_id === inspected)} />
          </section>
        </div>
      </div>
      {analysis && <div id="analysis-results" className="results-grid">
        <AIExplanation key={analysis.analysis_id} {...{ analysis, busy, explain, nodes }} inspect={id => inspect(id, true)} />
        <TestChecklist key={analysis.analysis_id} {...{ analysis, nodes }} inspect={id => inspect(id, true)} />
      </div>}
    </main>
  );
}
