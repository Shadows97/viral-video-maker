import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: '#09090f',
          panel: '#12121c',
          card: '#181826',
          border: '#27273a',
        },
      },
    },
  },
  plugins: [],
};

export default config;
