/// <reference lib="webworker" />
import { parseTimelineJsonText, timelineToGeoJSON } from "../parser/timelineParser.ts";
import type { ParserOptions } from "../parser/types.ts";

export interface WorkerParseRequest {
  type: "parse";
  requestId: string;
  text: string;
  options?: Partial<ParserOptions>;
}

export interface WorkerParseResponse {
  type: "result" | "error";
  requestId: string;
  timeline?: ReturnType<typeof parseTimelineJsonText>;
  geojson?: ReturnType<typeof timelineToGeoJSON>;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerParseRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== "parse") return;

  try {
    const timeline = parseTimelineJsonText(msg.text, msg.options);
    const geojson = timelineToGeoJSON(timeline, msg.options);
    const response: WorkerParseResponse = {
      type: "result",
      requestId: msg.requestId,
      timeline,
      geojson,
    };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerParseResponse = {
      type: "error",
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : "Failed to parse Timeline file.",
    };
    self.postMessage(response);
  }
};
