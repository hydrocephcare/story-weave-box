import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { pageCode } from "./scripts/vite/pageCode.mjs";
import { scanReader } from "./scripts/vite/scanReader.mjs";

export default defineConfig(({ command }) => ({
  // Vercel, the Lovable preview and the local dev server all serve from the root; only the
  // GitHub Pages pipelines (which run in Actions, outside Vercel) need the /story-weave-box/ subfolder.
  base: command === "serve" || !process.env.GITHUB_ACTIONS || process.env.VERCEL ? "/" : "/story-weave-box/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), pageCode(), scanReader()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Stable vendor chunks: they download in parallel and stay cached across deploys while the app code changes.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return "vendor-react";
          if (id.includes("@supabase")) return "vendor-supabase";
          if (/@neondatabase|better-auth|@better-fetch|nanostores/.test(id)) return "vendor-neon";
          if (id.includes("@radix-ui")) return "vendor-radix";
          if (id.includes("@tanstack")) return "vendor-query";
          return undefined;
        },
      },
    },
  },
}));
