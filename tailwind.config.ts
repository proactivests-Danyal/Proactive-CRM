import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { navy: { 50: "#eef2f9", 100: "#d9e2f1", 600: "#1f3a6e", 700: "#172c55", 800: "#10213f", 900: "#0b1730" } },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
