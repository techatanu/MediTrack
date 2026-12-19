// Puts the PDF viewer's decoders and fonts where the app can load them. Scanned PDFs often
// use image formats that need these. Runs before `npm run dev` and `npm run build`.
import { cpSync, rmSync } from 'node:fs';

const from = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const to = new URL('../public/pdfjs/', import.meta.url);

rmSync(to, { recursive: true, force: true });
for (const folder of ['wasm', 'standard_fonts', 'cmaps', 'iccs']) {
  cpSync(new URL(folder, from), new URL(folder, to), { recursive: true });
}
