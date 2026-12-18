import type { SignalDataset } from "../types";
import { SAMPLE_SIGNALS } from "./sampleSignals";

/** Fixed clock so scores do not move with the wall clock. */
export const DATASET_AS_OF = "2026-12-17T18:00:00.000Z";

export const SAMPLE_NOTICE =
  "示例数据。这些信号是为演示编写的，不是真实的帖子、论文或仓库，里面的数字也不是真实受众的测量值。";

export function getSampleDataset(): SignalDataset {
  return {
    id: "sample",
    label: "内置示例数据",
    kind: "sample",
    asOf: DATASET_AS_OF,
    notice: SAMPLE_NOTICE,
    signals: SAMPLE_SIGNALS,
  };
}
