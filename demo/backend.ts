import type { BlockDraft, Doc, OutlineDraft } from "../shared/model.ts";
import { docTitle } from "../shared/model.ts";
import { counts, createDoc, validate } from "../shared/ops.ts";
import { fromJSON } from "../shared/export.ts";
import { type GenContext, type Snippet, subtopicKey } from "../shared/context.ts";

/**
 * An in-browser stand-in for the Express API (server/app.ts), used only by the
 * static demo build. It serves the same routes with the same shapes, so the
 * real UI runs unchanged. Instead of calling Claude it answers from content
 * the real app generated earlier (demo/content.json), and falls back to a
 * clearly labelled placeholder for anything that wasn't prepared.
 * Everything is kept in memory: reloading the page starts over.
 */

export interface DemoContent {
  /** What "Build outline" returns, whatever topic was typed. */
  outline: OutlineDraft;
  /** Prepared Explore results, keyed by parent title + subtopic. */
  blocks: (BlockDraft & { parent: string })[];
  /** The one prepared relation answer. */
  relation: BlockDraft & { between: string[] };
}

export interface BackendOptions {
  /** Simulated generation time; tests pass a no-op. */
  wait?: (ms: number) => Promise<void>;
  /** Shown when the demo can't do exactly what was asked (e.g. another topic). */
  notice?: (text: string) => void;
}

export interface Reply {
  status: number;
  data: unknown;
}

export const PLACEHOLDER_NOTE = "_(Demo placeholder.)_";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const same = (a: string, b: string) => subtopicKey(a) === subtopicKey(b);

export function createBackend(content: DemoContent, opts: BackendOptions = {}) {
  const wait = opts.wait ?? sleep;
  const docs = new Map<string, Doc>();
  let settings: Record<string, unknown> = {};
  const prepared = new Map(content.blocks.map((b) => [`${subtopicKey(b.parent)}|${subtopicKey(b.title)}`, b]));

  const ok = (data: unknown, status = 200): Reply => ({ status, data });
  const fail = (status: number, error: string): Reply => ({ status, data: { error } });
  const draftOf = ({ title, body, suggestions }: BlockDraft): BlockDraft => ({ title, body, suggestions: [...(suggestions ?? [])] });

  function explore(ctx: GenContext, subtopic: string): { draft: BlockDraft; fromCache: boolean } {
    const parent = ctx.path.at(-1)?.title ?? ctx.topic;
    const hit = prepared.get(`${subtopicKey(parent)}|${subtopicKey(subtopic)}`);
    if (hit) return { draft: draftOf(hit), fromCache: true };
    return {
      draft: {
        title: subtopic,
        body: `${PLACEHOLDER_NOTE} In the real app, Claude writes this block live from the page around it (the topic, this branch, the blocks you already have) and your learner profile, then suggests the next subtopics to explore.`,
        suggestions: [],
      },
      fromCache: false,
    };
  }

  function relate(ctx: GenContext, question: string): BlockDraft {
    const a = ctx.relation?.a.at(-1)?.title ?? "A";
    const b = ctx.relation?.b.at(-1)?.title ?? "B";
    const [x, y] = content.relation.between;
    if ((same(a, x) && same(b, y)) || (same(a, y) && same(b, x))) return draftOf(content.relation);
    return {
      title: /differ/i.test(question) ? `${a} vs ${b}` : `${a} ↔ ${b}`,
      body: `${PLACEHOLDER_NOTE} **${question}**\n\nIn the real app, Claude reads both blocks and writes the relationship as its own note. This demo has one prepared answer: try relating **${x}** with **${y}**.`,
      suggestions: [],
    };
  }

  function rewrite(current: Snippet): BlockDraft {
    return {
      title: current.title,
      body: `${PLACEHOLDER_NOTE} In the real app, Claude writes a fresh version of “${current.title}” here. Nothing changes unless you choose to use it.`,
      suggestions: [],
    };
  }

  async function handle(method: string, path: string, body: unknown): Promise<Reply> {
    const b = (body ?? {}) as Record<string, unknown>;
    const parts = path.replace(/^\/api\/?/, "").split("/").filter(Boolean);
    const route = `${method} ${parts.map((p, i) => (i === 1 && parts[0] === "docs" && p !== "import" ? ":id" : p)).join("/")}`;
    const docId = parts[1];

    switch (route) {
      case "GET status":
        return ok({ provider: "web-demo", model: "prepared content" });
      case "GET settings":
        return ok(settings);
      case "PUT settings":
        settings = { ...settings, ...b };
        return ok(settings);
      case "GET docs":
        return ok(
          [...docs.values()]
            .map((d) => {
              const c = counts(d);
              return { id: d.id, title: docTitle(d), blocks: c.blocks, explored: c.explored, updatedAt: d.updatedAt };
            })
            .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)),
        );
      case "POST docs": {
        const topic = typeof b.topic === "string" ? b.topic.trim() : "";
        if (!topic) return fail(400, "topic is required");
        await wait(1300);
        const o = content.outline;
        if (!/optim/i.test(topic)) opts.notice?.(`This demo only has “${o.title}” preloaded, so that's what you got.`);
        const doc = createDoc({ ...o, sections: o.sections.map(draftOf), suggestions: [...o.suggestions] });
        docs.set(doc.id, doc);
        return ok(doc, 201);
      }
      case "POST docs/import": {
        try {
          const doc = fromJSON(body);
          docs.set(doc.id, doc);
          return ok(doc, 201);
        } catch (e) {
          return fail(400, (e as Error).message);
        }
      }
      case "GET docs/:id": {
        const doc = docs.get(docId);
        return doc ? ok(structuredClone(doc)) : fail(404, "Not found");
      }
      case "PUT docs/:id": {
        const doc = body as Doc;
        if (!doc || doc.id !== docId) return fail(400, "Document id mismatch");
        const errs = validate(doc);
        if (errs.length) return fail(422, `Refusing to save an inconsistent document: ${errs[0]}`);
        docs.set(docId, structuredClone(doc));
        return ok({ ok: true, updatedAt: doc.updatedAt });
      }
      case "DELETE docs/:id":
        docs.delete(docId);
        return ok({ ok: true });
      case "POST docs/:id/explore": {
        const r = explore(b.context as GenContext, String(b.subtopic ?? ""));
        await wait(r.fromCache ? 450 : 1100);
        return ok(r);
      }
      case "POST docs/:id/relate":
        await wait(1200);
        return ok({ draft: relate(b.context as GenContext, String(b.question ?? "")) });
      case "POST docs/:id/rewrite":
        await wait(900);
        return ok({ draft: rewrite(b.current as Snippet) });
      case "POST docs/:id/cache/invalidate":
      case "DELETE cache":
        return ok({ ok: true });
      default:
        return fail(404, `No demo route for ${method} ${path}`);
    }
  }

  return { handle };
}

/** Routes the app's `fetch("/api/…")` calls to the in-browser backend. */
export function installFetchShim(backend: ReturnType<typeof createBackend>) {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    if (!url.pathname.startsWith("/api/")) return realFetch(input, init);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const { status, data } = await backend.handle(method, url.pathname, body);
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
}
