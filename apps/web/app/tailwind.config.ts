// tailwind.config.ts
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        xs: "360px",
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px",
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        // Strict Core Brand Colors
        brand: {
          blue: {
            DEFAULT: "#000098", // Primary Brand Color (Deep Blue)
            hover: "#00007a",
            light: "#e6e6f7",
            muted: "#1a1ab3",
          },
          gold: {
            DEFAULT: "#FFD700", // Accent Brand Color (Gold)
            hover: "#e6c200",
            light: "#fffbeb",
            foreground: "#111827", // High-contrast dark text on Gold (WCAG AA+)
          },
        },
        // Natural Virtual Garden Palette (Strictly non-blue/gold to keep garden authentic)
        garden: {
          soil: "#78350F",
          soilLight: "#92400E",
          sprout: "#84CC16",
          foliage: "#15803D",
          canopy: "#065F46",
          bloomPink: "#F43F5E",
          bloomOrange: "#FB923C",
          sky: "#E0F2FE",
        },
        // AI Confidence Band Semantic Colors
        ai: {
          high: "#16A34A",
          medium: "#D97706",
          low: "#DC2626",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "#000098",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "#000098",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#FFD700",
          foreground: "#111827",
        },
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.375rem",
      },
      keyframes: {
        "sway-slow": {
          "0%, 100%": { transform: "rotate(-2deg)" },
          "50%": { transform: "rotate(2deg)" },
        },
        "float-up": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-5px)" },
        },
      },
      animation: {
        "sway-slow": "sway-slow 4s ease-in-out infinite",
        "float-up": "float-up 3s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;