/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        midnight: {
          bg: 'var(--qf-bg)',
          card: 'var(--qf-card)',
          elevated: 'var(--qf-elevated)',
          border: 'var(--qf-border)',
          text: 'var(--qf-text)',
          muted: 'var(--qf-muted)',
        },
        accent: {
          purple: '#8B5CF6',
          cyan: '#22D3EE',
          success: '#22C55E',
          warning: '#F59E0B',
          error: '#F43F5E',
        },
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(139, 92, 246, 0.45)',
        'glow-cyan': '0 0 24px -6px rgba(34, 211, 238, 0.35)',
      },
    },
  },
  plugins: [],
};
