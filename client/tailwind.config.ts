import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        slate: {
          850: "#151f32",
          950: "#020617",
        },
        hydro: {
          50: "#eef7ff",
          100: "#d9edff",
          500: "#1982c4",
          600: "#176ca2",
          700: "#16567f",
          900: "#0d2438",
        },
      },
      boxShadow: {
        panel: "0 20px 60px rgba(2, 6, 23, 0.35)",
      },
      fontFamily: {
        sans: ["'IBM Plex Sans'", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
      backgroundImage: {
        grid: "linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
} satisfies Config;
