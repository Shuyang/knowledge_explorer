import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createApp } from "./app.ts";
import { createProvider } from "./ai/index.ts";
import { learnerProfile } from "./profile.ts";
import { env } from "./env.ts";

const expandHome = (p: string) => (p === "~" || p.startsWith("~/") ? join(homedir(), p.slice(1)) : p);

const port = Number(env("PORT") ?? 5175);
const dataDir = resolve(env("DATA_DIR") ?? "data");
const mirrorEnv = env("MARKDOWN_DIR");
const markdownDir = mirrorEnv ? resolve(expandHome(mirrorEnv)) : undefined;
const profile = await learnerProfile(dataDir);
const provider = createProvider(profile.read);
const prod = process.env.NODE_ENV === "production";

const { app } = await createApp({
  dataDir,
  provider,
  markdownDir,
  staticDir: prod ? resolve("dist") : undefined,
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Unfold Notes server on http://localhost:${port}${prod ? "" : " (API; open the Vite URL in dev)"}`);
  console.log(`Data folder: ${dataDir}`);
  console.log(`Learner profile: ${profile.path}`);
  if (markdownDir) console.log(`Markdown mirror: ${markdownDir}`);
  console.log(
    provider.name === "demo"
      ? "AI: offline demo content (set ANTHROPIC_API_KEY to use Claude)"
      : `AI: ${provider.name} · ${provider.model}`,
  );
});
