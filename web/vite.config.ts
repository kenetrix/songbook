import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, readFileSync } from 'node:fs';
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

export default defineConfig({
  plugins: [svelte(), pdfResources()],
  // alphaTab is this large, but only loaded for scores.
  build: { chunkSizeWarningLimit: 1400 },
  // During development the Go server answers the API.
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
});
