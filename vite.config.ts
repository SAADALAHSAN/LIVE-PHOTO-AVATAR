import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nanoBananaProxyPlugin } from './server/nanoBananaPlugin';

export default defineConfig({
  plugins: [react(), tailwindcss(), nanoBananaProxyPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  optimizeDeps: {
    exclude: ['@mediapipe/tasks-vision'],
  },
});
