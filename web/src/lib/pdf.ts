// The only module that knows PDF.js. It is large, so load it with
// import('…/pdf') and only when a PDF is actually imported.
// The legacy build also runs on phones that are a few years old.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Fonts and decoders that PDF.js loads by name, see vite.config.ts. */
const resources = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/pdfjs/';

interface PdfPage {
  width: number;
  height: number;
  draw(canvas: HTMLCanvasElement, scale: number): Promise<void>;
}

export interface Pdf {
  pageCount: number;
  /** Counted from 1. */
  page(number: number): Promise<PdfPage>;
  close(): Promise<void>;
}

export async function openPdf(data: ArrayBuffer): Promise<Pdf> {
  const task = getDocument({
    data,
    standardFontDataUrl: `${resources}standard_fonts/`,
    wasmUrl: `${resources}wasm/`,
    // WebAssembly would need a weaker content security policy.
    useWasm: false,
  });
  const pdf = await task.promise;
  return {
    pageCount: pdf.numPages,
    async page(number) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      return {
        width,
        height,
        async draw(canvas, scale) {
          await page.render({ canvas, viewport: page.getViewport({ scale }) }).promise;
          page.cleanup();
        },
      };
    },
    close: () => task.destroy(),
  };
}
