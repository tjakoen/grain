/** A passage the host has authorized for the current reader. */
export interface DocumentPassage {
  id: string;
  documentId: string;
  title: string;
  locator: string;
  text: string;
}

export interface DocumentAnswerOptions {
  /** Bind this function to the authenticated reader before searching or ranking. */
  retrieve(question: string, limit: number): Promise<readonly DocumentPassage[]>;
  /** Receives untrusted evidence as data. The host must not attach action tools. */
  generate?(question: string, evidence: readonly Readonly<DocumentPassage>[]): Promise<unknown>;
}

export type DocumentAnswer =
  | { kind: "no-evidence" }
  | { kind: "excerpts"; sources: readonly DocumentPassage[] }
  | { kind: "answer"; text: string; sources: readonly DocumentPassage[] };

const PASSAGE_LIMIT = 5;
const PASSAGE_CHARS = 1200;

/** Call only after the assistant has routed the turn to document questions. */
export async function answerFromDocuments(question: string, options: DocumentAnswerOptions): Promise<DocumentAnswer> {
  const query = question.trim();
  if (!query) return { kind: "no-evidence" };

  const passages = new Map<string, Readonly<DocumentPassage>>();
  for (const passage of (await options.retrieve(query, PASSAGE_LIMIT)).slice(0, PASSAGE_LIMIT)) {
    if (!passage.id || !passage.text.trim() || passages.has(passage.id)) continue;
    passages.set(passage.id, Object.freeze({ ...passage, text: passage.text.slice(0, PASSAGE_CHARS) }));
  }
  const evidence = [...passages.values()];
  if (!evidence.length) return { kind: "no-evidence" };
  if (options.generate) {
    const draft = await options.generate(query, Object.freeze(evidence));
    if (draft && typeof draft === "object" && "text" in draft && "citations" in draft) {
      const { text, citations } = draft;
      if (typeof text === "string" && text.trim() && Array.isArray(citations) &&
          citations.length > 0 && citations.length <= PASSAGE_LIMIT) {
        const sources = [...new Set(citations)].map((id) => passages.get(id));
        if (sources.every((source) => source !== undefined)) {
          return { kind: "answer", text: text.trim(), sources };
        }
      }
    }
  }
  return { kind: "excerpts", sources: evidence };
}
