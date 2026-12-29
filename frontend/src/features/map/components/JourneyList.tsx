import type { CanonicalSegment } from "../../upload/parser/types.ts";
import { formatDistance, formatDuration } from "../utils/filterSegments.ts";

interface JourneyListProps {
  segments: CanonicalSegment[];
  selectedSegmentId: string | null;
  onSelectSegment: (segment: CanonicalSegment) => void;
}

const KIND_LABELS: Record<CanonicalSegment["kind"], string> = {
  path: "GPS Path",
  activity: "Activity",
  visit: "Visit",
  stationary: "Stationary",
  unknown: "Unknown",
};

export function JourneyList({
  segments,
  selectedSegmentId,
  onSelectSegment,
}: JourneyListProps) {
  const selected = segments.find((s) => s.id === selectedSegmentId) ?? null;

  return (
    <aside className="journey-sidebar" aria-label="Chronological journey list">
      <div className="sidebar-header">
        <h3>Journeys &amp; Segments ({segments.length})</h3>
        <p className="muted small">Accessible list view matching the map layers.</p>
      </div>

      {segments.length === 0 ? (
        <div className="empty-state small">
          No segments match the current year/date/type filters.
        </div>
      ) : (
        <ul className="journey-list" role="listbox" aria-label="Timeline segments">
          {segments.map((seg) => {
            const isSelected = seg.id === selectedSegmentId;
            return (
              <li key={seg.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`journey-item ${isSelected ? "journey-item-selected" : ""}`}
                  onClick={() => onSelectSegment(seg)}
                >
                  <div className="journey-item-top">
                    <span className={`kind-badge kind-${seg.kind}`}>
                      {KIND_LABELS[seg.kind]}
                    </span>
                    <span className="muted small">
                      {formatDuration(seg.startTimeUtcMs, seg.endTimeUtcMs)}
                    </span>
                  </div>
                  <div className="journey-item-title">
                    {seg.activityType
                      ? seg.activityType.replaceAll("_", " ")
                      : seg.kind === "path"
                        ? `${seg.points.length} GPS point(s)`
                        : seg.kind === "visit"
                          ? "Recorded visit"
                          : seg.id}
                  </div>
                  <div className="muted small">{seg.startTime ?? "No timestamp"}</div>
                  {seg.distanceMeters !== null && (
                    <div className="small journey-distance">
                      {formatDistance(seg.distanceMeters, seg.distanceSource)}
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <div className="detail-panel" aria-live="polite">
          <h4>Selected Segment Details</h4>
          <dl className="detail-dl">
            <div>
              <dt>Kind</dt>
              <dd>{KIND_LABELS[selected.kind]}</dd>
            </div>
            <div>
              <dt>Start (source TZ)</dt>
              <dd>{selected.startTime ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>End (source TZ)</dt>
              <dd>{selected.endTime ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{formatDuration(selected.startTimeUtcMs, selected.endTimeUtcMs)}</dd>
            </div>
            <div>
              <dt>Distance</dt>
              <dd>{formatDistance(selected.distanceMeters, selected.distanceSource)}</dd>
            </div>
            {selected.activityType && (
              <div>
                <dt>Activity</dt>
                <dd>
                  {selected.activityType}
                  {selected.activityProbability !== null
                    ? ` (${Math.round(selected.activityProbability * 100)}%)`
                    : ""}
                </dd>
              </div>
            )}
            <div>
              <dt>Points</dt>
              <dd>{selected.points.length}</dd>
            </div>
          </dl>
          {selected.warnings.length > 0 && (
            <ul className="warnings-list small">
              {selected.warnings.map((w, idx) => (
                <li key={`${w.code}-${idx}`} data-severity={w.severity}>
                  <span className="warning-badge">{w.severity}</span>
                  <span>{w.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
