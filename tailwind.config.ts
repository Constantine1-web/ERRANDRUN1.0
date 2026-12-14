import type { Config } from 'tailwindcss';
import defaultTheme from 'tailwindcss/defaultTheme';

const config = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-dm-sans)', ...defaultTheme.fontFamily.sans],
        mono: ['var(--font-dm-mono)', ...defaultTheme.fontFamily.mono],
      },
      borderRadius: {
        'er-card': 'var(--er-radius-card)',
        'er-control': 'var(--er-radius-control)',
        'er-badge': 'var(--er-radius-badge)',
      },
      colors: {
        er: {
          navy: 'var(--er-navy)',
          'navy-elevated': 'var(--er-navy-elevated)',
          'navy-card': 'var(--er-navy-card)',
          'navy-muted': 'var(--er-navy-muted)',
          'navy-subtle': 'var(--er-navy-subtle)',
          green: 'var(--er-green)',
          'green-hover': 'var(--er-green-hover)',
          'green-text': 'var(--er-green-text)',
          'green-soft': 'var(--er-green-soft)',
          'green-banner': 'var(--er-green-banner-text)',
          bg: 'var(--er-bg)',
          surface: 'var(--er-surface)',
          'surface-secondary': 'var(--er-surface-secondary)',
          'surface-hover': 'var(--er-surface-hover)',
          'surface-raised': 'var(--er-surface-raised)',
          border: 'var(--er-border)',
          'border-strong': 'var(--er-border-strong)',
          'border-input': 'var(--er-border-input)',
          divider: 'var(--er-divider)',
          map: 'var(--er-map-bg)',
          text: 'var(--er-text)',
          muted: 'var(--er-text-muted)',
          subtle: 'var(--er-text-subtle)',
          inverse: 'var(--er-text-inverse)',
          'done-bg': 'var(--er-done-bg)',
          'done-text': 'var(--er-done-text)',
          danger: 'var(--er-danger)',
          'danger-hover': 'var(--er-danger-hover)',
          'danger-soft': 'var(--er-danger-soft)',
          'danger-text': 'var(--er-danger-text)',
          'warn-border': 'var(--er-warn-border)',
          'warn-text': 'var(--er-warn-text)',
          'gold-soft': 'var(--er-gold-soft)',
          'gold-text': 'var(--er-gold-text)',
        },
        primary: {
          DEFAULT: '#2563EB',
          50:  '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
        student: {
          icy: '#AED5F5',
          charcoal: '#353A4C',
        },
        runner: {
          celadon: '#AFE1AF',
          dark: '#023020',
        },
        brand: {
          green:  '#16A34A',
          yellow: '#D97706',
          red:    '#DC2626',
        },
      },
      animation: {
        'fade-in':       'fadeIn 0.3s ease-in-out',
        'slide-up':      'slideUp 0.3s ease-out',
        'slide-in-left': 'slideInLeft 0.25s ease-out',
        'shimmer':       'shimmer 2s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%':   { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)',    opacity: '1' },
        },
        slideInLeft: {
          '0%':   { transform: 'translateX(-100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)',      opacity: '1' },
        },
        shimmer: {
          '0%':   { opacity: '0.6' },
          '50%':  { opacity: '1' },
          '100%': { opacity: '0.6' },
        },
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;

export default config;

