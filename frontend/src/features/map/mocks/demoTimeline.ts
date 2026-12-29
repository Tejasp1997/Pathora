/**
 * Clearly labeled synthetic demo data (not real personal location history).
 * Mirrors fixtures/synthetic_semantic_segments.json.
 */
export const SYNTHETIC_DEMO_JSON = JSON.stringify(
  {
    semanticSegments: [
      {
        startTime: "2022-12-01T05:30:00.000+05:30",
        endTime: "2022-12-01T07:30:00.000+05:30",
        startTimeTimezoneUtcOffsetMinutes: 330,
        endTimeTimezoneUtcOffsetMinutes: 330,
        timelinePath: [
          { point: "21.3700000°, 74.2400000°", time: "2022-12-01T05:35:00.000+05:30" },
          { point: "21.4500000°, 74.3100000°", time: "2022-12-01T06:00:00.000+05:30" },
          { point: "21.5200000°, 74.3800000°", time: "2022-12-01T06:25:00.000+05:30" },
        ],
      },
      {
        startTime: "2022-12-01T05:34:30.000+05:30",
        endTime: "2022-12-01T07:26:22.000+05:30",
        startTimeTimezoneUtcOffsetMinutes: 330,
        endTimeTimezoneUtcOffsetMinutes: 330,
        activity: {
          start: { latLng: "21.3700000°, 74.2400000°" },
          end: { latLng: "21.5200000°, 74.3800000°" },
          distanceMeters: 24500.0,
          topCandidate: {
            type: "IN_PASSENGER_VEHICLE",
            probability: 0.92,
          },
        },
      },
      {
        startTime: "2022-12-01T08:00:00.000+05:30",
        endTime: "2022-12-01T09:15:00.000+05:30",
        startTimeTimezoneUtcOffsetMinutes: 330,
        endTimeTimezoneUtcOffsetMinutes: 330,
        visit: {
          topCandidate: {
            placeId: "synthetic-place-001",
            semanticType: "UNKNOWN",
            probability: 0.85,
            placeLocation: { latLng: "21.5200000°, 74.3800000°" },
          },
        },
      },
    ],
  },
  null,
  2,
);
