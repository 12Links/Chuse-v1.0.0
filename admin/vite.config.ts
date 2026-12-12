import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localEnvExists = fs.existsSync(path.join(__dirname, '.env'));
const resolvedEnvDir = localEnvExists ? '.' : '..';

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, path.resolve(__dirname, resolvedEnvDir), '');
  const publicUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    fileEnv.VITE_SUPABASE_URL ||
    fileEnv.SUPABASE_URL ||
    ''
  ).trim();
  const publicAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    fileEnv.VITE_SUPABASE_ANON_KEY ||
    fileEnv.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  return {
    plugins: [react(), tailwindcss()],
    envDir: resolvedEnvDir,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publicUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(publicAnonKey),
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
  };
});
