import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/features/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#1C1C1C',
        secondary: '#EDE6D8',
        accent: {
          DEFAULT: '#E8B64C',
          hover: '#D9A436',
          active: '#C79328',
        },
        surface: {
          base: '#1C1C1C',
          elevated: '#242424',
          hover: '#2C2C2C',
          recessed: '#161616',
          paper: '#EDE6D8',
          'paper-muted': '#E3DAC8',
        },
        border: {
          dark: '#333333',
          'dark-strong': '#4A4A4A',
          paper: '#CFC5B2',
        },
        ink: {
          'on-dark': '#EDE6D8',
          'on-dark-muted': '#B8B0A0',
          'on-dark-subtle': '#8E877A',
          'on-light': '#1C1C1C',
          'on-light-muted': '#4E4A42',
          'on-accent': '#1C1C1C',
        },
        semantic: {
          success: '#2E8555',
          'success-soft': '#7EE7B8',
          error: '#C93B3B',
          'error-soft': '#F28B82',
          warning: '#C98A1C',
          info: '#3A7CA5',
          'info-soft': '#8EC5E8',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', '"Plus Jakarta Sans"', 'Inter', '"Segoe UI"', 'sans-serif'],
      },
      fontSize: {
        display: ['3rem', { lineHeight: '1.1', letterSpacing: '-0.03em' }],
        h1: ['2.25rem', { lineHeight: '1.15', letterSpacing: '-0.025em' }],
        h2: ['1.75rem', { lineHeight: '1.2', letterSpacing: '-0.02em' }],
        h3: ['1.5rem', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
        h4: ['1.25rem', { lineHeight: '1.3', letterSpacing: '-0.01em' }],
        'body-lg': ['1.125rem', { lineHeight: '1.55' }],
        body: ['1rem', { lineHeight: '1.6' }],
        'body-sm': ['0.875rem', { lineHeight: '1.5' }],
        caption: ['0.75rem', { lineHeight: '1.4' }],
      },
      borderRadius: {
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        full: '9999px',
      },
    },
  },
  plugins: [],
};

export default config;
