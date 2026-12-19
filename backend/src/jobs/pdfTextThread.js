// Runs in its own thread (see pdfText.js), so a hostile or huge PDF can't freeze the server.
import { parentPort, workerData } from 'node:worker_threads';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const MAX_PAGES = 200;
const MAX_CHARS = 100_000;

try {
  const pdf = await getDocument({
    data: new Uint8Array(workerData),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
    verbosity: 0,
  }).promise;
  const pages = [];
  for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number += 1) {
    const page = await pdf.getPage(number);
    const { items } = await page.getTextContent();
    const text = items.map((item) => item.str + (item.hasEOL ? '\n' : ' ')).join('');
    pages.push(text.replace(/[^\S\n]+/g, ' ').trim().slice(0, MAX_CHARS));
    page.cleanup();
  }
  parentPort.postMessage({ pageCount: pdf.numPages, pages });
} catch (err) {
  parentPort.postMessage({ problem: err?.name === 'PasswordException' ? 'password' : 'damaged' });
}
