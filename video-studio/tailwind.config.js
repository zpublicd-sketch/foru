/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx,js,jsx}'],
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
    },
  },
  plugins: [],
};
