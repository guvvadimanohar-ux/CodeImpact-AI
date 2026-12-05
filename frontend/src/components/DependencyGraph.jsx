import cytoscape from 'cytoscape';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, FlaskConical, Maximize, Minus, Plus, ShieldAlert } from 'lucide-react';

const colors = { changed: '#f87171', direct: '#fb923c', transitive: '#facc53', test: '#60a5fa', unaffected: '#687897' };
const graphStyles = (light) => [
  { selector: 'node', style: {
    label: 'data(label)', shape: 'round-rectangle', width: 'data(width)', height: 35,
    'background-color': light ? '#ffffff' : '#211b35', 'border-width': 1.5, 'border-color': 'data(color)',
    color: light ? '#17263b' : '#e6edf9', 'font-size': 11, 'font-family': 'monospace',
    'text-halign': 'center', 'text-valign': 'center', 'text-max-width': 168, 'text-wrap': 'ellipsis',
  } },
  { selector: 'node.report-muted', style: { opacity: .53 } },
  { selector: 'node.report-changed', style: {
    'background-color': light ? '#fdeff2' : '#482338', 'border-width': 2.5,
  } },
  { selector: 'node.report-test', style: {
    'background-color': light ? '#ecf4ff' : '#1b3152', 'border-width': 2,
  } },
  { selector: 'node.report-priority', style: {
    'background-color': light ? '#fff0e8' : '#3e2527', 'border-width': 3, 'border-color': light ? '#b64622' : '#fb986c',
  } },
  { selector: 'edge', style: {
    width: 1.5, 'curve-style': 'bezier', 'line-color': light ? '#8196ae' : '#5d507b',
    'target-arrow-color': light ? '#5f7895' : '#8173a3', 'target-arrow-shape': 'triangle',
  } },
  { selector: '.in-chain', style: { 'line-color': light ? '#284f83' : '#a99bff', 'target-arrow-color': light ? '#284f83' : '#a99bff', 'border-color': light ? '#284f83' : '#a99bff', width: 2.5 } },
  { selector: 'node.in-chain', style: { width: 'data(width)', 'border-width': 2, opacity: 1 } },
  { selector: 'edge.in-chain', style: { opacity: 1 } },
  { selector: 'node.inspected', style: { 'border-color': light ? '#284f83' : '#fff', 'border-width': 3 } },
];

