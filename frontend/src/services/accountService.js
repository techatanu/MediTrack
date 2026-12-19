import { PRIVACY_VERSION } from '../constants/privacy';
import api from '../utils/api';

export const acceptPrivacy = async () => {
  await api.post('/users/consents', { privacyVersion: PRIVACY_VERSION });
};
export const listConsents = async () => (await api.get('/users/consents')).data.data;

export const setReminders = async (enabled) => (await api.put('/users/reminders', { enabled })).data.data;

/** @returns {Promise<{ used: number, limit: number }>} in bytes */
export const getStorageUse = async () => (await api.get('/users/storage')).data.data;

export const getAccessHistory = async (page) => {
  const { data } = await api.get('/users/access-history', { params: { page } });
  return { events: data.data, pagination: data.pagination };
};

/** @returns {Promise<Blob>} a ZIP of everything in the account */
export const exportData = async (currentPassword, code) =>
  (await api.post('/users/export', { currentPassword, code }, { responseType: 'blob' })).data;

export const deleteAccount = async (currentPassword, code) => {
  await api.post('/users/delete-account', { currentPassword, code });
};
