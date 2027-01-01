import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Adds the files that PDF.js loads by name to the build, see src/lib/pdf.ts. */
function pdfResources(): Plugin {
  const root = 'node_modules/pdfjs-dist/';
  return {
    name: 'pdf-resources',
    apply: 'build',
    generateBundle() {
      const fonts = readdirSync(`${root}standard_fonts`).map((name) => `standard_fonts/${name}`);
      const decoders = readdirSync(`${root}wasm`)
        .filter((name) => name.endsWith('_nowasm_fallback.js') || name.startsWith('LICENSE'))
        .map((name) => `wasm/${name}`);
      for (const name of [...fonts, ...decoders]) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${name}`, source: readFileSync(root + name) });
      }
    },
  };
}

/**
 * Writes sw.mjs with the list of files the app needs to start without a
 * connection. Importing PDFs needs the server anyway, so PDF.js is left out.
 * The name does not end in .js, because proxies such as Nginx Proxy Manager can
 * cache those files against our will and then keep the old version alive.
 */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const worker = readFileSync('service-worker.js', 'utf8');
      const hash = createHash('sha256').update(worker);
      const files = readdirSync('public').filter((name) => !name.startsWith('.'));
      for (const name of files) hash.update(readFileSync(`public/${name}`));
      const built = Object.keys(bundle).filter((name) => name !== 'index.html' && !/(^|\/)pdf/.test(name));
      hash.update(readFileSync(`${dir}/index.html`));
      hash.update(built.join());
      const shell = ['/', ...[...files, ...built].map((name) => `/${name}`)];
      const constants = `const VERSION = '${hash.digest('hex').slice(0, 12)}';\nconst SHELL = ${JSON.stringify(shell)};\n`;
      writeFileSync(`${dir}/sw.mjs`, constants + worker);
    },
  };
}

export default defineConfig({
  plugins: [svelte(), pdfResources(), serviceWorker()],
  // alphaTab is this large, but only loaded for scores.
  build: { chunkSizeWarningLimit: 1400 },
  // During development the Go server answers the API.
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
});
