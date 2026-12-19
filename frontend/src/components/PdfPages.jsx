import { useEffect, useRef, useState } from 'react';

const MAX_PAGES = 40;
const MAX_WIDTH = 1600; // sharp when zoomed in, without running a phone out of memory

/**
 * Draws a PDF as pictures. Phones can't show a PDF inside a page, and this way nothing in
 * the file can run: it is only ever drawn, in a worker.
 */
const PdfPages = ({ blob, name }) => {
  const holder = useRef(null);
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let task;
    const container = holder.current;
    (async () => {
      // Loaded only when a PDF is opened: it is bigger than the rest of the app.
      const [pdfjs, { default: workerUrl }] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const data = new Uint8Array(await blob.arrayBuffer());
      if (cancelled) return;
      task = pdfjs.getDocument({
        data,
        enableXfa: false,
        // Copied there by scripts/copy-pdfjs.js.
        wasmUrl: '/pdfjs/wasm/',
        standardFontDataUrl: '/pdfjs/standard_fonts/',
        cMapUrl: '/pdfjs/cmaps/',
        cMapPacked: true,
        iccUrl: '/pdfjs/iccs/',
      });
      const pdf = await task.promise;
      for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES) && !cancelled; number += 1) {
        const page = await pdf.getPage(number);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(3, MAX_WIDTH / base.width) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${name}, PDF page ${number} of ${pdf.numPages}`);
        await page.render({ canvas, viewport }).promise;
        if (!cancelled) container.append(canvas);
      }
      if (!cancelled) setState({ status: 'done', pages: pdf.numPages });
    })().catch(() => !cancelled && setState({ status: 'failed' }));
    return () => {
      cancelled = true;
      task?.destroy();
      container.replaceChildren();
    };
  }, [blob, name]);

  return (
    <>
      {state.status === 'loading' && <p className="state">Loading…</p>}
      {state.status === 'failed' && (
        <p className="notice-error" role="alert">This PDF can’t be shown here. You can still download it.</p>
      )}
      <div ref={holder} className="pdf-pages" />
      {state.pages > MAX_PAGES && (
        <p className="muted">Showing the first {MAX_PAGES} of {state.pages} pages. Download the file to see them all.</p>
      )}
    </>
  );
};

export default PdfPages;
