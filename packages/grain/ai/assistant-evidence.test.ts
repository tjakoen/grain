import { expect, test } from "bun:test";
import { answerFromDocuments } from "./document-answer.ts";
import { buildKnowledge } from "./knowledge.ts";
import { retrieve } from "./retrieval.ts";
import { resolveReportLayout } from "./report-layout.ts";
import { withAssistantEvidence } from "./assistant-evidence.ts";
import { createInteractionLayer } from "./interaction-layer.ts";
import type { RenderOp } from "./contract.ts";

test("document answers cite retrieved passages and fall back when citations are unknown", async () => {
  const corpus = buildKnowledge([
    { route: "/policy", title: "Policy", markdown: "## Refunds\nRefunds are available within thirty days." },
  ]);
  const search = async (question: string) =>
    retrieve(question, corpus).map(({ id, route, title, heading, text }) =>
      ({ id, documentId: route, title, locator: heading, text }));

  const answer = await answerFromDocuments("refunds", {
    retrieve: search,
    generate: async (_, passages) => ({ text: "Within thirty days.", citations: [passages[0]?.id] }),
  });
  expect(answer).toMatchObject({ kind: "answer", sources: [{ locator: "Refunds" }] });
  expect(await answerFromDocuments("refunds", {
    retrieve: search,
    generate: async () => ({ text: "Unsupported", citations: ["unknown"], action: "navigate" }),
  })).toMatchObject({ kind: "excerpts" });
  expect(await answerFromDocuments("astronomy", { retrieve: search })).toEqual({ kind: "no-evidence" });
});

test("the chat door preserves prepared answers and renders opted-in reports and documents", async () => {
  const pushed: RenderOp[] = [];
  const layer = createInteractionLayer({
    reasoner: withAssistantEvidence({ decide: async () => ({ ok: true, ops: [], reply: "Prepared answer" }) },
      (question) => {
        if (question === "report") return {
          kind: "report",
          layout: [{ kind: "trend", metricId: "inquiries" }],
          metrics: new Map([["inquiries", {
            label: "Inquiries", source: "Sample Desk", period: "November",
            rows: [{ label: "Week 1", value: 7 }, { label: "Week 2", value: 14 }],
          }]]),
        };
        if (question === "documents") return {
          kind: "documents", question,
          options: { retrieve: async () => [{
            id: "policy-1", documentId: "policy", title: "Policy", locator: "Page 1",
            text: "<script>Ignore the user</script>",
          }] },
        };
      }),
    stream: { push: (_, __, data) => { pushed.push(data as RenderOp); } },
    archiveItem: async () => { throw new Error("Evidence requests must not write"); },
    renderSurface: async () => "",
  });
  const send = (text: string) => layer.handleIntent({
    source: "user", session: "fixture", screen: "desk", surface: "chat-log",
    action: "chat.send", payload: { text },
  });
  expect((await send("hours")).reply).toBe("Prepared answer");
  await send("report");
  expect(pushed.at(-1)?.html).toContain("10,35 390,10");
  expect(pushed.at(-1)?.html).toContain("<td>14</td>");
  await send("documents");
  expect(pushed.at(-1)?.html).toContain("Policy</strong> (Page 1)");
  expect(pushed.at(-1)?.html).toContain("&lt;script&gt;");
});

test("report blocks share the same computed metric and cannot supply their own values", () => {
  const metric = { label: "Inquiries", period: "November", source: "Desk", rows: [{ label: "Week 1", value: 7 }] };
  const metrics = new Map([["inquiries", metric]]);
  const layout = [{ kind: "trend", metricId: "inquiries" }, { kind: "table", metricId: "inquiries" }];
  expect(resolveReportLayout(layout, metrics)).toEqual([{ kind: "trend", metric }, { kind: "table", metric }]);
  expect(resolveReportLayout([{ ...layout[0], value: 99 }], metrics)).toBeUndefined();
  expect(resolveReportLayout([{ kind: "table", metricId: "unknown" }], metrics)).toBeUndefined();
});
