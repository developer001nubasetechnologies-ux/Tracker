import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the SPA and the API share one origin through this proxy, so the
// session cookie is first-party (SameSite=Lax) and no CORS setup is needed.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://localhost:4000' },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://localhost:4000' },
    },
  },
});
