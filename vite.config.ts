import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api/delta': {
        target: 'https://api.india.delta.exchange',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/delta/, ''),
        secure: true,
        headers: {
          Accept: 'application/json',
        },
      },
    },
  },
  preview: {
    port: 4173,
    host: true,
    proxy: {
      '/api/delta': {
        target: 'https://api.india.delta.exchange',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/delta/, ''),
        secure: true,
      },
    },
  },
});
