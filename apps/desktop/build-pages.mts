// Bundles src/pages to out/pages, with Orca's browser in it. electron-vite makes the rest of out, and leaves this alone.
import { join } from "node:path";
import { buildPages } from "@daoris/refs/build";

const from = performance.now(), { files, bytes } = await buildPages({ entry: join(import.meta.dirname, "src/pages/index.ts"), outdir: join(import.meta.dirname, "out/pages") });
console.log(`the pages of the web: ${files} source files, ${(bytes / 1e6).toFixed(1)} MB, ${((performance.now() - from) / 1000).toFixed(1)} s`);
