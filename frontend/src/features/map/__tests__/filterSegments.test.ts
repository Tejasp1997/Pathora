import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTimelineJsonText, timelineToGeoJSON } from "../../upload/parser/index.ts";
import { SYNTHETIC_DEMO_JSON } from "../mocks/demoTimeline.ts";
import {
  computeFeatureCollectionBounds,
  extractAvailableYears,
  filterSegments,
  formatDistance,
  formatDuration,
} from "../utils/filterSegments.ts";

describe("map filter & formatting helpers", () => {
  const timeline = parseTimelineJsonText(SYNTHETIC_DEMO_JSON);

  it("extracts available years and filters by kind/year/date", () => {
    assert.deepEqual(extractAvailableYears(timeline.segments), ["2022"]);

    const all = filterSegments(timeline.segments, {
      year: "all",
      startDate: "",
      endDate: "",
      kind: "all",
    });
    assert.equal(all.length, 3);

    const visits = filterSegments(timeline.segments, {
      year: "2022",
      startDate: "2022-12-01",
      endDate: "2022-12-01",
      kind: "visit",
    });
    assert.equal(visits.length, 1);

    const empty = filterSegments(timeline.segments, {
      year: "2025",
      startDate: "",
      endDate: "",
      kind: "all",
    });
    assert.equal(empty.length, 0);
  });

  it("computes valid GeoJSON bounds", () => {
    const fc = timelineToGeoJSON(timeline);
    const bounds = computeFeatureCollectionBounds(fc);
    assert.ok(bounds);
    const [[minLng, minLat], [maxLng, maxLat]] = bounds;
    assert.equal(minLng, 74.24);
    assert.equal(minLat, 21.37);
    assert.equal(maxLng, 74.38);
    assert.equal(maxLat, 21.52);
  });

  it("formats distance with explicit provenance and duration cleanly", () => {
    assert.equal(formatDistance(24500, "source_reported"), "24.50 km (source-reported)");
    assert.equal(formatDistance(1200, "calculated"), "1.20 km (estimated from GPS)");
    assert.equal(formatDistance(null, "unknown"), "Not reported");
    assert.equal(formatDuration(0, 90 * 60000), "1h 30m");
  });
});
