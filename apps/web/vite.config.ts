import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    // Em desenvolvimento o front chama /api no mesmo endereço; o Vite repassa para a API.
    proxy: { '/api': { target: process.env.API_URL ?? 'http://localhost:3333', changeOrigin: false } },
  },
});
