import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#04060f",
          900: "#080d1a",
          800: "#0d1529"
        },
        gold: {
          500: "#e6b422"
        }
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" }
        }
      },
      animation: {
        "fade-in": "fade-in 220ms ease-out"
      }
    }
  },
  plugins: []
};

export default config;