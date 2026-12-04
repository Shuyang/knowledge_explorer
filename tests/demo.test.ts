import { describe, expect, it } from "vitest";
import type { BlockDraft, Doc } from "../shared/model.ts";
import { addChild, inkChain, ink } from "../shared/ops.ts";
import { contextFor } from "../shared/context.ts";
import { createBackend, PLACEHOLDER_NOTE, type DemoContent } from "../demo/backend.ts";
import content from "../demo/content.json";

const demo = content as DemoContent;
const backend = () => createBackend(demo, { wait: async () => {} });

async function newDoc(b = backend(), topic = "ML Optimizer") {
  const r = await b.handle("POST", "/api/docs", { topic });
  expect(r.status).toBe(201);
  return { b, doc: r.data as Doc };
}

async function explore(b: ReturnType<typeof backend>, doc: Doc, parentId: string, subtopic: string) {
  const r = await b.handle("POST", `/api/docs/${doc.id}/explore`, { parentId, subtopic, newBlockId: "x", context: contextFor(doc, parentId) });
  expect(r.status).toBe(200);
  return r.data as { draft: BlockDraft; fromCache: boolean };
}

describe("demo backend", () => {
  it("builds the preloaded outline as a valid doc, whatever the topic", async () => {
    const notices: string[] = [];
    const b = createBackend(demo, { wait: async () => {}, notice: (t) => notices.push(t) });
    const { doc } = await newDoc(b, "Cooking");
    const root = doc.blocks[doc.rootId];
    expect(root.title).toBe("ML Optimizer");
    expect(root.lifecycle).toBe("inked");
    expect(root.childIds.map((id) => doc.blocks[id].lifecycle)).toEqual(demo.outline.sections.map(() => "explored"));
    expect(notices).toHaveLength(1);
    expect((await b.handle("PUT", `/api/docs/${doc.id}`, doc)).status).toBe(200);
    expect(((await b.handle("GET", "/api/docs", undefined)).data as unknown[]).length).toBe(1);
  });

  it("has prepared content for every suggestion in the fixture", async () => {
    const { b, doc: start } = await newDoc();
    let doc = start;
    // Walk the whole preloaded tree through the API, the way a visitor would.
    const queue = [...doc.blocks[doc.rootId].childIds];
    let explored = 0;
    while (queue.length) {
      const id = queue.shift()!;
      for (const s of doc.blocks[id].suggestions) {
        const { draft, fromCache } = await explore(b, doc, id, s);
        expect(fromCache, `${doc.blocks[id].title} → ${s}`).toBe(true);
        const childId = `c${++explored}`;
        doc = addChild(doc, id, draft, { id: childId });
        queue.push(childId);
      }
    }
    expect(explored).toBe(demo.blocks.length);
  });

  it("answers anything else with a labelled placeholder", async () => {
    const { b, doc } = await newDoc();
    const { draft, fromCache } = await explore(b, doc, doc.blocks[doc.rootId].childIds[0], "Something new");
    expect(fromCache).toBe(false);
    expect(draft.title).toBe("Something new");
    expect(draft.body).toContain(PLACEHOLDER_NOTE);
  });

  it("serves the prepared relation for its two blocks, in either order", async () => {
    const { b, doc: d0 } = await newDoc();
    const sections = d0.blocks[d0.rootId].childIds;
    const adaptive = sections.find((id) => d0.blocks[id].title === "Adaptive Learning Rate Methods")!;
    const momentum = sections.find((id) => d0.blocks[id].title === "Momentum Methods")!;
    const { draft } = await explore(b, d0, adaptive, "Adam");
    const doc = addChild(d0, adaptive, draft, { id: "adam" });
    const ask = async (a: string, c: string) => {
      const ctx = { ...contextFor(doc, a), relation: { a: contextFor(doc, a).path, b: contextFor(doc, c).path } };
      return ((await b.handle("POST", `/api/docs/${doc.id}/relate`, { linkId: "l", question: "How do they differ?", context: ctx })).data as { draft: BlockDraft }).draft;
    };
    expect((await ask("adam", momentum)).title).toBe(demo.relation.title);
    expect((await ask(momentum, "adam")).title).toBe(demo.relation.title);
    expect((await ask("adam", adaptive)).body).toContain(PLACEHOLDER_NOTE);
  });

  it("refuses to save an inconsistent document, like the server", async () => {
    const { b, doc } = await newDoc();
    const child = doc.blocks[doc.rootId].childIds[0];
    const { draft } = await explore(b, doc, child, doc.blocks[child].suggestions[0]);
    const withChild = addChild(doc, child, draft, { id: "kid" });
    const bad = structuredClone(withChild);
    bad.blocks.kid.lifecycle = "inked"; // inked under a draft parent
    expect((await b.handle("PUT", `/api/docs/${doc.id}`, bad)).status).toBe(422);
    const good = ink(withChild, inkChain(withChild, "kid"));
    expect((await b.handle("PUT", `/api/docs/${doc.id}`, good)).status).toBe(200);
  });
});
