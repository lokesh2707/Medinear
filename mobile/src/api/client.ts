import axios, { AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';

export const AUTH_TOKEN_STORAGE_KEY = 'medinear_auth_token';

const FALLBACK_API_URL = 'http://localhost:3000/api';

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured) return FALLBACK_API_URL;
  return configured.replace(/\/+$/, '');
}

let inMemoryToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setOnUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export async function setStoredAuthToken(token: string | null): Promise<void> {
  inMemoryToken = token;
  if (token) {
    await SecureStore.setItemAsync(AUTH_TOKEN_STORAGE_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(AUTH_TOKEN_STORAGE_KEY);
  }
}

export async function getStoredAuthToken(): Promise<string | null> {
  if (inMemoryToken) return inMemoryToken;
  const token = await SecureStore.getItemAsync(AUTH_TOKEN_STORAGE_KEY);
  inMemoryToken = token;
  return token;
}

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  const token = await getStoredAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ error?: string }>) => {
    const status = error.response?.status;
    if (status === 401 && inMemoryToken) {
      await setStoredAuthToken(null);
      onUnauthorizedHandler?.();
    }
    return Promise.reject(error);
  }
);

export function extractApiErrorMessage(err: unknown, fallback = 'Request failed. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const serverMessage = (err.response?.data as { error?: string } | undefined)?.error;
    if (serverMessage) return serverMessage;
    if (err.code === 'ECONNABORTED') {
      return 'Request timed out. Verify your backend server and connection.';
    }
    if (!err.response) {
      return `Cannot reach MediNear backend (${getApiBaseUrl()}). Check USB ADB forwarding or Wi-Fi.`;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
