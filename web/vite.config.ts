import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite config kept intentionally tiny: React plugin + a friendly dev server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true, // auto-open the browser for non-technical users
  },
});
