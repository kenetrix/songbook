// Turns photos and PDFs into images of pages. This happens in the browser, so
// that every device can show them quickly later, without a PDF reader.
import { ApiError } from './api/client';

/** Counterpart of maxPages in internal/song/validate.go. */
export const MAX_PAGES = 50;
/** Longest side in pixels, enough for a sheet on a large tablet. */
const LONGEST_SIDE = 2400;

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
export const isPageFile = (file: File) => file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name) || isPdf(file);

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('page could not be encoded'))), type, 0.85),
  );
}

/** Draws a page on white paper and returns it as a compressed image. Photos have no more detail than scale 1. */
async function drawPage(
  width: number, height: number, largestScale: number, draw: (canvas: HTMLCanvasElement, scale: number) => unknown,
): Promise<Blob> {
  const scale = Math.min(largestScale, LONGEST_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await draw(canvas, scale);
  const webp = await encode(canvas, 'image/webp');
  // Safari cannot write WebP and silently returns a large PNG.
  const image = webp.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg');
  canvas.width = 0; // Frees the memory at once, which phones have little of.
  return image;
}

/** Drawing a photo anew also removes where and when it was taken. */
async function photoPage(file: File): Promise<Blob> {
  const photo = await createImageBitmap(file);
  try {
    return await drawPage(photo.width, photo.height, 1, (canvas) =>
      canvas.getContext('2d')!.drawImage(photo, 0, 0, canvas.width, canvas.height),
    );
  } finally {
    photo.close();
  }
}

/** Returns the pages of all files in their order. */
export async function readPages(files: File[], onpage: (page: number) => void): Promise<Blob[]> {
  const pages: Blob[] = [];
  const add = async (page: Promise<Blob>) => {
    if (pages.length >= MAX_PAGES) throw new ApiError({ code: 'too_many_pages', limit: MAX_PAGES });
    onpage(pages.length + 1);
    pages.push(await page);
  };
  for (const file of files) {
    try {
      if (isPdf(file)) {
        const { openPdf } = await import('./pdf');
        const pdf = await openPdf(await file.arrayBuffer());
        try {
          if (pages.length + pdf.pageCount > MAX_PAGES) throw new ApiError({ code: 'too_many_pages', limit: MAX_PAGES });
          for (let i = 1; i <= pdf.pageCount; i++) {
            const page = await pdf.page(i);
            await add(drawPage(page.width, page.height, Infinity, page.draw));
          }
        } finally {
          await pdf.close();
        }
      } else {
        await add(photoPage(file));
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      console.error(e);
      throw new ApiError({ code: 'unreadable_page' });
    }
  }
  return pages;
}
