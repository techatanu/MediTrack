import { env } from '../config/env.js';
import * as v1 from './reportsV1.js';
import * as v2 from './reportsV2.js';

/**
 * Reports, from whichever data model is switched on. Both return the same JSON.
 *   getStoredFiles(user, action, id): [{ file, fileUrl }] in page order, or null if there is
 *   no such report. `file` is private storage; `fileUrl` is an old public upload.
 */
export const { list, get, getStoredFiles, create, update, remove, unlinkDoctor } =
  env.DATA_MODEL === 'v2' ? v2 : v1;
