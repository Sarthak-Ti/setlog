import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { version } from './package.json';
export default defineConfig({
  base: '/setlog/',
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
});
