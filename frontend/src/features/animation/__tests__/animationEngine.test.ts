import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { parseTimelineJsonText } from "../../upload/parser/index.ts";
import { buildAnimationTimeline, sampleAnimationFrame } from "../engine/animationEngine.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = resolve(__dirname, "../../../../../fixtures");

describe("animationEngine", () => {
  it("builds deterministic runs and interpolates smoothly between start and end", () => {
    const text = readFileSync(resolve(FIXTURES_DIR, "synthetic_semantic_segments.json"), "utf8");
    const timeline = parseTimelineJsonText(text);
    const anim = buildAnimationTimeline(timeline.segments);

    assert.equal(anim.runs.length, 1);
    assert.ok(anim.totalLengthMeters > 15000);
    assert.ok(anim.allBounds);

    const start = sampleAnimationFrame(anim, 0);
    assert.deepEqual(start.markerCoordinate, [74.24, 21.37]);
    assert.equal(start.revealedFeatures.features.length, 0);

    const mid = sampleAnimationFrame(anim, 0.5);
    assert.ok(mid.markerCoordinate);
    assert.equal(mid.revealedFeatures.features.length, 1);
    assert.ok(mid.distanceRevealedMeters > 0 && mid.distanceRevealedMeters < anim.totalLengthMeters);

    const end = sampleAnimationFrame(anim, 1);
    assert.deepEqual(end.markerCoordinate, [74.38, 21.52]);
    assert.equal(end.revealedFeatures.features.length, 1);
    assert.equal(Math.round(end.distanceRevealedMeters), Math.round(anim.totalLengthMeters));
  });

  it("keeps gap-separated runs distinct so no false lines are drawn", () => {
    const gapTimelineJson = JSON.stringify({
      semanticSegments: [
        {
          startTime: "2023-06-15T10:00:00Z",
          endTime: "2023-06-15T12:30:00Z",
          timelinePath: [
            { point: "21.3700°, 74.2400°", time: "2023-06-15T10:00:00Z" },
            { point: "21.4000°, 74.2700°", time: "2023-06-15T10:10:00Z" },
            { point: "21.5000°, 74.3600°", time: "2023-06-15T12:00:00Z" },
            { point: "21.5300°, 74.3900°", time: "2023-06-15T12:10:00Z" },
          ],
        },
      ],
    });
    const timeline = parseTimelineJsonText(gapTimelineJson);
    const anim = buildAnimationTimeline(timeline.segments);

    assert.equal(anim.runs.length, 2);
    const end = sampleAnimationFrame(anim, 1);
    assert.equal(end.revealedFeatures.features.length, 2);
    assert.equal(end.revealedFeatures.features[0]?.geometry.coordinates.length, 2);
    assert.equal(end.revealedFeatures.features[1]?.geometry.coordinates.length, 2);
  });

  it("handles timelines with no drawable path segments gracefully", () => {
    const anim = buildAnimationTimeline([]);
    const frame = sampleAnimationFrame(anim, 0.5);
    assert.equal(frame.markerCoordinate, null);
    assert.equal(frame.revealedFeatures.features.length, 0);
  });
});
