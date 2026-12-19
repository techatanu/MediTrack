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

/** Short-lived signed link to the report's file. @returns {Promise<{ url: string, expiresAt: string|null, mimeType: string }>} */
export const getReportFileLink = async (id) => (await api.get(`/reports/${id}/file`)).data.data;

/** A link to one page of a record that has several. */
export const getReportPageLink = async (id, fileId) =>
  (await api.get(`/reports/${id}/files/${fileId}`)).data.data;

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

export const deleteReport = async (id) => {
  await api.delete(`/reports/${id}`);
};
