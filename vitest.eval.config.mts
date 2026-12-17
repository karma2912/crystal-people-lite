// Config for `npm run eval:coach`: the manual, real-API evaluation of the AI
// feedback coach. Kept out of `npm test` (which never calls real APIs).
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["scripts/**/*.eval.ts"],
    testTimeout: 10 * 60_000,
    // Print the eval's output as it happens, without Vitest's per-line headers.
    disableConsoleIntercept: true,
  },
});
