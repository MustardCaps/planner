import axios, { AxiosError } from 'axios';
import { clearToken, getToken } from './token';

export class ConflictError extends Error {
  constructor() {
    super('Someone else changed this');
    this.name = 'ConflictError';
  }
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The one shared Axios instance. Components never import Axios; they use the typed functions in api/. */
export const http = axios.create({ baseURL: '/api' });

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (error instanceof AxiosError && error.response) {
      const { status, data } = error.response as { status: number; data?: { error?: string } };
      if (status === 401) {
        clearToken();
        window.dispatchEvent(new Event('planner:signed-out'));
      }
      if (status === 409) return Promise.reject(new ConflictError());
      return Promise.reject(new ApiError(status, data?.error ?? error.message));
    }
    return Promise.reject(error);
  },
);
