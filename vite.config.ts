import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function legalCleanUrls() {
  const routes = new Set(['/legal', '/terms', '/privacy']);
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url) {
      const [pathname, query] = req.url.split('?');
      const clean = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
      if (routes.has(clean)) {
        req.url = `${clean}.html${query ? `?${query}` : ''}`;
      }
    }
    next();
  };
  return {
    name: 'legal-clean-urls',
    configureServer(server: { middlewares: { use: (fn: typeof rewrite) => void } }) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server: { middlewares: { use: (fn: typeof rewrite) => void } }) {
      server.middlewares.use(rewrite);
    },
  };
}

export default defineConfig(({command}) => {
  // Distribute licensed recordings only inside the compiled game.
  const bank = 'assets/ranch-calls/voices.wav';
  const file = path.resolve('public', bank);
  const embed = command === 'build' && fs.existsSync(file);
  return {
    plugins: [
      {
        name: 'integrated-ranch-audio',
        apply: 'build',
        transform(code,id) {
          if (!embed || !id.endsWith('/game/recordedCalls.ts')) return;
          return 'const __RANCH_AUDIO__=' + JSON.stringify(fs.readFileSync(file).toString('base64')) + ';\n' + code;
        },
        writeBundle(options) {
          if (embed && options.dir && path.resolve(options.dir) === path.resolve('dist')) {
            fs.rmSync(path.join(options.dir, bank), {force:true});
          }
        },
      },
      react(),
      tailwindcss(),
      legalCleanUrls(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          legal: path.resolve(__dirname, 'legal.html'),
          terms: path.resolve(__dirname, 'terms.html'),
          privacy: path.resolve(__dirname, 'privacy.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      proxy: { '/api': 'http://127.0.0.1:3001' },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
