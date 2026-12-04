/**
 * The demo's welcome modal and guided tour. It sits on top of the real app and
 * only reads the DOM: it highlights elements, explains them, and moves on when
 * the visitor has done the step. It never changes app state itself, apart from
 * pre-filling the topic box and closing a dialog between steps.
 *
 * The selectors below follow the real UI (src/), so a change to a class name,
 * dialog label or button text there may need a matching change here.
 */

const q = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const qa = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

const dialog = (label: string) => q(`[role="dialog"][aria-label="${label}"]`);
const blockByTitle = (title: string) =>
  qa("section.block[data-block-id]").find((s) => s.getAttribute("aria-label")?.replace(/ \(draft\)$/, "") === title) ?? null;
const selfOf = (s: Element | null) => (s ? q(":scope > .self", s) : null);
const onDocPage = () => window.location.hash.startsWith("#/doc/") && !!q("section.block.root");
const buttonWithText = (root: ParentNode, text: string) => qa("button", root).find((b) => b.textContent?.trim() === text) ?? null;

/** The block the visitor explored during the tour (the first new one after the Explore step began). */
let known = new Set<string>();
let targetId: string | null = null;
const target = () => (targetId ? q(`section[data-block-id="${targetId}"]`) : null);
function findTarget() {
  if (targetId) return target();
  const fresh = qa("section.block[data-block-id]").find((s) => !known.has(s.dataset.blockId!));
  if (fresh) targetId = fresh.dataset.blockId!;
  return fresh ?? null;
}

interface Step {
  modal?: "welcome" | "end";
  el?: () => Element | null;
  /** Keep this block's hover controls visible while the step is shown. */
  force?: () => Element | null;
  title?: string;
  html?: string | (() => string);
  place?: "below" | "left";
  /** The visitor has to do something; the tour advances once `done()` is true. */
  wait?: boolean;
  done?: () => boolean;
  before?: () => void;
}

