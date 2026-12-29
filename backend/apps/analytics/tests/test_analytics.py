"""Unit tests for Milestone 3 analytics calculations."""
from __future__ import annotations

from pathlib import Path
import sys
import unittest

BACKEND_DIR = Path(__file__).resolve().parents[3]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from apps.analytics.services import compute_analytics
from apps.timeline.parsers import TimelineParser

FIXTURES_DIR = REPO_ROOT / "fixtures"


class AnalyticsServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.parser = TimelineParser()

    def test_semantic_segments_analytics_and_provenance(self) -> None:
        text = (FIXTURES_DIR / "synthetic_semantic_segments.json").read_text(encoding="utf-8")
        timeline = self.parser.parse_json_text(text)
        stats = compute_analytics(timeline)

        self.assertEqual(stats.total_segments, 3)
        self.assertEqual(stats.activity_segments, 1)
        self.assertEqual(stats.path_segments, 1)
        self.assertEqual(stats.visit_segments, 1)
        self.assertEqual(stats.total_points, 4)

        # Source-reported and calculated distances remain strictly separate.
        self.assertEqual(stats.source_reported_distance_meters, 24500.0)
        self.assertGreater(stats.calculated_distance_meters, 15000.0)
        self.assertTrue(any("double-counting" in w for w in stats.warnings))

        # Monthly breakdown uses source YYYY-MM bucket.
        self.assertEqual(len(stats.monthly_stats), 1)
        self.assertEqual(stats.monthly_stats[0].month, "2022-12")
        self.assertEqual(stats.monthly_stats[0].activity_count, 1)
        self.assertEqual(stats.monthly_stats[0].path_count, 1)
        self.assertEqual(stats.monthly_stats[0].visit_count, 1)

        # Activity breakdown matches source candidate.
        self.assertEqual(len(stats.activity_breakdown), 1)
        self.assertEqual(stats.activity_breakdown[0].activity_type, "IN_PASSENGER_VEHICLE")
        self.assertEqual(stats.activity_breakdown[0].source_reported_distance_meters, 24500.0)

        # Longest journeys reported separately by provenance.
        self.assertIsNotNone(stats.longest_source_journey)
        self.assertIsNotNone(stats.longest_calculated_journey)
        assert stats.longest_source_journey is not None
        self.assertEqual(stats.longest_source_journey.distance_source, "source_reported")

        # Year filter narrows to empty when year does not match.
        empty = compute_analytics(timeline, year="2025")
        self.assertEqual(empty.total_segments, 0)
        self.assertEqual(empty.monthly_stats, [])

    def test_edge_cases_mark_partial_data(self) -> None:
        text = (FIXTURES_DIR / "synthetic_edge_cases.json").read_text(encoding="utf-8")
        timeline = self.parser.parse_json_text(text)
        stats = compute_analytics(timeline)

        self.assertTrue(stats.is_partial)
        self.assertTrue(any("invalid coordinate" in w for w in stats.warnings))
        self.assertTrue(any("unsupported record" in w for w in stats.warnings))


if __name__ == "__main__":
    unittest.main()
