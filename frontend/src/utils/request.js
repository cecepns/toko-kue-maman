import { api } from './api';

export function getErrorMessage(error, fallback = 'Terjadi kesalahan pada server') {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

export async function requestGet(url, params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get(url, { params: cleanParams });
  return res.data;
}

export async function requestPost(url, data = {}, config = {}) {
  const res = await api.post(url, data, config);
  return res.data;
}

export async function requestPut(url, data = {}, config = {}) {
  const res = await api.put(url, data, config);
  return res.data;
}

export async function requestDelete(url) {
  const res = await api.delete(url);
  return res.data;
}
