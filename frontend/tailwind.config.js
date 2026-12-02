/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#0b0f14',
          900: '#111821',
          850: '#16202b',
          800: '#1c2733',
          700: '#273544',
        },
        line: '#2c3a4a',
        text: '#e8eef5',
        muted: '#93a4b8',
        accent: '#3d9c78',
        'accent-2': '#c9a227',
        danger: '#d65a5a',
        ok: '#3d9c78',
      },
      fontFamily: {
        sans: ['Vazirmatn', 'IBM Plex Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
