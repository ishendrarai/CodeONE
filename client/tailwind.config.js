/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        app: {
          'bg': 'rgb(var(--bg-app) / <alpha-value>)',
          'card': 'rgb(var(--bg-surface) / <alpha-value>)',
          'sidebar': 'rgb(var(--bg-sidebar) / <alpha-value>)',
          'border': 'rgb(var(--border-subtle) / <alpha-value>)',
          'border-strong': 'rgb(var(--border-strong) / <alpha-value>)',
          'hover': 'rgb(var(--bg-hover) / <alpha-value>)',
        },
        ink: {
          'DEFAULT': 'rgb(var(--text-ink) / <alpha-value>)',
          'secondary': 'rgb(var(--text-secondary) / <alpha-value>)',
          'muted': 'rgb(var(--text-muted) / <alpha-value>)',
          'faint': 'rgb(var(--text-faint) / <alpha-value>)',
        },
        accent: {
          'DEFAULT': 'rgb(var(--accent) / <alpha-value>)',
          'action': 'rgb(var(--accent-action) / <alpha-value>)',
          'hover': 'rgb(var(--accent-hover) / <alpha-value>)',
          'subtle': 'rgb(var(--accent-subtle) / <alpha-value>)',
          'border': 'rgb(var(--accent-border) / <alpha-value>)',
          'dark': 'rgb(var(--accent) / <alpha-value>)',
        },
        // Semantic status (non-neon)
        verdict: {
          ac: '#16A34A',
          'ac-bg': '#F0FDF4',
          'ac-border': '#BBF7D0',
          wa: '#DC2626',
          'wa-bg': '#FEF2F2',
          'wa-border': '#FECACA',
          tle: '#D97706',
          'tle-bg': '#FFFBEB',
          'tle-border': '#FDE68A',
        },
        difficulty: {
          easy: '#16A34A',
          'easy-bg': '#F0FDF4',
          medium: '#D97706',
          'medium-bg': '#FFFBEB',
          hard: '#DC2626',
          'hard-bg': '#FEF2F2',
        },
        // Heatmap single-hue ramp from accent
        heat: {
          0: 'rgb(var(--bg-hover) / <alpha-value>)',
          1: '#D4E2FF',
          2: '#93BAFF',
          3: '#4285FF',
          4: '#0052FF',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Geist Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 4px 12px rgba(0, 0, 0, 0.06)',
        dropdown: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
        modal: '0 20px 40px -10px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.05)',
      },
      borderRadius: {
        card: '14px',
      },
    },
  },
  plugins: [],
}
