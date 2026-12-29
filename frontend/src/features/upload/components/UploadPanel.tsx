import { useRef, useState } from "react";
import type { DragEvent, ChangeEvent } from "react";
import { formatFileSize } from "../../map/utils/filterSegments.ts";
import { getMaxUploadMb } from "../hooks/useTimelineWorker.ts";
import type { FileMeta, UploadStatus } from "../hooks/useTimelineWorker.ts";

interface UploadPanelProps {
  status: UploadStatus;
  fileMeta: FileMeta | null;
  error: string | null;
  onSelectFile: (file: File) => void;
  onLoadDemo: () => void;
  onReset: () => void;
}

export function UploadPanel({
  status,
  fileMeta,
  error,
  onSelectFile,
  onLoadDemo,
  onReset,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const maxMb = getMaxUploadMb();
  const isBusy = status === "reading" || status === "parsing";

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onSelectFile(file);
    e.target.value = "";
  };

  return (
    <section className="card upload-card" aria-labelledby="upload-heading">
      <div className="upload-header">
        <h2 id="upload-heading">Import Google Maps Timeline</h2>
        <span className="badge badge-privacy">Local-only preview</span>
      </div>

      <p className="muted">
        Select a Google Maps Timeline JSON export (<code>semanticSegments</code>). Parsing runs
        inside a browser Web Worker — your file is <strong>never uploaded</strong> when you select it.
      </p>

      <div
        className={`dropzone ${isDragging ? "dropzone-active" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        role="region"
        aria-label="Timeline JSON dropzone"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="sr-only"
          id="timeline-file-input"
          disabled={isBusy}
        />

        <p className="dropzone-title">
          {isBusy ? "Processing locally in Web Worker..." : "Drag and drop your timeline.json here"}
        </p>
        <p className="muted small">Supported format: .json · Maximum size: {maxMb} MB</p>

        <div className="button-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => inputRef.current?.click()}
            disabled={isBusy}
          >
            Browse JSON file
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onLoadDemo}
            disabled={isBusy}
          >
            Load synthetic demo
          </button>
          {(fileMeta || status !== "idle") && (
            <button type="button" className="btn btn-ghost" onClick={onReset}>
              {isBusy ? "Cancel" : "Reset"}
            </button>
          )}
        </div>
      </div>

      {fileMeta && (
        <div className="file-meta" aria-live="polite">
          <span>
            <strong>File:</strong> {fileMeta.name} ({formatFileSize(fileMeta.size)})
            {fileMeta.isDemo ? " — synthetic demo data" : ""}
          </span>
          <span className="status-pill" data-status={status}>
            {status === "reading" && "Reading file"}
            {status === "parsing" && "Parsing in worker"}
            {status === "ready" && "Ready"}
            {status === "error" && "Error"}
          </span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Could not import file:</strong> {error}
        </div>
      )}
    </section>
  );
}
