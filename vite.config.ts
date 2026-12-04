import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sqliteApi } from './server/api.ts';

export default defineConfig({
  plugins: [react(), sqliteApi()],
  server: { port: 5180 },
  preview: { port: 5180 },
});
