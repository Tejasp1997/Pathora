import { useMemo, useState } from "react";
import { extractAvailableYears } from "../../map/utils/filterSegments.ts";
import type { CanonicalTimeline } from "../../upload/parser/types.ts";
import { computeAnalytics, formatKm, formatSeconds } from "../analytics.ts";

interface AnalyticsDashboardProps {
  timeline: CanonicalTimeline;
}

export function AnalyticsDashboard({ timeline }: AnalyticsDashboardProps) {
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const years = useMemo(() => extractAvailableYears(timeline.segments), [timeline.segments]);
  const stats = useMemo(
    () => computeAnalytics(timeline, selectedYear),
    [timeline, selectedYear],
  );

  const maxMonthlyCount = Math.max(
    1,
    ...stats.monthlyStats.map((m) => m.segmentCount),
  );

  return (
    <section className="analytics-section" aria-labelledby="analytics-heading">
      <div className="card toolbar">
        <div>
          <h2 id="analytics-heading" className="section-title">
            Travel Statistics
          </h2>
          <p className="muted small">
            Derived strictly from imported records. Source-reported and GPS-calculated distances are
            never mixed.
          </p>
        </div>

        <label className="field">
          <span>Year</span>
          <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}>
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {stats.warnings.length > 0 && (
        <div className="card warnings-box" style={{ marginTop: 0 }}>
          <h3>
            Data Provenance &amp; Partial-Data Notes
            {stats.isPartial ? " (Partial dataset)" : ""}
          </h3>
          <ul className="warnings-list small">
            {stats.warnings.map((msg, idx) => (
              <li key={idx}>
                <span className="warning-badge">note</span>
                <span>{msg}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <dl className="stats-grid" style={{ marginTop: 0 }}>
          <div className="stat-item">
            <dt>Total segments</dt>
            <dd>{stats.totalSegments}</dd>
          </div>
          <div className="stat-item">
            <dt>Activity segments</dt>
            <dd>{stats.activitySegments}</dd>
          </div>
          <div className="stat-item">
            <dt>GPS path segments</dt>
            <dd>{stats.pathSegments}</dd>
          </div>
          <div className="stat-item">
            <dt>Visits</dt>
            <dd>{stats.visitSegments}</dd>
          </div>
          <div className="stat-item">
            <dt>Source-reported distance</dt>
            <dd>{formatKm(stats.sourceReportedDistanceMeters)}</dd>
          </div>
          <div className="stat-item">
            <dt>Estimated distance (GPS)</dt>
            <dd>{formatKm(stats.calculatedDistanceMeters)}</dd>
          </div>
          <div className="stat-item">
            <dt>Activity duration</dt>
            <dd>{formatSeconds(stats.totalActivityDurationSeconds)}</dd>
          </div>
          <div className="stat-item">
            <dt>Visit duration</dt>
            <dd>{formatSeconds(stats.totalVisitDurationSeconds)}</dd>
          </div>
        </dl>

        <div className="date-range-row small">
          <strong>Covered range:</strong>{" "}
          {stats.dateRangeStart && stats.dateRangeEnd
            ? `${stats.dateRangeStart} → ${stats.dateRangeEnd}`
            : "No timed segments in this filter"}
        </div>
      </div>

      <div className="analytics-grid">
        <div className="card">
          <h3>Monthly Breakdown</h3>
          {stats.monthlyStats.length === 0 ? (
            <p className="empty-state small">No monthly data for the selected filter.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Segments</th>
                    <th>Source dist.</th>
                    <th>Est. GPS dist.</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.monthlyStats.map((m) => (
                    <tr key={m.month}>
                      <td>
                        <strong>{m.month}</strong>
                        <div className="bar-track" aria-hidden="true">
                          <div
                            className="bar-fill"
                            style={{ width: `${(m.segmentCount / maxMonthlyCount) * 100}%` }}
                          />
                        </div>
                      </td>
                      <td>{m.segmentCount}</td>
                      <td>{formatKm(m.sourceReportedDistanceMeters)}</td>
                      <td>{formatKm(m.calculatedDistanceMeters)}</td>
                      <td>{formatSeconds(m.durationSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Activity Breakdown</h3>
          {stats.activityBreakdown.length === 0 ? (
            <p className="empty-state small">No activity records in the selected filter.</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Activity</th>
                    <th>Count</th>
                    <th>Source dist.</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.activityBreakdown.map((a) => (
                    <tr key={a.activityType}>
                      <td>{a.activityType.replaceAll("_", " ")}</td>
                      <td>{a.count}</td>
                      <td>{formatKm(a.sourceReportedDistanceMeters)}</td>
                      <td>{formatSeconds(a.durationSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(stats.longestSourceJourney || stats.longestCalculatedJourney) && (
            <div className="longest-box small">
              <h4>Longest Journeys</h4>
              {stats.longestSourceJourney && (
                <p>
                  <strong>Source-reported:</strong>{" "}
                  {formatKm(stats.longestSourceJourney.distanceMeters)}
                  {stats.longestSourceJourney.activityType
                    ? ` · ${stats.longestSourceJourney.activityType.replaceAll("_", " ")}`
                    : ""}
                </p>
              )}
              {stats.longestCalculatedJourney && (
                <p>
                  <strong>Estimated (GPS):</strong>{" "}
                  {formatKm(stats.longestCalculatedJourney.distanceMeters)} (path)
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
