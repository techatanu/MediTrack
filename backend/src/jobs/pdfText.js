import { Worker } from 'node:worker_threads';

const TIMEOUT_MS = 60 * 1000;
const MEMORY_MB = 192;

/**
 * Reads the text stored in a PDF. Scans have none; that needs OCR.
 * @param {Buffer} buffer
 * @returns {Promise<{ pageCount: number, pages: string[] } | { problem: 'password' | 'damaged' }>}
 */
export const pdfText = (buffer) =>
  new Promise((resolve) => {
    const worker = new Worker(new URL('./pdfTextThread.js', import.meta.url), {
      workerData: buffer,
      resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
      stdout: true, // pdf.js prints warnings about the file
      stderr: true,
    });
    const finish = (result) => {
      clearTimeout(timer);
      resolve(result);
      worker.terminate();
    };
    const timer = setTimeout(() => finish({ problem: 'damaged' }), TIMEOUT_MS);
    worker.once('message', finish);
    worker.once('error', () => finish({ problem: 'damaged' })); // such as running out of memory
    worker.once('exit', () => finish({ problem: 'damaged' }));
  });
