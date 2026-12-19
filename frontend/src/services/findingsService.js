import api from '../utils/api';

export const getFindings = async (id) => (await api.get(`/reports/${id}/findings`)).data.data;
export const saveFindings = async (id, findings) =>
  (await api.put(`/reports/${id}/findings`, findings)).data.data;
/** Everything confirmed for one person. @returns {Promise<{ tests: object[], medicines: object[] }>} */
export const getSummary = async (profile) => (await api.get('/summary', { params: { profile } })).data.data;
