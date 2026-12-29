// mill/adapters/grain/grain-adapter.ts — the reference render adapter: emit BATCH+GRAIN.
//
// It produces FINAL semantic HTML carrying GRAIN classes (`.list`, `.badge`, `.code-block`,
// `.figure`, `.callout`) — NOT data-bound component tags. Reason: BATCH's createRenderer
// REPLACES a registered component tag's children with its own template, so emitting
// `<b-text>literal prose</b-text>` would discard the prose. Bare `<p>/<h*>/<a>/<li>` are
// already styled by grain's global.css + grain.css; the three content components ship their
// own CSS. The `html` node is the escape hatch: raw `<b-…>` tags in the Markdown pass
// through untouched, and BATCH composes THOSE at request time (they ARE data-bound).
//
// This module imports nothing from grain/ or batch/ — the coupling is a name/CSS-class
// contract (strings), the cleanest possible seam. Live-route mounting + createRenderer
// wiring arrives with piece 3; this is a plain module.
//
// Grade guardrail (mill/PLAN.md): output is clean/human — never grain, never data-commit.
// The layout stamps `data-grade="smooth"` as a positive assertion; renderGrainDocument
// verifies it.
import { dateRailBody, wantsDateRail } from "./date-rail.ts";
import type {
  RenderAdapter, BlockHandlers, InlineHandlers, LayoutFn, Frontmatter, RenderResult,
} from "../../core/types.ts";
import { renderDocument, escapeHtml } from "../../core/engine.ts";
import { assertHumanGrade } from "../../core/grade.ts";
import { inlineText } from "../../core/markdown.ts";
import { slugifyHeading } from "../../core/slug.ts";

