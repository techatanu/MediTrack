import api from '../utils/api';

export const listProfiles = async () => (await api.get('/profiles')).data.data;
export const createProfile = async (fields) => (await api.post('/profiles', fields)).data.data;
export const updateProfile = async (id, fields) => (await api.put(`/profiles/${id}`, fields)).data.data;
export const deleteProfile = async (id) => {
  await api.delete(`/profiles/${id}`);
};
