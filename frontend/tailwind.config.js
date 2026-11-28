/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        hud: ['Orbitron', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        jarvis: {
          bg: '#030712',
          panel: 'rgba(6, 15, 34, 0.72)',
          cyan: '#00f0ff',
          blue: '#2563eb',
          orange: '#f97316',
        },
      },
      boxShadow: {
        'hud-cyan': '0 0 22px rgba(0, 240, 255, 0.22)',
        'hud-orange': '0 0 22px rgba(249, 115, 22, 0.25)',
      },
    },
  },
  plugins: [],
}

