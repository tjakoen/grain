// grain/ai/escape.ts: the one HTML escape for grain's TypeScript renderers. Text and attribute
// safe: it covers & < > and the double quote. Client-safe, no imports.
export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
