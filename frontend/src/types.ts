export type UserRole = 'customer' | 'pharmacy' | 'admin';

export interface StructuredAddressFields {
  country: string;
  state: string;
  city: string;
  area: string;
  street: string;
  pin_code: string;
}

export type GeocodePrecision = 'exact' | 'street' | 'area' | 'city' | 'region';

export interface GeocodeCandidate {
  lat: number;
  lng: number;
  displayName: string;
  precision: GeocodePrecision;
  isCityOrBroader: boolean;
  placeType: string;
  addressParts: {
    street: string;
    area: string;
    city: string;
    state: string;
    pinCode: string;
    country: string;
  };
}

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

export interface FreshnessInfo {
  score: number;
  label: 'Fresh' | 'Aging' | 'Stale' | 'Unverified';
  ageMinutes: number | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  medicine_count?: number;
}

export interface MedicineSummary {
  id: string;
  brand_name: string;
  generic_id: string;
  molecule_name: string;
  therapeutic_class: string;
  category_id: string;
  category_name: string;
  strength: string;
  dosage_form: string;
  pack_size: string;
  mrp: number;
  barcode: string;
  rx_required: number;
  manufacturer: string;
  description: string;
  search_count: number;
  pharmacies_in_stock: number;
  fresh_verified_count: number;
  total_available_units: number;
  lowest_price: number | null;
  savings_vs_mrp: number;
  nearest_km: number | null;
  alternatives_count: number;
  smart_score?: number;
}

export interface InventoryListing {
  id: string;
  inventory_id?: string;
  pharmacy_id: string;
  medicine_id: string;
  price: number;
  total_qty: number;
  locked_qty: number;
  available_qty: number;
  confirmation_status: 'confirmed' | 'needs_reverification' | 'disputed' | 'unverified';
  verified_at: string | null;
  verified_by: string;
  incorrect_flag_count: number;
  updated_at: string;
  parent_org_name: string;
  branch_name: string;
  address: string;
  neighborhood: string;
  phone: string;
  hours: string;
  is_24_7: number;
  lat: number;
  lng: number;
  reliability_score: number;
  rating_avg: number;
  review_count: number;
  distance_km: number;
  savings: number;
  freshness: FreshnessInfo;
  smart_rank_score: number;
  confirmations?: Array<{
    id: string;
    confirmed_qty: number;
    confirmed_by: string;
    notes: string;
    confirmed_at: string;
  }>;
}

export interface MedicineAlternative {
  id: string;
  brand_name: string;
  molecule_name: string;
  category_name: string;
  strength: string;
  dosage_form: string;
  pack_size: string;
  mrp: number;
  equivalence_type: string;
  notes: string;
  pharmacies_available: number;
  lowest_price: number;
  estimated_savings: number;
}

export interface PharmacySummary {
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
  lat: number | null;
  lng: number | null;
  has_valid_location?: boolean;
  phone: string;
  hours: string;
  is_24_7: number;
  reliability_score: number;
  rating_avg: number;
  review_count: number;
  created_at: string;
  distance_km?: number | null;
  total_skus?: number;
  in_stock_skus?: number;
  fresh_ratio?: number;
  latest_verified_at?: string | null;
  latest_freshness?: FreshnessInfo;
  matched_medicine?: {
    id: string;
    price: number;
    available_qty: number;
    freshness: FreshnessInfo;
    confirmation_status: string;
  } | null;
}

export interface ReservationRecord {
  id: string;
  code: string;
  qr_token: string;
  customer_id: string;
  pharmacy_id: string;
  inventory_id: string;
  medicine_id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  status: 'pending' | 'confirmed' | 'fulfilled' | 'cancelled' | 'expired';
  expires_at: string;
  created_at: string;
  confirmed_at: string | null;
  fulfilled_at: string | null;
  notes: string;
  prescription_image?: string;
  brand_name: string;
  strength?: string;
  dosage_form?: string;
  barcode?: string;
  parent_org_name?: string;
  branch_name?: string;
  address?: string;
  phone?: string;
  hours?: string;
  is_24_7?: number;
  neighborhood?: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
  customer_name?: string;
  customer_phone?: string;
}

export interface HeatmapZone {
  neighborhood: string;
  lat: number;
  lng: number;
  pharmacyCount: number;
  totalAvailableUnits: number;
  skuCount: number;
  freshCompliancePct: number;
  avgReliability: number;
  availabilityStatus: 'High' | 'Moderate' | 'Low' | 'Shortage';
  pharmacies: Array<{ id: string; name: string; available: number }>;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert';
  is_read: number;
  created_at: string;
}
