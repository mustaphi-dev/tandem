import { defineConfig } from "vite";
import { getRequestListener } from "@hono/node-server";
import { localRuntime } from "./server/local.ts";
import { api } from "./server/api.ts";
export default defineConfig(({ isSsrBuild }) => ({
  // The server bundle needs no copy of public/.
  publicDir: isSsrBuild ? false : "public",
  esbuild: { jsx: "automatic" },
  build: { outDir: "build/client", emptyOutDir: true },
  plugins: [
    {
      name: "tandem-api",
      configureServer(server) {
        // Connect on first use so the client still loads while the local backend starts.
        let local: ReturnType<typeof localRuntime> | undefined;
        const listener = getRequestListener(
          async (req) => api.fetch(req, await (local ??= localRuntime())),
          {
            overrideGlobalObjects: false,
          },
        );
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith("/api/")) return void listener(req, res);
          next();
        });
      },
    },
  ],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/.git/**",
        "**/.local/**",
        "**/server/**",
        "**/.secrets/**",
      ],
    },
  },
}));
