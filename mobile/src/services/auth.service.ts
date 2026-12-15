import { apiClient } from '../api/client';
import { API_ENDPOINTS } from '../api/endpoints';
import type {
  AuthResponse,
  DemoLoginRequest,
  HealthResponse,
  LoginRequest,
  MeResponse,
  RegisterRequest,
} from '../types/auth.types';

export const authService = {
  async checkHealth(): Promise<HealthResponse> {
    const { data } = await apiClient.get<HealthResponse>(API_ENDPOINTS.HEALTH);
    return data;
  },

  async login(payload: LoginRequest): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.LOGIN, payload);
    return data;
  },

  async register(payload: RegisterRequest): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.REGISTER, payload);
    return data;
  },

  async demoLogin(payload: DemoLoginRequest): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.DEMO, payload);
    return data;
  },

  async getMe(): Promise<MeResponse> {
    const { data } = await apiClient.get<MeResponse>(API_ENDPOINTS.AUTH.ME);
    return data;
  },

  async logout(): Promise<void> {
    await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT);
  },
};
