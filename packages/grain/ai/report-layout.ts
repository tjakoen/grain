export type ReportBlockKind = "stat" | "trend" | "table";

export interface ReportMetric {
  label: string;
  source: string;
  period: string;
  comparison?: string;
  value?: number;
  rows?: readonly { label: string; value: number }[];
}

export interface ReportBlock {
  kind: ReportBlockKind;
  metric: ReportMetric;
}

/** Resolve an untrusted layout against the host's authorized, computed metrics. */
export function resolveReportLayout(
  layout: unknown,
  metrics: ReadonlyMap<string, ReportMetric>,
): ReportBlock[] | undefined {
  if (!Array.isArray(layout) || layout.length === 0 || layout.length > 12) return;
  const blocks: ReportBlock[] = [];
  for (const block of layout) {
    if (!block || typeof block !== "object" || Array.isArray(block)) return;
    const { kind, metricId } = block;
    if (Object.keys(block).length !== 2 || typeof metricId !== "string") return;
    if (kind !== "stat" && kind !== "trend" && kind !== "table") return;
    const metric = metrics.get(metricId);
    if (!metric) return;
    const hasData = kind === "stat" ? Number.isFinite(metric.value) :
      metric.rows && metric.rows.length > 0 && metric.rows.length <= 200 &&
      metric.rows.every(({ value }) => Number.isFinite(value));
    if (!hasData) return;
    blocks.push({ kind, metric });
  }
  return blocks;
}
