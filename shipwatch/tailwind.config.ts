import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#172B3A",
        muted: "#617381",
        brand: "#176B5B",
        "brand-dark": "#105346",
        canvas: "#F5F8F7",
      },
      boxShadow: {
        soft: "0 12px 40px rgba(23, 43, 58, 0.07)",
      },
    },
  },
  plugins: [],
};

export default config;
