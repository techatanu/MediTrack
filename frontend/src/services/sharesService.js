import axios from 'axios';
import api, { API_BASE_URL } from '../utils/api';

export const listShares = async () => (await api.get('/shares')).data.data;
/** @returns {Promise<{ token: string }>} the token is only available this once */
export const createShare = async (fields) => (await api.post('/shares', fields)).data.data;
export const revokeShare = async (id) => {
  await api.delete(`/shares/${id}`);
};

// For the visitor, who has no account. Plain axios, so nothing of a signed-in user is sent.
export const openShared = async (token, pin) =>
  (await axios.post(`${API_BASE_URL}/shared`, { token, pin })).data.data;
export const openSharedFile = async (token, pin, record, file) =>
  (await axios.post(`${API_BASE_URL}/shared/file`, { token, pin, record, file }, { responseType: 'blob' })).data;
