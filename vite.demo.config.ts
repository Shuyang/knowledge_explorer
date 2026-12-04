import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * The interactive demo: the real UI (src/) with an in-browser backend (demo/),
 * built into one self-contained file, docs/demo/index.html, that runs with no
 * server. GitHub Pages serves it from docs/ on main, so the built file is committed.
 * `npm run build:demo` builds it; `npm run dev:demo` serves it locally.
 */

/** Browsers that run the demo all load woff2, so drop KaTeX's woff/ttf fallbacks rather than inline them too. */
function woff2Only(): Plugin {
  return {
    name: "ke-demo-woff2-only",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("katex") || !id.endsWith(".css")) return;
      return code.replace(/,\s*url\([^)]+\.woff\) format\("woff"\),\s*url\([^)]+\.ttf\) format\("truetype"\)/g, "");
    },
  };
}

/** Inline the built script and stylesheet into index.html, so the demo is a single file. */
function singleFile(): Plugin {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    name: "ke-demo-single-file",
    enforce: "post",
    apply: "build",
    generateBundle(_opts, bundle) {
      const html = Object.values(bundle).find((f) => f.type === "asset" && f.fileName.endsWith(".html"));
      if (!html || html.type !== "asset") return;
      let src = String(html.source);
      for (const [name, f] of Object.entries(bundle)) {
        if (f.type === "chunk") {
          const tag = new RegExp(`<script[^>]*src="[^"]*${esc(name)}"[^>]*></script>`);
          // A literal U+FFFD (used by a library's entity decoder) is written as its escape, which means the same in JS.
          const code = f.code.replace(/<\/script/gi, "<\\/script").replace(/�/g, "\\uFFFD");
          src = src.replace(tag, () => `<script type="module">${code}</script>`);
          delete bundle[name];
        } else if (name.endsWith(".css")) {
          const tag = new RegExp(`<link[^>]*href="[^"]*${esc(name)}"[^>]*>`);
          src = src.replace(tag, () => `<style>${String(f.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = src;
    },
  };
}

export default defineConfig({
  root: "demo",
  base: "./",
  publicDir: false,
  plugins: [react(), woff2Only(), singleFile()],
  server: { port: 5193 },
  build: {
    outDir: "../docs/demo",
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 3000,
  },
});
