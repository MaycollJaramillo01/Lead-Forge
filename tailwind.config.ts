import type { Config } from "tailwindcss";

const rgb = (variable: string) => `rgb(var(${variable}) / <alpha-value>)`;

export default {
  content: ["./src/app/**/*.{ts,tsx}", "./src/components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: rgb("--lf-border-subtle-rgb"),
        "border-strong": rgb("--lf-border-strong-rgb"),
        ring: rgb("--lf-trace-blue-rgb"),
        background: rgb("--lf-bg-canvas-rgb"),
        foreground: rgb("--lf-text-primary-rgb"),
        secondary: rgb("--lf-text-secondary-rgb"),
        disabled: rgb("--lf-text-disabled-rgb"),
        surface: rgb("--lf-bg-surface-1-rgb"),
        "surface-sunken": rgb("--lf-bg-surface-2-rgb"),
        "surface-2": rgb("--lf-bg-surface-2-rgb"),
        "surface-3": rgb("--lf-bg-surface-3-rgb"),
        input: rgb("--lf-bg-input-rgb"),
        muted: { DEFAULT: rgb("--lf-bg-surface-2-rgb"), foreground: rgb("--lf-text-muted-rgb") },
        primary: {
          DEFAULT: rgb("--lf-brand-ember-rgb"),
          foreground: rgb("--lf-text-inverse-rgb"),
          soft: "var(--lf-brand-ember-soft)",
          hover: rgb("--lf-brand-ember-hover-rgb"),
          pressed: rgb("--lf-brand-ember-pressed-rgb"),
        },
        accent: {
          DEFAULT: rgb("--lf-signal-mint-rgb"),
          foreground: rgb("--lf-text-inverse-rgb"),
          soft: "var(--lf-signal-mint-soft)",
        },
        trace: { DEFAULT: rgb("--lf-trace-blue-rgb"), soft: "var(--lf-trace-blue-soft)" },
        ink: {
          DEFAULT: rgb("--lf-bg-canvas-rgb"),
          raised: rgb("--lf-bg-surface-1-rgb"),
          border: rgb("--lf-border-subtle-rgb"),
          foreground: rgb("--lf-text-primary-rgb"),
          muted: rgb("--lf-text-secondary-rgb"),
        },
        success: { DEFAULT: rgb("--lf-success-rgb"), soft: "rgb(var(--lf-success-rgb) / 0.11)", foreground: rgb("--lf-success-rgb") },
        warning: { DEFAULT: rgb("--lf-warning-rgb"), soft: "rgb(var(--lf-warning-rgb) / 0.11)", foreground: rgb("--lf-warning-rgb") },
        danger: { DEFAULT: rgb("--lf-danger-rgb"), soft: "rgb(var(--lf-danger-rgb) / 0.11)", foreground: rgb("--lf-danger-rgb") },
        info: rgb("--lf-info-rgb"),
        destructive: rgb("--lf-danger-rgb"),
      },
      borderRadius: {
        xs: "var(--lf-radius-xs)",
        sm: "var(--lf-radius-sm)",
        DEFAULT: "var(--lf-radius-md)",
        md: "var(--lf-radius-md)",
        lg: "var(--lf-radius-lg)",
        xl: "var(--lf-radius-xl)",
        "2xl": "var(--lf-radius-xl)",
        "3xl": "var(--lf-radius-xl)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", '"Segoe UI"', "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        mono: ["var(--font-mono)", "Consolas", "monospace"],
      },
      fontSize: { "2xs": ["0.6875rem", { lineHeight: "0.875rem" }] },
      boxShadow: {
        xs: "var(--lf-shadow-1)",
        sm: "var(--lf-shadow-1)",
        md: "var(--lf-shadow-2)",
        lg: "var(--lf-shadow-2)",
        pop: "var(--lf-shadow-overlay)",
      },
      transitionTimingFunction: { spring: "var(--lf-ease)", "out-expo": "var(--lf-ease)" },
      transitionDuration: { slow: "240ms", medium: "180ms", fast: "120ms" },
      zIndex: { sticky: "10", dropdown: "30", popover: "40", drawer: "50", modal: "60", toast: "70", critical: "80" },
    },
  },
  plugins: [],
} satisfies Config;
