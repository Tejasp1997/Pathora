import type { CanonicalTimeline } from "../parser/types.ts";

interface ImportReportCardProps {
  timeline: CanonicalTimeline;
  isDemo?: boolean;
  onViewMap: () => void;
}

export function ImportReportCard({ timeline, isDemo, onViewMap }: ImportReportCardProps) {
  const { importReport, source } = timeline;

  return (
    <section className="card" aria-labelledby="import-report-heading">
      <div className="upload-header">
        <div>
          <h2 id="import-report-heading">Import Summary</h2>
          <p className="muted small">
            Detected format: <code>{source.format}</code>
            {source.detectedVersion ? ` (${source.detectedVersion})` : ""} · Parser v{source.parserVersion}
            {isDemo ? " · Synthetic demo fixture" : ""}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onViewMap}>
          View on map
        </button>
      </div>

      <dl className="stats-grid">
        <div className="stat-item">
          <dt>Semantic segments</dt>
          <dd>{importReport.semanticSegments}</dd>
        </div>
        <div className="stat-item">
          <dt>Path segments</dt>
          <dd>{importReport.pathSegments}</dd>
        </div>
        <div className="stat-item">
          <dt>Activity segments</dt>
          <dd>{importReport.activitySegments}</dd>
        </div>
        <div className="stat-item">
          <dt>Visits</dt>
          <dd>{importReport.visitSegments}</dd>
        </div>
        <div className="stat-item">
          <dt>Valid GPS points</dt>
          <dd>{importReport.validPoints}</dd>
        </div>
        <div className="stat-item">
          <dt>Skipped / invalid</dt>
          <dd>{importReport.invalidPoints}</dd>
        </div>
        <div className="stat-item">
          <dt>Duplicates removed</dt>
          <dd>{importReport.duplicatePoints}</dd>
        </div>
        <div className="stat-item">
          <dt>Unsupported records</dt>
          <dd>{importReport.unsupportedRecords}</dd>
        </div>
      </dl>

      <div className="date-range-row small">
        <strong>Detected date range:</strong>{" "}
        {importReport.dateRangeStart && importReport.dateRangeEnd
          ? `${importReport.dateRangeStart} → ${importReport.dateRangeEnd}`
          : "No valid timestamps detected"}
      </div>

      {importReport.warnings.length > 0 && (
        <div className="warnings-box">
          <h3>Warnings &amp; notes ({importReport.warnings.length})</h3>
          <ul className="warnings-list">
            {importReport.warnings.map((w, idx) => (
              <li key={`${w.code}-${idx}`} data-severity={w.severity}>
                <span className="warning-badge">{w.severity}</span>
                <span>{w.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
