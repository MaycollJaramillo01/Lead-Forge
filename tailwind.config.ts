import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        muted: "hsl(var(--muted))",
        "muted-foreground": "hsl(var(--muted-foreground))",
        primary: "hsl(var(--primary))",
        "primary-foreground": "hsl(var(--primary-foreground))",
        destructive: "hsl(var(--destructive))",
        accent: "hsl(var(--accent))",
        "accent-foreground": "hsl(var(--accent-foreground))",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Aptos", '"Segoe UI Variable"', '"Segoe UI"', "sans-serif"],
        display: ['"Plus Jakarta Sans"', "Bahnschrift", "sans-serif"],
        mono: ['"JetBrains Mono"', "Consolas", "monospace"],
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.32, 0.72, 0, 1)",
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "in-out-circ": "cubic-bezier(0.85, 0, 0.15, 1)",
      },
      transitionDuration: {
        "slow": "700ms",
        "medium": "450ms",
        "fast": "240ms",
      },
      animation: {
        "reveal-up": "reveal-up 700ms cubic-bezier(0.32, 0.72, 0, 1) both",
        "reveal-scale": "reveal-scale 700ms cubic-bezier(0.32, 0.72, 0, 1) both",
      },
    },
  },
  plugins: [],
} satisfies Config;