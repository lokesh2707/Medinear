export type UserRole = 'customer' | 'pharmacy' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  phone: string;
  address: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  lat: number | null;
  lng: number | null;
  preferred_radius_km: number;
  allergies: string;
  status: 'active' | 'suspended';
  must_change_password?: boolean;
  mfa_enabled?: boolean;
  created_at: string;
}

export interface PharmacyBranch {
  id: string;
  owner_user_id: string;
  parent_org_name: string;
  branch_name: string;
  license_number: string;
  verification_status: 'verified' | 'pending' | 'rejected' | 'suspended';
  address: string;
  neighborhood: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  lat: number;
  lng: number;
  phone: string;
  hours: string;
  is_24_7: number;
  reliability_score: number;
  rating_avg: number;
  review_count: number;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  role: 'customer' | 'pharmacy';
  phone?: string;
  address?: string;
  area?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  lat?: number | null;
  lng?: number | null;
  allergies?: string;
  parent_org_name?: string;
  branch_name?: string;
  license_number?: string;
  neighborhood?: string;
  hours?: string;
  is_24_7?: boolean;
}

export interface DemoLoginRequest {
  role: 'customer' | 'pharmacy';
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  pharmacies: PharmacyBranch[];
}

export interface MeResponse {
  user: UserProfile | null;
  pharmacies?: PharmacyBranch[];
  unreadCount?: number;
}

export interface HealthResponse {
  status: string;
  service: string;
}
