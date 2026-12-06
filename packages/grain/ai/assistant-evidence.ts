import { answerFromDocuments, type DocumentAnswerOptions } from "./document-answer.ts";
import { chatBubble, esc, userMessageOp } from "./reasoner-kit.ts";
import type { Reasoner } from "./reasoner.ts";
import { resolveReportLayout, type ReportMetric } from "./report-layout.ts";

type EvidenceRequest =
  | { kind: "documents"; question: string; options: DocumentAnswerOptions }
  | { kind: "report"; layout: unknown; metrics: ReadonlyMap<string, ReportMetric> };

function valuesTable(metric: ReportMetric, trend = false): string {
  const rows = metric.rows ?? [];
  const [wrapper, table] = trend ? ["trend-chart__table-wrap", "trend-chart__table"] : ["table-scroll", "table"];
  return `<div class="${wrapper}"><table class="${table}"><caption>${esc(metric.label)} values</caption>` +
    `<thead><tr><th scope="col">Period</th><th scope="col">Value</th></tr></thead><tbody>` +
    rows.map(({ label, value }) => `<tr><th scope="row">${esc(label)}</th><td>${value}</td></tr>`).join("") +
    `</tbody></table></div>`;
}

function trend(metric: ReportMetric): string {
  const rows = metric.rows ?? [];
  const maximum = Math.max(1, ...rows.map(({ value }) => Math.abs(value)));
  const points = rows.map(({ value }, index) => ({
    x: 10 + index * 380 / Math.max(1, rows.length - 1),
    y: 60 - value / maximum * 50,
  }));
  return `<figure class="trend-chart"><figcaption>${esc(metric.label)} trend</figcaption>` +
    `<svg class="trend-chart__svg" viewBox="0 0 400 120" aria-hidden="true">` +
    `<polyline class="trend-chart__series" points="${points.map(({ x, y }) => `${x},${y}`).join(" ")}"></polyline>` +
    points.map(({ x, y }) => `<circle class="trend-chart__point" cx="${x}" cy="${y}" r="3"></circle>`).join("") +
    `</svg>${valuesTable(metric, true)}</figure>`;
}

async function evidenceHtml(request: EvidenceRequest): Promise<string> {
  if (request.kind === "documents") {
    const result = await answerFromDocuments(request.question, request.options);
    if (result.kind === "no-evidence") return "<p>I couldn't find relevant passages in the available documents.</p>";
    const answer = result.kind === "answer" ? `<p>${esc(result.text)}</p>` : "";
    return `${answer}<ul>${result.sources.map(({ title, locator, text }) =>
      `<li><strong>${esc(title)}</strong> (${esc(locator)})${result.kind === "excerpts" ? `<p>${esc(text)}</p>` : ""}</li>`
    ).join("")}</ul>`;
  }

  const blocks = resolveReportLayout(request.layout, request.metrics);
  if (!blocks) return "<p>I couldn't build that report from the available metrics.</p>";
  return blocks.map(({ kind, metric }) => {
    const body = kind === "stat" ? `<div class="stat"><strong class="stat__value">${metric.value}</strong> ` +
      `<span class="stat__label">${esc(metric.label)}</span></div>` :
      kind === "trend" ? trend(metric) : valuesTable(metric);
    const comparison = metric.comparison ? ` · Compared with ${esc(metric.comparison)}` : "";
    return `<section>${body}<p>${esc(metric.source)} · ${esc(metric.period)}${comparison}</p></section>`;
  }).join("");
}

/** The host opts in by routing selected chat turns. All other intents keep their original reasoner. */
export function withAssistantEvidence(
  fallback: Reasoner,
  route: (question: string) => EvidenceRequest | undefined | Promise<EvidenceRequest | undefined>,
): Reasoner {
  return {
    async decide(intent, tools) {
      if (intent.action !== "chat.send" || typeof intent.payload.text !== "string") {
        return fallback.decide(intent, tools);
      }
      const question = intent.payload.text.trim();
      const request = await route(question);
      if (!request) return fallback.decide(intent, tools);
      tools.emit(userMessageOp(intent.surface, question));
      let body: string;
      try {
        body = await evidenceHtml(request);
      } catch {
        body = "<p>I couldn't load the evidence for this request.</p>";
      }
      if (tools.cancelled()) return { ok: false, ops: [] };
      return { ok: true, ops: [{
        target: intent.surface, op: "append", commit: "committed", provenance: "ai",
        html: chatBubble("ai", "grain", `<div class="chat-message__body">${body}</div>`),
      }] };
    },
  };
}