function setTopic(value: string) {
  const input = q<HTMLInputElement>("main.start #topic");
  if (!input || input.value) return;
  // The start page's input is a controlled React field: set it the way typing would.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const closeOpenDialog = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

const steps: Step[] = [
  { modal: "welcome" },
  {
    el: () => q("main.start form"),
    before: () => {
      if (!window.location.hash.startsWith("#/doc/")) window.location.hash = "#/";
      setTimeout(() => setTopic("ML Optimizer"), 50);
    },
    title: "Start with a topic",
    html: "Type anything you want to understand. This demo has <b>ML Optimizer</b> filled in. Click <b>Build outline</b>.",
    wait: true,
    done: onDocPage,
  },
  {
    el: () => selfOf(q("section.block.root")),
    title: "A short outline, not a wall of text",
    html: "Instead of one huge AI answer, you get a structured, Wikipedia-like outline. The root topic at the top is <b>Inked</b> from the start: black text on a plain page, which means it's part of your notes.",
  },
  {
    el: () => selfOf(q("section.block.root > .children > section.block")),
    place: "below",
    title: "Blue tint = Draft",
    html: 'Every block you can see is at least a <b>Draft</b>: a temporary state. Read it, no pressure to keep it. The <span class="tk">✓</span> on the right <b>inks</b> it.<br><span class="tm">There\'s one more state, Generated: content prepared in the background that you haven\'t seen yet. It never appears on the page: no placeholders, no counts.</span>',
  },
  {
    before: () => {
      known = new Set(qa("section.block[data-block-id]").map((s) => s.dataset.blockId!));
      targetId = null;
    },
    el: () => q(":scope > .subrow", selfOf(blockByTitle("Adaptive Learning Rate Methods")) ?? document.createElement("div")),
    force: () => selfOf(blockByTitle("Adaptive Learning Rate Methods")),
    title: "Explore: grow one block at a time",
    html: 'Hover any block and an <b>Explore</b> row of suggested subtopics floats up underneath (they\'re just buttons, not content). Try clicking <b>Adam</b>.<br><span class="tm">The + at the end lets you name your own subtopic or ask a question.</span>',
    wait: true,
    done: () => !!findTarget(),
  },
  {
    el: () => selfOf(target()),
    place: "below",
    title: "A new block appeared",
    html: 'Each Explore adds exactly <b>one</b> block, marked <span class="pill new">New</span>, and it shows up in the outline on the left right away. Block by block, the page grows into your own reference page.',
  },
  {
    el: () => dialog("Ink the chain?") ?? q(":scope > .self .ck", target() ?? document.createElement("div")),
    force: () => selfOf(target()),
    title: "Ink: make it part of your notes",
    html: () =>
      dialog("Ink the chain?")
        ? 'Inking has an order: <b>a parent before its child</b>, so your notes are always a complete outline. Confirm <b>Ink 2 blocks</b>.<br><span class="tm">Tick “Always” and it won\'t ask again.</span>'
        : 'Click <span class="tk">✓</span>. Its parent is still a Draft, so the app will ask whether to ink the level above too.',
    wait: true,
    done: () => !!target()?.classList.contains("inked"),
  },
  {
    el: () => selfOf(target()),
    place: "below",
    title: "Inked is just the normal page",
    html: "The blue tint is gone and it sits on the plain page. Inked is the norm, <b>not a favorite</b>. You can still edit it (click the title or text), move it or delete it (with 10 seconds to undo), but there's no un-ink.",
  },
  {
    el: () => {
      const d = dialog("Relate");
      if (d) return d;
      const self = selfOf(target());
      const menu = self && q(":scope > .menu", self);
      return (menu && buttonWithText(menu, "Relate…")) ?? (self && q(".dots", self));
    },
    force: () => selfOf(target()),
    title: "Relate: connect two ideas",
    html: () => {
      const d = dialog("Relate");
      if (d) return q(".prop .ment", d) ? "Ask a question, e.g. <b>How do they differ?</b>, then click <b>Ask</b>. Or write your own notes." : "Pick the other end, e.g. <b>Momentum Methods</b>.";
      return q(":scope > .menu", selfOf(target()) ?? document.createElement("div"))
        ? "Click <b>Relate…</b>."
        : "Some relationships don't fit in a tree (like Adam and Momentum). Click <b>⋯</b> at the top right and choose <b>Relate…</b>.";
    },
    wait: true,
    done: () => !!q("aside.peek") && !dialog("Relate"),
  },
  {
    el: () => q("aside.peek"),
    place: "left",
    title: "A side link is a note of its own",
    html: 'A relationship isn\'t just a line: it has its own text, can be explored further, and has its own Draft / Inked state. Both blocks get an orange mention, and it\'s listed under Relations on the right.<br><span class="tm">Inking a side link requires both ends to be inked; the app will prompt you.</span>',
  },
  {
    before: () => q<HTMLButtonElement>('aside.peek button[aria-label="Close relation"]')?.click(),
    el: () => dialog("Export") ?? buttonWithText(q("header.topbar") ?? document, "Export"),
    title: "Export anytime",
    html: () =>
      dialog("Export")
        ? "<b>Inked only</b> gives you clean notes; <b>Whole topic</b> includes drafts. Markdown or JSON, fully offline. Change the options to see the preview update."
        : "Click <b>Export</b>. In the app, everything is stored on your own computer: no accounts, no cloud sync.",
  },
  { modal: "end", before: () => dialog("Export") && closeOpenDialog() },
];

const WELCOME = `
  <div class="wl-badge">Interactive demo</div>
  <h2>Knowledge Explorer</h2>
  <p class="wl-lede">An AI-native, document-first learning and notes app. Enter a topic and get a short outline. Then explore it <b>one block at a time</b>, <b>ink</b> what you accept into your own notes, and end up with a structured reference page that's yours.</p>
  <div class="wl-states">
    <div class="wl-s"><div class="sw gen">invisible</div><b>Generated</b><span>Prepared in the background, not shown to you yet. Never displayed.</span></div>
    <div class="wl-arrow">→</div>
    <div class="wl-s"><div class="sw draft">blue tint <i>✓</i></div><b>Draft</b><span>Every block you can see. Temporary, no pressure.</span></div>
    <div class="wl-arrow">→</div>
    <div class="wl-s"><div class="sw ink">plain page</div><b>Inked</b><span>Click ✓ to keep it as a lasting note.</span></div>
  </div>
  <p class="wl-note">This is the real app's interface. Its content was generated earlier by the real app and is preloaded, so it appears instantly; in the app, Claude writes it live. Nothing you do here leaves this page.</p>
  <div class="wl-actions"><button class="b" data-tour="skip">Skip, just explore</button><button class="b primary" data-tour="next">Take the tour · about 2 min</button></div>`;

const END = `
  <h2>That's it 🎉</h2>
  <p class="wl-lede">Now play around freely:</p>
  <ul class="wl-list">
    <li>Hover any block and use <b>Explore</b> to go deeper (Newton's Method → Ill-Conditioning → … several levels are preloaded)</li>
    <li>Click <b>+</b> to name your own subtopic</li>
    <li>Click a title or text to <b>edit</b> it; it gets an <span class="pill edited">Edited</span> tag</li>
    <li><b>Hide drafts</b> on the left shows only your inked notes</li>
    <li>Try <b>Delete</b> in the ⋯ menu: with children or a side link it previews the impact first, and you can Undo for 10 seconds</li>
  </ul>
  <div class="wl-actions"><button class="b primary" data-tour="skip">Start exploring</button></div>`;

let i = -1;
let active = false;
let forced: Element | null = null;
let raf = 0;
let advancing = false;
let ring: HTMLDivElement;
let card: HTMLDivElement;
let fab: HTMLButtonElement;
let shownHtml = "";

const htmlOf = (s: Step) => (typeof s.html === "function" ? s.html() : (s.html ?? ""));

function unforce() {
  forced?.classList.remove("tour-show");
  forced = null;
}

function stop() {
  active = false;
  cancelAnimationFrame(raf);
  ring.style.display = "none";
  card.style.display = "none";
  document.body.classList.remove("tour-modal");
  unforce();
  fab.style.display = "";
}

function go(n: number) {
  i = n;
  advancing = false;
  const s = steps[i];
  if (!s) return stop();
  s.before?.();
  if (s.wait && s.done?.()) return go(i + 1);
  fab.style.display = "none";
  renderCard();
  setTimeout(() => {
    const el = s.el?.();
    if (!el || s.modal) return;
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 40) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 60);
}

function renderCard() {
  const s = steps[i];
  if (s.modal) {
    document.body.classList.add("tour-modal");
    card.className = "tour-card modal";
    card.innerHTML = s.modal === "welcome" ? WELCOME : END;
    return;
  }
  document.body.classList.remove("tour-modal");
  card.className = "tour-card";
  const total = steps.length - 2;
  shownHtml = htmlOf(s);
  card.innerHTML =
    `<div class="tc-top"><span class="tc-step">${i} / ${total}</span><button class="tc-skip" data-tour="skip">Skip tour</button></div>` +
    `<h3>${s.title}</h3><p>${shownHtml}</p>` +
    `<div class="tc-foot">${s.wait ? '<span class="tc-wait"><span class="dot"></span>Your turn: try it</span>' : "<span></span>"}` +
    (s.wait ? "" : `<button class="b primary sm" data-tour="next">${i === total ? "Done" : "Next"}</button>`) +
    "</div>";
}

function place() {
  const s = steps[i];
  if (!s) return;
  if (s.wait && !advancing && s.done?.()) {
    advancing = true;
    setTimeout(() => go(i + 1), 500);
  }
  if (s.modal) {
    ring.style.display = "none";
    card.style.display = "block";
    card.style.left = card.style.top = "";
    return;
  }
  const f = s.force?.() ?? null;
  if (f !== forced) {
    unforce();
    if (f) {
      f.classList.add("tour-show");
      forced = f;
    }
  }
  if (htmlOf(s) !== shownHtml) renderCard();
  card.style.display = "block";
  const el = s.el?.();
  const narrow = innerWidth < 720;
  if (!el || !el.getClientRects().length) {
    ring.style.display = "none";
    if (!narrow) {
      card.style.left = `${(innerWidth - card.offsetWidth) / 2}px`;
      card.style.top = `${innerHeight - card.offsetHeight - 24}px`;
    }
    return;
  }
  const r = el.getBoundingClientRect();
  const pad = 6;
  ring.style.display = "block";
  ring.style.left = `${r.left - pad}px`;
  ring.style.top = `${r.top - pad}px`;
  ring.style.width = `${r.width + pad * 2}px`;
  ring.style.height = `${r.height + pad * 2}px`;
  ring.classList.toggle("over", !!q(".overlay") || !!q("aside.peek"));
  if (narrow) {
    card.style.left = card.style.top = "";
    return;
  }
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const m = 14;
  let x: number;
  let y: number;
  if (s.place === "left" && r.left > cw + 40) {
    x = r.left - cw - m - pad;
    y = Math.min(Math.max(16, r.top + 40), innerHeight - ch - 16);
  } else {
    const below = innerHeight - r.bottom;
    const above = r.top;
    if (r.height > innerHeight * 0.55 || (below < ch + 30 && above < ch + 30)) {
      // A tall target: dock beside it if there's room, else in a corner.
      if (innerWidth - r.right > cw + 30) {
        x = r.right + m;
        y = Math.min(Math.max(70, r.top), innerHeight - ch - 16);
      } else if (innerWidth > 860 && r.left > 300) {
        x = 14;
        y = innerHeight - ch - 14;
      } else {
        x = innerWidth - cw - 20;
        y = innerHeight - ch - 20;
      }
    } else {
      y = below >= ch + 30 || below > above ? r.bottom + m + pad : r.top - ch - m - pad;
      x = Math.min(Math.max(16, r.left), innerWidth - cw - 16);
    }
  }
  card.style.left = `${x}px`;
  card.style.top = `${y}px`;
}

function loop() {
  if (!active) return;
  place();
  raf = requestAnimationFrame(loop);
}

function start() {
  active = true;
  go(0);
  loop();
}

/** A small message of the demo's own (the app's toasts aren't reachable from outside React). */
export function notice(text: string) {
  const el = document.createElement("div");
  el.className = "demo-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 4500);
}

export function initTour() {
  ring = document.createElement("div");
  ring.className = "tour-ring";
  card = document.createElement("div");
  card.className = "tour-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-label", "Guided tour");
  fab = document.createElement("button");
  fab.className = "tour-fab";
  fab.textContent = "↻ Restart tour";
  fab.style.display = "none";
  // Everything lives in memory, so starting over is a reload.
  fab.onclick = () => {
    window.location.hash = "#/";
    window.location.reload();
  };
  const note = document.createElement("div");
  note.className = "demo-note";
  note.innerHTML =
    "<b>Interactive demo.</b> Content was generated by the real app and is preloaded here; in the app, Claude writes it live. Nothing leaves this page.";
  document.body.append(ring, card, fab, note);
  document.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-tour]");
    if (!b || !active) return;
    if (b.dataset.tour === "skip") stop();
    if (b.dataset.tour === "next") go(i + 1);
  });
  // The demo's one prepared topic is filled in from the start, tour or not.
  let tries = 0;
  const prefill = setInterval(() => {
    if (q("main.start #topic") || ++tries > 50) {
      clearInterval(prefill);
      setTopic("ML Optimizer");
    }
  }, 100);
  start();
}
