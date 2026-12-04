import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "../src/styles.css";
import "./demo.css";
import { App } from "../src/App.tsx";
import { createBackend, installFetchShim, type DemoContent } from "./backend.ts";
import { initTour, notice } from "./tour.ts";
import content from "./content.json";

// The real app, with its /api calls answered in the browser instead of by the server.
installFetchShim(createBackend(content as DemoContent, { notice }));
window.location.hash = "#/";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

initTour();
