import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/**
 * The FastAPI backend owns `/api/**`. In development Vite proxies those calls so the
 * browser sees a single origin (cookies, SameSite=Lax, no CORS). In production nginx
 * does the same job, so the source code always uses relative `/api/...` URLs.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_PROXY_TARGET || "http://127.0.0.1:8000";

  const proxy = {
    "/api": {
      target: apiTarget,
      changeOrigin: false,
    },
  };

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      port: 5173,
      strictPort: false,
      proxy,
    },
    preview: {
      port: 4173,
      proxy,
    },
    build: {
      outDir: "dist",
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
    },
  };
});
