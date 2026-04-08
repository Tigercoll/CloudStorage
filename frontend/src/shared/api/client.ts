import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
});

apiClient.interceptors.request.use((config) => {
  const raw = window.localStorage.getItem('cloudstorage.auth');
  if (raw) {
    try {
      const auth = JSON.parse(raw) as { token?: string };
      if (auth.token) {
        config.headers = config.headers ?? {};
        config.headers.Authorization = `Bearer ${auth.token}`;
      }
    } catch {
      // ignore invalid local cache
    }
  }
  return config;
});

function getApiErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }

  return (error as { response?: { data?: { error?: { code?: string } } } }).response?.data?.error?.code;
}

function getApiErrorMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }

  return (error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message;
}

export { apiClient, getApiErrorCode, getApiErrorMessage };
