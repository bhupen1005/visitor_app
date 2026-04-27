/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: 'var(--brand-primary, #0f172a)',
          fg: 'var(--brand-on-primary, #ffffff)',
        },
      },
    },
  },
  plugins: [],
};
