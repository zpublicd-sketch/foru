/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: '#090B10',
          elevated: '#11141D',
          glass: '#171A23',
        },
        alabaster: '#FAFAFA',
        ivory: '#F6F4EE',
        loop: {
          rose: '#E84393',
          amber: '#F97316',
        },
        eco: {
          DEFAULT: '#10B981',
          light: '#34D399',
        },
        gold: {
          DEFAULT: '#D97706',
          light: '#F59E0B',
        },
      },
      fontFamily: {
        display: ['Syne', 'Plus Jakarta Sans', 'sans-serif'],
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        'glass-light': '0 10px 30px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
        glow: '0 0 40px -10px rgba(232, 67, 147, 0.35)',
        'eco-glow': '0 0 40px -10px rgba(16, 185, 129, 0.25)',
      },
      backgroundImage: {
        'loop-gradient': 'linear-gradient(135deg, #E84393 0%, #F97316 100%)',
        'loop-radial': 'radial-gradient(circle at top right, rgba(232,67,147,0.16), rgba(249,115,22,0.08), transparent 65%)',
      },
    },
  },
  plugins: [],
};
