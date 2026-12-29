import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { parseTimelineJsonText } from "../../upload/parser/index.ts";
import { computeAnalytics, formatKm, formatSeconds } from "../analytics.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = resolve(__dirname, "../../../../../fixtures");

describe("computeAnalytics", () => {
  it("computes provenance-separated metrics for semantic segments fixture", () => {
    const text = readFileSync(resolve(FIXTURES_DIR, "synthetic_semantic_segments.json"), "utf8");
    const timeline = parseTimelineJsonText(text);
    const stats = computeAnalytics(timeline);

    assert.equal(stats.totalSegments, 3);
    assert.equal(stats.activitySegments, 1);
    assert.equal(stats.pathSegments, 1);
    assert.equal(stats.visitSegments, 1);
    assert.equal(stats.totalPoints, 4);
    assert.equal(stats.sourceReportedDistanceMeters, 24500);
    assert.ok(stats.calculatedDistanceMeters > 15000);
    assert.ok(stats.warnings.some((w) => w.includes("double-counting")));

    assert.equal(stats.monthlyStats.length, 1);
    assert.equal(stats.monthlyStats[0]?.month, "2022-12");

    assert.equal(stats.activityBreakdown.length, 1);
    assert.equal(stats.activityBreakdown[0]?.activityType, "IN_PASSENGER_VEHICLE");
    assert.equal(stats.activityBreakdown[0]?.sourceReportedDistanceMeters, 24500);

    assert.equal(stats.longestSourceJourney?.distanceSource, "source_reported");
    assert.equal(stats.longestCalculatedJourney?.distanceSource, "calculated");

    const empty = computeAnalytics(timeline, "2025");
    assert.equal(empty.totalSegments, 0);
    assert.equal(empty.monthlyStats.length, 0);
  });

  it("flags partial data warnings for edge cases fixture", () => {
    const text = readFileSync(resolve(FIXTURES_DIR, "synthetic_edge_cases.json"), "utf8");
    const timeline = parseTimelineJsonText(text);
    const stats = computeAnalytics(timeline);

    assert.equal(stats.isPartial, true);
    assert.ok(stats.warnings.some((w) => w.includes("invalid coordinate")));
    assert.ok(stats.warnings.some((w) => w.includes("unsupported record")));
  });

  it("formats km and durations cleanly", () => {
    assert.equal(formatKm(24500), "24.50 km");
    assert.equal(formatSeconds(5400), "1h 30m");
  });
});
