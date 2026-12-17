import { copyFileSync, readFileSync } from 'fs';
import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { apiDevPlugin } from '@cirrus/server/vite';
import { defineConfig, type Plugin } from 'vite';

type VercelConfig = { headers?: { source: string; headers: { key: string; value: string }[] }[] };

/**
 * Vercel only rewrites the app's known routes to index.html (vercel.json); any other path falls through
 * to 404.html with a real 404 status. That page is the app itself, which then renders its not-found route.
 */
function notFoundPage(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cirrus-404-page',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, '404.html'));
    },
  };
}

/** The site-wide response headers from vercel.json, so `vite preview` serves what production serves (CSP included). */
function productionHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(path.resolve(__dirname, 'vercel.json'), 'utf8')) as VercelConfig;
  const all = config.headers?.find((rule) => rule.source === '/(.*)')?.headers ?? [];
  return Object.fromEntries(all.map(({ key, value }) => [key, value]));
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), apiDevPlugin(), notFoundPage()],
  preview: {
    headers: productionHeaders(),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
