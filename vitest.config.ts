import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // This legacy OmpathStudy crawler suite asserts routes that are not part of the directory site.
    exclude: [...configDefaults.exclude, "src/test/anki-crawler-pages.test.ts"],
    // Cloudflare production builds run the full suite on shared runners; allow
    // slower integration-style unit tests to finish under CI load.
    testTimeout: 15000,
    hookTimeout: 15000,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});