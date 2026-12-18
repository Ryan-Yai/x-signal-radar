import type { SignalDataset } from "../types";
import { SAMPLE_SIGNALS } from "./sampleSignals";

/** Fixed clock so scores do not move with the wall clock. */
export const DATASET_AS_OF = "2026-12-17T18:00:00.000Z";

export const SAMPLE_NOTICE =
  "Sample data. These signals were written for this demo. They are not live posts, papers, or repositories, and the counts are not measurements of a real audience.";

export function getSampleDataset(): SignalDataset {
  return {
    id: "sample",
    label: "Bundled sample dataset",
    kind: "sample",
    asOf: DATASET_AS_OF,
    notice: SAMPLE_NOTICE,
    signals: SAMPLE_SIGNALS,
  };
}
