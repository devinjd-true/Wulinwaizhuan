/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17110c',
        gold: '#e8c25a',
        cinnabar: '#b3261e',
        paper: '#f3e7cf',
        wood: '#4a3a2c',
      },
      fontFamily: {
        kai: ['"Kaiti SC"', 'STKaiti', 'KaiTi', '"楷体"', '"Noto Serif CJK SC"', '"Songti SC"', 'serif'],
      },
    },
  },
  plugins: [],
};
