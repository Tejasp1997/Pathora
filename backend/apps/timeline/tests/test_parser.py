"""Unit tests for the canonical TimelineParser (stdlib unittest compatible)."""
from __future__ import annotations

import json
from pathlib import Path
import sys
import unittest

BACKEND_DIR = Path(__file__).resolve().parents[3]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.timeline.parsers import GeoJSONGenerator, ParserOptions, TimelineParser
from apps.timeline.parsers.normalizers import CoordinateNormalizer, TimestampNormalizer

FIXTURES_DIR = REPO_ROOT / "fixtures"


class CoordinateNormalizerTests(unittest.TestCase):
    def test_degree_symbol_and_whitespace(self) -> None:
        self.assertEqual(
            CoordinateNormalizer.normalize("  21.3711984° ,  74.2437204° "),
            (21.3711984, 74.2437204),
        )

    def test_negative_coordinates(self) -> None:
        self.assertEqual(
            CoordinateNormalizer.normalize("-33.8688°, -151.2093°"),
            (-33.8688, -151.2093),
        )

    def test_rejects_out_of_range_and_non_finite(self) -> None:
        self.assertIsNone(CoordinateNormalizer.normalize("91.0, 10.0"))
        self.assertIsNone(CoordinateNormalizer.normalize("10.0, 181.0"))
        self.assertIsNone(CoordinateNormalizer.normalize({"latitude": float("nan"), "longitude": 10.0}))
        self.assertIsNone(CoordinateNormalizer.normalize("bad-input"))


class TimestampNormalizerTests(unittest.TestCase):
    def test_preserves_original_and_offset(self) -> None:
        orig, utc_ms, offset, warn = TimestampNormalizer.parse("2022-12-01T05:34:30.000+05:30")
        self.assertEqual(orig, "2022-12-01T05:34:30.000+05:30")
        self.assertEqual(offset, 330)
        self.assertIsNotNone(utc_ms)
        self.assertFalse(warn)

    def test_utc_z_and_missing(self) -> None:
        _, utc_ms, offset, warn = TimestampNormalizer.parse("2023-06-15T10:00:00Z")
        self.assertEqual(offset, 0)
        self.assertIsNotNone(utc_ms)
        self.assertFalse(warn)

        orig, missing_ms, _, missing_warn = TimestampNormalizer.parse(None)
        self.assertIsNone(orig)
        self.assertIsNone(missing_ms)
        self.assertTrue(missing_warn)


class TimelineParserTests(unittest.TestCase):
    def setUp(self) -> None:
        self.parser = TimelineParser()

    def test_semantic_segments_fixture(self) -> None:
        text = (FIXTURES_DIR / "synthetic_semantic_segments.json").read_text(encoding="utf-8")
        timeline = self.parser.parse_json_text(text)

        self.assertEqual(timeline.schema_version, "1.0")
        self.assertEqual(timeline.source.format, "google_timeline_semantic_segments")
        self.assertEqual(len(timeline.segments), 3)
        self.assertEqual(timeline.import_report.semantic_segments, 3)
        self.assertEqual(timeline.import_report.path_segments, 1)
        self.assertEqual(timeline.import_report.activity_segments, 1)
        self.assertEqual(timeline.import_report.visit_segments, 1)
        self.assertEqual(timeline.import_report.valid_points, 4)
        self.assertEqual(timeline.import_report.invalid_points, 0)

        # Overlapping path + activity must BOTH be kept and produce a warning.
        overlap_warnings = [
            w for w in timeline.import_report.warnings if w.code == "overlapping_path_and_activity"
        ]
        self.assertEqual(len(overlap_warnings), 1)

        # Activity preserves source-reported distance.
        act = next(s for s in timeline.segments if s.kind == "activity")
        self.assertEqual(act.distance_meters, 24500.0)
        self.assertEqual(act.distance_source, "source_reported")
        self.assertEqual(act.activity_type, "IN_PASSENGER_VEHICLE")
        self.assertEqual(act.timezone_offset_minutes, 330)

        # Path uses calculated distance.
        path = next(s for s in timeline.segments if s.kind == "path")
        self.assertEqual(path.distance_source, "calculated")
        self.assertGreater(path.distance_meters or 0, 1000)

        # GeoJSON strictly uses [longitude, latitude].
        fc = GeoJSONGenerator.to_feature_collection(timeline)
        line = next(f for f in fc["features"] if f["geometry"]["type"] == "LineString")
        self.assertEqual(line["geometry"]["coordinates"][0], [74.24, 21.37])

    def test_edge_cases_duplicates_invalid_and_gaps(self) -> None:
        text = (FIXTURES_DIR / "synthetic_edge_cases.json").read_text(encoding="utf-8")
        timeline = self.parser.parse_json_text(text)

        self.assertEqual(timeline.import_report.invalid_points, 3)
        self.assertEqual(timeline.import_report.duplicate_points, 1)
        self.assertEqual(timeline.import_report.unsupported_records, 1)

        path = next(s for s in timeline.segments if s.kind == "path")
        # Stationary repeated coord with DIFFERENT timestamp MUST be preserved.
        self.assertEqual(len(path.points), 4)
        self.assertTrue(any(w.code == "segment_gap_detected" for w in path.warnings))

        # Gap splits LineString so no line connects across the 90-minute jump.
        fc = GeoJSONGenerator.to_feature_collection(timeline, ParserOptions(max_time_gap_seconds=1800))
        lines = [f for f in fc["features"] if f["geometry"]["type"] == "LineString"]
        self.assertEqual(len(lines), 2)

    def test_raw_locations_fixture(self) -> None:
        text = (FIXTURES_DIR / "synthetic_raw_locations.json").read_text(encoding="utf-8")
        timeline = self.parser.parse_json_text(text)
        self.assertEqual(timeline.source.format, "google_timeline_records")
        self.assertEqual(timeline.import_report.valid_points, 2)
        self.assertAlmostEqual(timeline.segments[0].points[0].latitude, 19.076, places=4)

    def test_malformed_json_and_nesting_depth(self) -> None:
        bad = self.parser.parse_json_text("{not valid json")
        self.assertEqual(bad.source.format, "invalid_json")
        self.assertEqual(bad.import_report.warnings[0].code, "malformed_json")

        nested: dict = {"leaf": 1}
        for _ in range(25):
            nested = {"wrap": nested}
        deep = self.parser.parse_json_text(json.dumps(nested))
        self.assertEqual(deep.import_report.warnings[0].code, "nesting_depth_exceeded")


if __name__ == "__main__":
    unittest.main()
