/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50:'#eef7ff',100:'#d9ecff',200:'#bcdfff',300:'#8ecaff',400:'#59aaff',500:'#3485ff',600:'#1a63f5',700:'#154fe1',800:'#1841b6',900:'#1a3a8f',950:'#142557' },
        accent: { 500:'#10b981',600:'#059669' }
      },
      boxShadow: {
        soft: '0 2px 10px rgba(15,23,42,0.06)',
        card: '0 4px 24px rgba(15,23,42,0.06)',
      }
    },
  },
  plugins: [],
}
