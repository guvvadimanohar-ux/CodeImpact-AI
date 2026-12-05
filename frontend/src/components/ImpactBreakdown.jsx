export default function ImpactBreakdown({ analysis }) {
  const metrics = analysis?.metrics;
  if (!metrics) return null;
  const rows = [
    { label: 'Direct callers', value: metrics.direct_impacts, variant: 'direct' },
    { label: 'Transitive callers', value: metrics.transitive_impacts, variant: 'transitive' },
  ];
  const max = Math.max(1, ...rows.map(row => row.value ?? 0));

  return (
    <section className="panel workspace-panel breakdown" aria-label="Impact breakdown">
      <h2>Caller breakdown</h2>
      <ul>
        {rows.map(({ label, value, variant }) => (
          <li key={label} className={'breakdown-row ' + variant}>
            <span>{label}</span><strong>{value ?? '—'}</strong>
            <span className="breakdown-track" aria-hidden="true">
              <span key={analysis.analysis_id} style={{ '--value': ((value ?? 0) / max * 100) + '%' }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
