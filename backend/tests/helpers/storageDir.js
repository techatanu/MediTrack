// Import this before anything from src: it switches on the local-disk storage driver.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const storageDir = mkdtempSync(path.join(tmpdir(), 'meditrack-'));
process.env.STORAGE_DIR = storageDir;

export const storedFiles = () => readdirSync(storageDir);
export const clearStorage = () => storedFiles().forEach((name) => rmSync(path.join(storageDir, name)));
export const removeStorage = () => rmSync(storageDir, { recursive: true, force: true });
