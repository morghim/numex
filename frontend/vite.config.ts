import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // Remove proxy since we're serving from the same server
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Ensure proper base path for production
    base: '/',
  },
});