const asArray = (v: Frontmatter[string] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

// internal `note:slug` → `/notes/slug`; everything else passes through. A consumer with a
// different content root overrides this via options (the slug/link-resolution open question).
function defaultResolveLink(href: string): string {
  if (href.startsWith("note:")) return "/notes/" + href.slice(5);
  return href;
}

// Markdown can come from anyone who can open a pull request, so a link or image target keeps
// only the schemes a page needs: http, https, mailto, tel, raster data: images, and anything
// relative. Everything else (javascript:, vbscript:, other data:) becomes "#". Control
// characters and spaces are stripped first because browsers ignore them inside a scheme.
// Applied after the consumer's resolveLink too. Raw HTML passthrough is not covered by this.
const SAFE_SCHEME = /^(?:https?:|mailto:|tel:|data:image\/(?:png|jpe?g|gif|webp);)/i;
function safeHref(href: string): string {
  // eslint-disable-next-line no-control-regex
  const bare = href.replace(/[\x00-\x20]/g, "");
  return !/^[a-z][a-z0-9+.-]*:/i.test(bare) || SAFE_SCHEME.test(bare) ? href : "#";
}

// Stable heading ids (core/slug.ts): every rendered ## / ### carries `id="{slug}"` so a
// section is citable/anchorable out of the box — a consumer's corpus builder or ToC imports
// the SAME slugifyHeading and the two can't drift. Level 1 (the page's own <h1>, owned by
// the layout), level 4+ (too granular to be a citable "section"), and a heading whose text
// slugs to "" (pure punctuation) fall through to the bare heading shape. `surfaces` adds the
// grain-vocabulary `data-surface="anchor:{slug}"` operable marker (opt-in via
// options.headingSurfaces — it means something only to an app wired for grain's spotlight).
const heading = (surfaces: boolean): BlockHandlers["heading"] => (n, ctx) => {
  const slug = (n.level === 2 || n.level === 3) ? slugifyHeading(inlineText(n.children)) : "";
  if (!slug) return `<h${n.level}>${ctx.renderInline(n.children)}</h${n.level}>`;
  const surface = surfaces ? ` data-surface="anchor:${ctx.escape(slug)}"` : "";
  return `<h${n.level} id="${ctx.escape(slug)}"${surface}>${ctx.renderInline(n.children)}</h${n.level}>`;
};

// The default fenced-code rendering. Exported because the diagrams module composes over it:
// a mermaid fence with a prepared SVG becomes a figure, everything else must fall back to
// exactly this, and re-implementing it there would be two escaping rules that can drift.
export const grainCodeBlock: BlockHandlers["code"] = (n, ctx) => {
  const lang = n.lang ? ` data-lang="${ctx.escape(n.lang)}"` : "";
  return `<pre class="code-block" tabindex="0"${lang}><code>${ctx.escape(n.value)}</code></pre>`;
};

// ---- block map (node → GRAIN tag) ------------------------------------------
const block: BlockHandlers = {
  heading: heading(false),
  paragraph: (n, ctx) => `<p>${ctx.renderInline(n.children)}</p>`,
  list: (n, ctx) => {
    const tag = n.ordered ? "ol" : "ul";
    const variant = n.ordered ? ` data-variant="ordered"` : "";
    const items = n.items.map(it => `<li class="list__item">${ctx.renderInline(it)}</li>`).join("");
    return `<${tag} class="list"${variant}>${items}</${tag}>`;
  },
  code: grainCodeBlock,
  blockquote: (n, ctx) => `<blockquote class="callout">${ctx.renderInline(n.children)}</blockquote>`,
  image: (n, ctx) => {
    const cap = n.alt ? `<figcaption class="figure__caption">${ctx.escape(n.alt)}</figcaption>` : "";
    return `<figure class="figure"><img src="${ctx.escape(ctx.resolveLink(n.src))}" alt="${ctx.escape(n.alt)}">${cap}</figure>`;
  },
  thematicBreak: () => `<hr class="rule">`,
  table: (n, ctx) => {
    const cells = (row: typeof n.header, tag: "th" | "td") =>
      row.map(c => `<${tag}>${ctx.renderInline(c)}</${tag}>`).join("");
    const body = n.rows.map(r => `<tr>${cells(r, "td")}</tr>`).join("");
    return `<div class="table-scroll"><table class="table"><thead><tr>${cells(n.header, "th")}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
  html: (n) => n.value,   // escape hatch: raw component tags → BATCH composes them
};

// ---- inline map ------------------------------------------------------------
const inline: InlineHandlers = {
  text: (n, ctx) => ctx.escape(n.value),
  strong: (n, ctx) => `<strong>${ctx.renderInline(n.children)}</strong>`,
  em: (n, ctx) => `<em>${ctx.renderInline(n.children)}</em>`,
  codeSpan: (n, ctx) => `<code class="code-inline">${ctx.escape(n.value)}</code>`,
  link: (n, ctx) => {
    const href = ctx.resolveLink(n.href);
    return `<a href="${ctx.escape(href)}"${ctx.linkAttrs(href)}>${ctx.renderInline(n.children)}</a>`;
  },
  image: (n, ctx) => `<img src="${ctx.escape(ctx.resolveLink(n.src))}" alt="${ctx.escape(n.alt)}">`,
};

// ---- layouts (document → GRAIN organism) -----------------------------------
// MILL ships a sensible default; the consumer supplies its `type → layout` registry (the
// "engine implemented by the consumer" model). Default = an editorial note masthead.
const defaultLayout: LayoutFn = ({ title, frontmatter, body }) => {
  const str = (k: string): string => typeof frontmatter[k] === "string" ? (frontmatter[k] as string) : "";
  const meta = [str("date"), str("readingTime")].filter(Boolean).map(escapeHtml).join(" · ");
  const byline = meta ? `<p class="byline">${meta}</p>` : "";
  const heading = title ? `<h1 class="masthead">${escapeHtml(title)}</h1>` : "";
  const lede = str("subtitle") ? `<p class="note__lede">${escapeHtml(str("subtitle"))}</p>` : "";
  const tags = asArray(frontmatter.tags);
  const badges = tags.length
    ? `<div class="note__tags">${tags.map(t => `<span class="badge" data-status="active">${escapeHtml(t)}</span>`).join(" ")}</div>`
    : "";
  const head = (heading || byline || lede || badges)
    ? `<header class="note__head">${heading}${byline}${lede}${badges}<hr class="rule"></header>` : "";
  // `layout: timeline` opts the note into GRAIN's date rail (see date-rail.ts).
  const rail = wantsDateRail(frontmatter);
  const content = rail ? dateRailBody(body) : body;
  const layoutAttr = rail ? ` data-layout="timeline"` : "";
  // data-grade="smooth" = a positive human-grade assertion (the guardrail; only the AI grains).
  return `<article class="note"${layoutAttr} data-grade="smooth">${head}${content}</article>`;
};

export interface GrainAdapterOptions {
  /** consumer-owned `type → layout` registry (frontmatter `type` selects one) */
  layouts?: Record<string, LayoutFn>;
  /** fallback layout when `type` isn't in the registry (default = editorial note) */
  defaultLayout?: LayoutFn;
  /** override internal link/asset resolution (default = `note:slug` → `/notes/slug`) */
  resolveLink?: (href: string) => string;
  /** extra attributes per rendered link, spliced into the `<a>` as-is (lead with a space).
   *  MILL renders links; which of them leave the site is the consumer's policy, so this is a
   *  hook and not a setting. `externalLinkAttrs(origin)` below is the usual answer. */
  linkAttrs?: (href: string) => string;
  /** override individual block handlers (the consumer's block-map overrides) */
  blockOverrides?: Partial<BlockHandlers>;
  /** override individual inline handlers */
  inlineOverrides?: Partial<InlineHandlers>;
  /** also stamp `data-surface="anchor:{slug}"` on id-carrying headings — grain's spotlight
   *  resolves travel targets via [data-surface], so a marked heading becomes spotlightable.
   *  Opt-in: the marker is grain-app vocabulary, not content (default false). */
  headingSurfaces?: boolean;
}

export function createGrainAdapter(options: GrainAdapterOptions = {}): RenderAdapter {
  const layouts = options.layouts ?? {};
  const fallback = options.defaultLayout ?? defaultLayout;
  return {
    block: { ...block, heading: heading(options.headingSurfaces ?? false), ...options.blockOverrides },
    inline: { ...inline, ...options.inlineOverrides },
    layout: (input) => (layouts[input.type] ?? fallback)(input),
    escape: escapeHtml,
    resolveLink: (href) => safeHref((options.resolveLink ?? defaultResolveLink)(href)),
    linkAttrs: options.linkAttrs,
  };
}

// The usual `linkAttrs`: send off-site links to a new tab. Supplied here so every consumer
// agrees on what "external" means instead of each inventing it — an absolute http(s) URL whose
// host is not the site's own. Root-relative paths, in-page anchors, and non-web schemes
// (mailto:, tel:) are all left alone: a mail client opening in a torn-off tab is a bug, and a
// same-site link that steals a tab defeats the point of having them.
export function externalLinkAttrs(siteOrigin: string): (href: string) => string {
  let host = "";
  try { host = new URL(siteOrigin).host; } catch { /* no origin ⇒ nothing counts as internal */ }
  return (href) => {
    if (!/^https?:\/\//i.test(href)) return "";
    let target = "";
    try { target = new URL(href).host; } catch { return ""; }
    if (!target || target === host) return "";
    return ` target="_blank" rel="noopener noreferrer"`;
  };
}

// Convenience: render with the GRAIN adapter AND enforce the grade guardrail (throws if the
// output would read as AI-authored). Prefer this over renderDocument(raw, createGrainAdapter()).
export function renderGrainDocument(raw: string, options?: GrainAdapterOptions): RenderResult {
  const result = renderDocument(raw, createGrainAdapter(options));
  assertHumanGrade(result.html);
  return result;
}