export default function DependencyGraph({ graph, impacts, inspected, inspect, theme, analysis }) {
  const container = useRef(null);
  const instance = useRef(null);
  const onInspect = useRef(inspect);
  const [onlyImpacted, setOnlyImpacted] = useState(false);
  const [kind, setKind] = useState('all');
  const [focusRequest, setFocusRequest] = useState(null);
  const highest = analysis?.metrics?.highest_risk;
  const changed = analysis?.changed_function ? impacts.get(analysis.changed_function) : null;
  const priority = useMemo(() => [...impacts.values()].filter(item =>
    item.impact_type !== 'changed' && item.risk_score === highest), [impacts, highest]);
  const affectedTestIds = analysis?.tests?.affected_tests;
  const affectedTests = useMemo(() => new Set(affectedTestIds ?? []), [affectedTestIds]);
  const testFocus = affectedTests.values().next().value;
  const inspectedNode = graph.nodes.find(node => node.id === inspected);

  useEffect(() => { onInspect.current = inspect; }, [inspect]);

  const elements = useMemo(() => {
    const nodes = graph.nodes.filter(node =>
      (!onlyImpacted || !impacts.size || impacts.has(node.id)) && (kind === 'all' || node.type === kind));
    const ids = new Set(nodes.map(node => node.id));
    return [
      ...nodes.map(node => {
        const finding = impacts.get(node.id);
        const impact = finding?.impact_type;
        const test = affectedTests.has(node.id);
        const isPriority = impact && impact !== 'changed' && finding.risk_score === highest;
        const status = test ? 'test' : impact;
        const label = isPriority ? `${finding.risk_score}/100 · ${node.name}` : node.name;
        const classes = [
          impacts.size && !finding ? 'report-muted' : '',
          test ? 'report-test' : '',
          isPriority ? 'report-priority' : '',
          impact === 'changed' ? 'report-changed' : '',
        ].filter(Boolean).join(' ');
        return { classes, data: {
          id: node.id, label, width: Math.min(188, Math.max(90, label.length * 7 + 20)),
          color: colors[status] ?? colors.unaffected,
        } };
      }),
      ...graph.edges.flatMap((edge, index) => ids.has(edge.source) && ids.has(edge.target)
        ? [{ data: { id: 'relationship-' + index, source: edge.source, target: edge.target } }]
        : []),
    ];
  }, [graph, impacts, onlyImpacted, kind, highest, affectedTests]);

  useEffect(() => {
    if (!container.current) return;
    const cy = cytoscape({
      container: container.current, elements, style: graphStyles(false),
      layout: { name: 'breadthfirst', directed: true, padding: 24, spacingFactor: 1.2 },
      minZoom: 0.04, maxZoom: 3, boxSelectionEnabled: false,
    });
    instance.current = cy;
    cy.on('tap', 'node', event => onInspect.current(event.target.id()));
    const resize = new ResizeObserver(() => cy.resize());
    resize.observe(container.current);
    return () => { resize.disconnect(); cy.destroy(); instance.current = null; };
  }, [elements]);

  useEffect(() => { instance.current?.style(graphStyles(theme === 'light')).update(); }, [theme, elements]);

  useEffect(() => {
    const cy = instance.current;
    if (!cy) return;
    cy.elements().removeClass('inspected in-chain');
    if (!inspected || !cy.getElementById(inspected).length) return;
    cy.getElementById(inspected).addClass('inspected');
    const chain = impacts.get(inspected)?.call_chain ?? [];
    const next = new Map(chain.slice(0, -1).map((id, index) => [id, chain[index + 1]]));
    chain.forEach(id => cy.getElementById(id).addClass('in-chain'));
    cy.edges().filter(edge => next.get(edge.source().id()) === edge.target().id()).addClass('in-chain');
  }, [inspected, impacts, elements]);

  useEffect(() => {
    const cy = instance.current;
    if (!cy || !focusRequest || focusRequest.analysisId !== analysis?.analysis_id) return;
    const path = cy.elements('.in-chain, .inspected');
    if (path.length) {
      cy.fit(path, 54);
      if (cy.zoom() > 1.35) {
        cy.zoom(1.35);
        cy.center(path);
      }
    }
  }, [focusRequest, analysis?.analysis_id]);

  function showFinding(id) {
    setKind('all');
    setOnlyImpacted(false);
    inspect(id);
    setFocusRequest({ id, analysisId: analysis.analysis_id });
  }

  function zoom(factor) {
    const cy = instance.current;
    if (cy) cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  return (
    <>
      {analysis && (changed || priority.length > 0 || testFocus) && (
        <div className="graph-findings" aria-label="Analysis highlights">
          {changed && <button type="button" className="graph-finding finding-change"
            aria-pressed={inspected === changed.node_id} onClick={() => showFinding(changed.node_id)}>
            <Crosshair size={16} /><span><small>Proposed {analysis.added_function ? 'addition' : 'change'}</small><strong>{changed.name}</strong></span>
          </button>}
          {priority.length > 0 && <button type="button" className="graph-finding finding-risk"
            aria-pressed={priority.some(item => item.node_id === inspected)} onClick={() => showFinding(priority[0].node_id)}>
            <ShieldAlert size={16} /><span><small>Highest caller risk · {highest}/100</small><strong>{priority[0].name}{priority.length > 1 ? ` +${priority.length - 1} tied` : ''}</strong></span>
          </button>}
          {testFocus && <button type="button" className="graph-finding finding-tests"
            aria-pressed={affectedTests.has(inspected)} onClick={() => showFinding(testFocus)}>
            <FlaskConical size={16} /><span><small>Tests to review</small><strong>{affectedTests.size} affected</strong></span>
          </button>}
        </div>
      )}
      <div className="graph-toolbar">
        <label className="inline"><input type="checkbox" checked={onlyImpacted && impacts.size > 0}
          disabled={!impacts.size} onChange={event => setOnlyImpacted(event.target.checked)} /> Impacted only</label>
        <select aria-label="Filter graph by node type" value={kind} onChange={event => setKind(event.target.value)}>
          <option value="all">All node types</option><option value="function">Functions</option>
          <option value="method">Methods</option><option value="endpoint">Endpoints</option><option value="test">Tests</option>
        </select>
        <div className="graph-controls">
          <button className="icon-button" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus size={16} /></button>
          <button className="icon-button" aria-label="Zoom out" onClick={() => zoom(0.8)}><Minus size={16} /></button>
          <button className="icon-button" aria-label="Fit graph" onClick={() => instance.current?.fit(undefined, 24)}><Maximize size={15} /></button>
        </div>
      </div>
      <div className="graph-frame">
        <div className="graph-canvas" ref={container} aria-label="Repository dependency graph" />
        {!elements.length && <p className="graph-empty">No nodes match these filters.</p>}
      </div>
      {inspectedNode && <div className="graph-inspection">
        <span>Selected <code>{inspectedNode.name}</code></span>
        <button type="button" className="text-button" onClick={() => { setFocusRequest(null); inspect(null); }}>Clear selection</button>
      </div>}
      <div className="legend">
        {Object.entries(colors).map(([label, color]) => <span key={label}><i style={{ background: color }} />{label === 'test' ? 'Affected test' : label}</span>)}
      </div>
    </>
  );
}
