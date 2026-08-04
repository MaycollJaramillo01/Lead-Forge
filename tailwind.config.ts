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
        "border-strong": "hsl(var(--border-strong))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        surface: "hsl(var(--surface))",
        "surface-sunken": "hsl(var(--surface-sunken))",
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          soft: "hsl(var(--primary-soft))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          soft: "hsl(var(--accent-soft))",
        },
        // Superficies oscuras: sidebar y paneles de operación.
        ink: {
          DEFAULT: "hsl(var(--ink))",
          raised: "hsl(var(--ink-raised))",
          border: "hsl(var(--ink-border))",
          foreground: "hsl(var(--ink-foreground))",
          muted: "hsl(var(--ink-muted))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          soft: "hsl(var(--success-soft))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          soft: "hsl(var(--warning-soft))",
          foreground: "hsl(var(--warning-foreground))",
        },
        danger: {
          DEFAULT: "hsl(var(--danger))",
          soft: "hsl(var(--danger-soft))",
          foreground: "hsl(var(--danger-foreground))",
        },
        destructive: "hsl(var(--danger))",
      },
      borderRadius: {
        sm: "0.375rem",
        DEFAULT: "0.5rem",
        md: "0.5rem",
        lg: "0.625rem",
        xl: "0.75rem",
        "2xl": "0.875rem",
        "3xl": "1.125rem",
      },
      fontFamily: {
        sans: ["var(--font-sans)", '"Segoe UI"', "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", '"Segoe UI"', "sans-serif"],
        mono: ["var(--font-mono)", "Consolas", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      boxShadow: {
        xs: "0 1px 2px hsl(var(--shadow-color) / 0.05)",
        sm: "0 1px 2px hsl(var(--shadow-color) / 0.06), 0 1px 3px hsl(var(--shadow-color) / 0.04)",
        md: "0 2px 4px hsl(var(--shadow-color) / 0.04), 0 8px 20px -8px hsl(var(--shadow-color) / 0.10)",
        lg: "0 4px 8px hsl(var(--shadow-color) / 0.04), 0 20px 40px -16px hsl(var(--shadow-color) / 0.14)",
        pop: "0 24px 48px -20px hsl(var(--shadow-color) / 0.30)",
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.32, 0.72, 0, 1)",
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      transitionDuration: {
        slow: "520ms",
        medium: "320ms",
        fast: "160ms",
      },
      animation: {
        "reveal-up": "reveal-up 520ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "reveal-scale": "reveal-scale 420ms cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
} satisfies Config;
