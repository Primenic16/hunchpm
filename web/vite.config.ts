import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Mounts the API routes (server/router.cjs) on the dev server. On Vercel the same router runs in api/[...route].js.
function hunchApi(): Plugin {
  return {
    name: "hunch-api",
    configureServer(server) {
      const router = require("./server/router.cjs");
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        if (!(await router.handle(req, res))) next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), hunchApi()],
  define: { "process.env": {} },
  server: { port: 5173, watch: { ignored: ["**/data/**", "**/.keys/**"] } },
});
