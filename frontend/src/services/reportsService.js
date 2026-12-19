import api from "../utils/api";

/**
 * @param {object} params search, category, doctor, profile, tag, from, to, sort, page, limit
 * @returns {Promise<{ reports: object[], pagination: { total: number, page: number, pages: number, limit: number } }>}
 */
export const listReports = async (params = {}) => {
  const res = await api.get("/reports", { params });
  return { reports: res.data.data, pagination: res.data.pagination };
};

export const getReport = async (id) => (await api.get(`/reports/${id}`)).data.data;

/**
 * A file's contents. Files are private: the API checks who is asking and gives a link that
 * expires in minutes, so it is fetched straight away rather than kept.
 * @param {string} [fileId] one page of a record that has several
 */
export const downloadReportFile = async (id, fileId) => {
  const path = fileId ? `/reports/${id}/files/${fileId}` : `/reports/${id}/file`;
  const { url, mimeType } = (await api.get(path)).data.data;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Storage answered ${response.status}`);
  return new Blob([await response.blob()], { type: mimeType });
};

/** `uploads`: ids from uploadsService, in page order. */
export const createReport = async (fields) => (await api.post("/reports", fields)).data.data;

/** For older servers: sends one file through the API together with the details. */
export const createReportWithFile = async ({ file, ...fields }) => {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => value && formData.append(key, value));
  formData.append("image", file);
  return (await api.post("/reports", formData)).data.data;
};

export const updateReport = async (id, fields) => (await api.put(`/reports/${id}`, fields)).data.data;

/** Tries again to read the text of a file that failed. */
export const retryReportFile = async (id, fileId) => {
  await api.post(`/reports/${id}/files/${fileId}/retry`);
};

export const deleteReport = async (id) => {
  await api.delete(`/reports/${id}`);
};
