import axios from "axios";

export let isAuthenticated: boolean | null = null;
export const authListeners = new Set<() => void>();

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api",
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => {
    if (isAuthenticated !== true) {
      isAuthenticated = true;
      authListeners.forEach((fn) => fn());
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && isAuthenticated !== false) {
      isAuthenticated = false;
      authListeners.forEach((fn) => fn());
    }
    return Promise.reject(error);
  }
);
