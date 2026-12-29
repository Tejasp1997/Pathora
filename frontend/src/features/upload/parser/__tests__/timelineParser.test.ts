import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  normalizeCoordinate,
  parseTimelineJsonText,
  parseTimestamp,
  timelineToGeoJSON,
} from "../index.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = resolve(__dirname, "../../../../../../fixtures");

describe("Coordinate and timestamp normalizers", () => {
  it("normalizes degree-symbol and negative coordinates", () => {
    assert.deepEqual(normalizeCoordinate("  21.3711984° , 74.2437204° "), {
      latitude: 21.3711984,
      longitude: 74.2437204,
    });
    assert.deepEqual(normalizeCoordinate("-33.8688°, -151.2093°"), {
      latitude: -33.8688,
      longitude: -151.2093,
    });
  });

  it("rejects out-of-range and malformed coordinates", () => {
    assert.equal(normalizeCoordinate("95.0, 10.0"), null);
    assert.equal(normalizeCoordinate("10.0, 185.0"), null);
    assert.equal(normalizeCoordinate("not-a-coord"), null);
  });

  it("preserves original timestamp and timezone offset", () => {
    const parsed = parseTimestamp("2022-12-01T05:34:30.000+05:30");
    assert.equal(parsed.original, "2022-12-01T05:34:30.000+05:30");
    assert.equal(parsed.offsetMinutes, 330);
    assert.equal(parsed.hadWarning, false);
    assert.ok(parsed.utcMs !== null);
  });
});

describe("parseTimelineJsonText", () => {
  it("parses synthetic semanticSegments fixture accurately", () => {
    const text = readFileSync(resolve(FIXTURES_DIR, "synthetic_semantic_segments.json"), "utf8");
    const timeline = parseTimelineJsonText(text);

    assert.equal(timeline.schemaVersion, "1.0");
    assert.equal(timeline.source.format, "google_timeline_semantic_segments");
    assert.equal(timeline.segments.length, 3);
    assert.equal(timeline.importReport.pathSegments, 1);
    assert.equal(timeline.importReport.activitySegments, 1);
    assert.equal(timeline.importReport.visitSegments, 1);
    assert.equal(timeline.importReport.validPoints, 4);
    assert.equal(timeline.importReport.invalidPoints, 0);

    const overlap = timeline.importReport.warnings.filter(
      (w) => w.code === "overlapping_path_and_activity",
    );
    assert.equal(overlap.length, 1);

    const fc = timelineToGeoJSON(timeline);
    const line = fc.features.find((f) => f.geometry.type === "LineString");
    assert.ok(line);
    // Strict GeoJSON [longitude, latitude] ordering
    assert.deepEqual(line.geometry.coordinates[0], [74.24, 21.37]);
  });

  it("handles duplicates, invalid coords, unsupported records, and gap splitting", () => {
    const text = readFileSync(resolve(FIXTURES_DIR, "synthetic_edge_cases.json"), "utf8");
    const timeline = parseTimelineJsonText(text);

    assert.equal(timeline.importReport.invalidPoints, 3);
    assert.equal(timeline.importReport.duplicatePoints, 1);
    assert.equal(timeline.importReport.unsupportedRecords, 1);

    const path = timeline.segments.find((s) => s.kind === "path");
    assert.ok(path);
    assert.equal(path.points.length, 4);
    assert.ok(path.warnings.some((w) => w.code === "segment_gap_detected"));

    const fc = timelineToGeoJSON(timeline, { maxTimeGapSeconds: 1800 });
    const lines = fc.features.filter((f) => f.geometry.type === "LineString");
    assert.equal(lines.length, 2);
  });

  it("reports malformed JSON and excessive nesting depth", () => {
    const bad = parseTimelineJsonText("{not valid json");
    assert.equal(bad.source.format, "invalid_json");
    assert.equal(bad.importReport.warnings[0]?.code, "malformed_json");

    let nested: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 25; i++) nested = { wrap: nested };
    const deep = parseTimelineJsonText(JSON.stringify(nested));
    assert.equal(deep.importReport.warnings[0]?.code, "nesting_depth_exceeded");
  });
});
