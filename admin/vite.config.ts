import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localEnvExists = fs.existsSync(path.join(__dirname, '.env'));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: localEnvExists ? '.' : '..',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
