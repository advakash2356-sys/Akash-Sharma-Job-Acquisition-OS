/** Reads an offer letter in the browser: PDF and DOCX text (pdf.js, mammoth), scans and photos by OCR (tesseract.js, Apache-2.0).
 *  The OCR engine and English language data are served from this site (/ocr/). Nothing is fetched from third parties; your document never leaves the device. */
import { ParseError, parseResumeFile } from './resumeParser';

export const LOCKED_PDF_RECOVERY = "Can't read a locked or blurry PDF? Paste the salary table or clause text directly below.";

async function ocr(images: (HTMLCanvasElement | File)[], onProgress?: (p: string) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  onProgress?.('Loading the text reader (first time about 7 MB)…');
  const worker = await createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/', langPath: '/ocr/lang', gzip: true, workerBlobURL: false, logger: (m: any) => m?.status === 'recognizing text' && onProgress?.(`Reading the scan… ${Math.round((m.progress || 0) * 100)}%`) });
  try { const out: string[] = []; for (const im of images) out.push((await worker.recognize(im as any)).data.text); return out.join('\n\n'); }
  finally { await worker.terminate(); }
}
async function pdfPagesToCanvas(file: File, max = 10): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; const out: HTMLCanvasElement[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) { const page = await doc.getPage(i); const vp = page.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d')!, viewport: vp, canvas: c } as any).promise; out.push(c); }
  return out;
}
export const MAX_OFFER_FILE_BYTES = 10 * 1024 * 1024; // 10 MB strict upload cap
export const ALLOWED_OFFER_EXT = /\.(pdf|docx|txt|png|jpe?g|webp)$/i;
export const ALLOWED_OFFER_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
export function validateOfferFile(file: { name: string; size: number; type?: string }): void {
  if (file.size > MAX_OFFER_FILE_BYTES) {
    throw new Error('File is too large (max 10 MB). Compress or paste the text instead.');
  }
  const extOk = ALLOWED_OFFER_EXT.test(file.name || '');
  const mimeOk = !file.type || ALLOWED_OFFER_MIME.has(file.type.toLowerCase());
  if (!extOk || !mimeOk) {
    throw new Error('Unsupported file type. Upload a PDF, DOCX, TXT, PNG, JPG, or WEBP file.');
  }
}
export const OFFER_ACCEPT = '.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,application/pdf';
export async function readOfferFile(file: File, onProgress?: (p: string) => void): Promise<string> {
  validateOfferFile(file);
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name)) {
    try { return await ocr([file], onProgress); }
    catch { throw new Error('Could not read text from this image. ' + LOCKED_PDF_RECOVERY); }
  }
  onProgress?.('Reading document…');
  try { return await parseResumeFile(file); }
  catch (e: any) {
    const msg = String(e?.message || '');
    if (/password|encrypt|locked/i.test(msg)) {
      throw new Error('This PDF appears to be password-protected. ' + LOCKED_PDF_RECOVERY);
    }
    if (e instanceof ParseError && /scan|image|selectable/i.test(msg) && /\.pdf$/i.test(file.name)) {
      onProgress?.('This PDF is a scan. Reading it with OCR…');
      try { return await ocr(await pdfPagesToCanvas(file), onProgress); }
      catch { throw new Error('Could not OCR this PDF. ' + LOCKED_PDF_RECOVERY); }
    }
    throw new Error(msg ? msg + ' ' + LOCKED_PDF_RECOVERY : LOCKED_PDF_RECOVERY);
  }
}
