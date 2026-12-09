import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// The API's dev server and build, run by `cf dev` and `cf build`/`cf deploy` (D-42). The Worker's
// settings are in cloudflare.config.ts; the tests have their own vitest.config.ts.
export default defineConfig({
  plugins: [
    cloudflare({
      // Local R2 files and conversation rooms, where `wrangler dev` kept them.
      persistState: { path: ".wrangler/state" },
      // The website's Worker takes the next port (apps/web/vite.config.ts).
      inspectorPort: 9229,
    }),
  ],
  server: { port: 8890, strictPort: true },
  build: { minify: true, sourcemap: true },
});
