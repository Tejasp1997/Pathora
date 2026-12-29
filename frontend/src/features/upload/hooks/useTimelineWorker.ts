import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CanonicalTimeline,
  GeoJSONFeatureCollection,
} from "../parser/types.ts";
import type {
  WorkerParseRequest,
  WorkerParseResponse,
} from "../workers/timelineParser.worker.ts";

export type UploadStatus = "idle" | "reading" | "parsing" | "ready" | "error";

export interface FileMeta {
  name: string;
  size: number;
  isDemo?: boolean;
}

export interface TimelineWorkerState {
  status: UploadStatus;
  fileMeta: FileMeta | null;
  timeline: CanonicalTimeline | null;
  geojson: GeoJSONFeatureCollection | null;
  error: string | null;
  parseFile: (file: File) => void;
  parseRawText: (text: string, meta: FileMeta) => void;
  reset: () => void;
}

const DEFAULT_MAX_MB = 100;

export function getMaxUploadBytes(): number {
  const raw = Number(import.meta.env.VITE_MAX_TIMELINE_UPLOAD_MB);
  const mb = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_MB;
  return mb * 1024 * 1024;
}

export function getMaxUploadMb(): number {
  const raw = Number(import.meta.env.VITE_MAX_TIMELINE_UPLOAD_MB);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_MB;
}

export function useTimelineWorker(): TimelineWorkerState {
  const workerRef = useRef<Worker | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);

  const [status, setStatus] = useState<UploadStatus>("idle");
  const [fileMeta, setFileMeta] = useState<FileMeta | null>(null);
  const [timeline, setTimeline] = useState<CanonicalTimeline | null>(null);
  const [geojson, setGeojson] = useState<GeoJSONFeatureCollection | null>(null);
  const [error, setError] = useState<string | null>(null);

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    activeRequestIdRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      terminateWorker();
    };
  }, [terminateWorker]);

  const dispatchToWorker = useCallback(
    (text: string, meta: FileMeta) => {
      terminateWorker();
      const worker = new Worker(
        new URL("../workers/timelineParser.worker.ts", import.meta.url),
        { type: "module" },
      );
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      workerRef.current = worker;
      activeRequestIdRef.current = requestId;

      setFileMeta(meta);
      setStatus("parsing");
      setError(null);

      worker.onmessage = (event: MessageEvent<WorkerParseResponse>) => {
        const msg = event.data;
        if (!msg || msg.requestId !== activeRequestIdRef.current) return;

        if (msg.type === "result" && msg.timeline && msg.geojson) {
          setTimeline(msg.timeline);
          setGeojson(msg.geojson);
          setStatus("ready");
          setError(null);
        } else {
          setTimeline(null);
          setGeojson(null);
          setStatus("error");
          setError(msg.error ?? "Failed to parse timeline JSON.");
        }
        terminateWorker();
      };

      worker.onerror = () => {
        setTimeline(null);
        setGeojson(null);
        setStatus("error");
        setError("Web Worker crashed while parsing the file. Verify the JSON is valid and within size limits.");
        terminateWorker();
      };

      const request: WorkerParseRequest = {
        type: "parse",
        requestId,
        text,
      };
      worker.postMessage(request);
    },
    [terminateWorker],
  );

  const parseFile = useCallback(
    (file: File) => {
      const maxBytes = getMaxUploadBytes();
      if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
        setFileMeta({ name: file.name, size: file.size });
        setStatus("error");
        setError("Please select a .json Timeline export file.");
        return;
      }
      if (file.size === 0) {
        setFileMeta({ name: file.name, size: file.size });
        setStatus("error");
        setError("The selected file is empty.");
        return;
      }
      if (file.size > maxBytes) {
        setFileMeta({ name: file.name, size: file.size });
        setStatus("error");
        setError(
          `File exceeds the ${getMaxUploadMb()} MB local preview limit. Try exporting a smaller date range.`,
        );
        return;
      }

      setFileMeta({ name: file.name, size: file.size });
      setStatus("reading");
      setError(null);

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        dispatchToWorker(text, { name: file.name, size: file.size });
      };
      reader.onerror = () => {
        setStatus("error");
        setError("Could not read the selected file from disk.");
      };
      reader.readAsText(file);
    },
    [dispatchToWorker],
  );

  const parseRawText = useCallback(
    (text: string, meta: FileMeta) => {
      dispatchToWorker(text, meta);
    },
    [dispatchToWorker],
  );

  const reset = useCallback(() => {
    terminateWorker();
    setStatus("idle");
    setFileMeta(null);
    setTimeline(null);
    setGeojson(null);
    setError(null);
  }, [terminateWorker]);

  return {
    status,
    fileMeta,
    timeline,
    geojson,
    error,
    parseFile,
    parseRawText,
    reset,
  };
}
