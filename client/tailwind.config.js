/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f2f9f6',
          100: '#e2f2eb',
          200: '#c5e5d8',
          300: '#97d1bb',
          400: '#64b699',
          500: '#41997d',
          600: '#307b63',
          700: '#286250',
          800: '#224f42',
          900: '#1d4237',
          950: '#102720',
        },
      },
    },
  },
  plugins: [],
}
