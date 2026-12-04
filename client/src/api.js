import axios from 'axios';
import { useAuthStore } from './store.js';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true, // отправлять refresh-cookie
});

// подставляем access token из памяти в каждый запрос
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// при 401 — один refresh на всех ждущих запросов, затем повтор оригинала
let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthRoute = original?.url?.includes('/auth/');

    if (status !== 401 || original._retry || isAuthRoute) {
      return Promise.reject(error);
    }
    original._retry = true;

    try {
      refreshPromise ??= axios.post('/api/v1/auth/refresh', {}, { withCredentials: true });
      const { data } = await refreshPromise;
      refreshPromise = null;
      useAuthStore.getState().setAuth(data.data);
      original.headers.Authorization = `Bearer ${data.data.accessToken}`;
      return api(original);
    } catch (refreshError) {
      refreshPromise = null;
      useAuthStore.getState().clear();
      return Promise.reject(error);
    }
  },
);

export function getErrorMessage(error) {
  return error?.response?.data?.error?.message || 'Что-то пошло не так, попробуйте позже';
}

export function formatPrice(value) {
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(Number(value));
}

export function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
