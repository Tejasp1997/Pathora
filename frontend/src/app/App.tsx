import { useState } from "react";
import { AnalyticsDashboard } from "../features/analytics/components/AnalyticsDashboard.tsx";
import { AnimationPlayer } from "../features/animation/components/AnimationPlayer.tsx";
import { MapExplorer } from "../features/map/components/MapExplorer.tsx";
import { SYNTHETIC_DEMO_JSON } from "../features/map/mocks/demoTimeline.ts";
import { ImportReportCard } from "../features/upload/components/ImportReportCard.tsx";
import { UploadPanel } from "../features/upload/components/UploadPanel.tsx";
import { useTimelineWorker } from "../features/upload/hooks/useTimelineWorker.ts";

type ActiveTab = "upload" | "map" | "analytics" | "animation";

export function App() {
  const { status, fileMeta, timeline, error, parseFile, parseRawText, reset } =
    useTimelineWorker();
  const [activeTab, setActiveTab] = useState<ActiveTab>("upload");

  const handleLoadDemo = () => {
    parseRawText(SYNTHETIC_DEMO_JSON, {
      name: "synthetic_semantic_segments.json",
      size: SYNTHETIC_DEMO_JSON.length,
      isDemo: true,
    });
  };

  const handleReset = () => {
    reset();
    setActiveTab("upload");
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <h1>Journey Studio</h1>
          <p>Privacy-first Google Maps Timeline explorer</p>
        </div>

        <nav className="nav-tabs" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-tab ${activeTab === "upload" ? "active" : ""}`}
            onClick={() => setActiveTab("upload")}
          >
            Upload Timeline
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === "map" ? "active" : ""}`}
            onClick={() => setActiveTab("map")}
            disabled={!timeline}
          >
            Explore Map
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === "analytics" ? "active" : ""}`}
            onClick={() => setActiveTab("analytics")}
            disabled={!timeline}
          >
            Travel Statistics
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === "animation" ? "active" : ""}`}
            onClick={() => setActiveTab("animation")}
            disabled={!timeline}
          >
            Animation
          </button>
        </nav>
      </header>

      <main className="app-main">
        {activeTab === "upload" && (
          <>
            <UploadPanel
              status={status}
              fileMeta={fileMeta}
              error={error}
              onSelectFile={parseFile}
              onLoadDemo={handleLoadDemo}
              onReset={handleReset}
            />

            {timeline && (
              <ImportReportCard
                timeline={timeline}
                isDemo={fileMeta?.isDemo}
                onViewMap={() => setActiveTab("map")}
              />
            )}
          </>
        )}

        {activeTab === "map" && timeline && <MapExplorer timeline={timeline} />}
        {activeTab === "analytics" && timeline && <AnalyticsDashboard timeline={timeline} />}
        {activeTab === "animation" && timeline && <AnimationPlayer timeline={timeline} />}
      </main>
    </div>
  );
}
