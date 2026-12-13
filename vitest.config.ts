import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "app",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        extends: true,
        test: {
          name: "scanner",
          environment: "node",
          include: ["lib/scanner/**/*.test.ts"],
        },
      },
    ],
    // Cloudflare production builds run the full suite on shared runners; allow
    // slower integration-style unit tests to finish under CI load.
    testTimeout: 15000,
    hookTimeout: 15000,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});