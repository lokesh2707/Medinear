export type FreshnessLabel = 'Fresh' | 'Aging' | 'Stale' | 'Unverified';

export type ConfirmationStatus =
  | 'confirmed'
  | 'needs_reverification'
  | 'disputed'
  | 'unverified';

export interface FreshnessInfo {
  score: number;
  label: FreshnessLabel;
  ageMinutes: number | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  medicine_count: number;
}

export interface OverviewStats {
  verifiedPharmacies: number;
  totalInventorySkus: number;
  freshStockProofRatio: number;
  totalAvailableUnits: number;
  totalLockedUnits: number;
  activeReservations: number;
}

export interface OverviewResponse {
  categories: Category[];
  stats: OverviewStats;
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

export interface MedicineRecord {
  id: string;
  brand_name: string;
  generic_id: string;
  molecule_name?: string;
  therapeutic_class?: string;
  generic_description?: string;
  category_id: string;
  category_name?: string;
  strength: string;
  dosage_form: string;
  pack_size: string;
  mrp: number;
  barcode: string;
  rx_required: number;
  manufacturer: string;
  description: string;
  search_count: number;
}

export interface StockConfirmationEntry {
  id: string;
  confirmed_qty: number;
  confirmed_by: string;
  notes: string;
  confirmed_at: string;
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
  confirmation_status: ConfirmationStatus;
  verified_at: string | null;
  verified_by: string;
  incorrect_flag_count: number;
  updated_at: string;
  parent_org_name: string;
  branch_name: string;
  address: string;
  neighborhood: string;
  city?: string;
  phone: string;
  hours: string;
  is_24_7: number;
  reliability_score: number;
  rating_avg: number;
  review_count: number;
  distance_km: number;
  savings: number;
  freshness: FreshnessInfo;
  smart_rank_score: number;
  confirmations?: StockConfirmationEntry[];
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
  equivalence_type: 'Exact Generic' | 'Therapeutic Equivalent' | 'Strength Variant' | string;
  notes: string;
  pharmacies_available: number;
  lowest_price: number;
  estimated_savings: number;
}

export interface MedicineDetailResponse {
  medicine: MedicineRecord;
  listings: InventoryListing[];
  alternatives: MedicineAlternative[];
  recommendations?: {
    bestOverall: InventoryListing | null;
    lowestPricePick: InventoryListing | null;
    nearestVerified: InventoryListing | null;
    bestGenericAlternative: MedicineAlternative | null;
  };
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
  lat?: number | null;
  lng?: number | null;
  has_valid_location?: boolean;
  phone: string;
  hours: string;
  is_24_7: number;
  reliability_score: number;
  rating_avg: number;
  review_count: number;
  distance_km?: number | null;
  total_skus?: number;
  in_stock_skus?: number;
  fresh_ratio?: number;
  latest_verified_at?: string | null;
  latest_freshness?: FreshnessInfo;
}

export interface PharmacyInventoryItem {
  id: string;
  pharmacy_id: string;
  medicine_id: string;
  brand_name: string;
  strength: string;
  dosage_form: string;
  mrp: number;
  barcode: string;
  rx_required: number;
  molecule_name: string;
  category_name: string;
  price: number;
  available_qty: number;
  confirmation_status: ConfirmationStatus;
  verified_at: string | null;
  freshness: FreshnessInfo;
}

export interface PharmacyDetailResponse {
  pharmacy: PharmacySummary;
  inventory: PharmacyInventoryItem[];
  reviews: Array<{
    id: string;
    customer_name?: string;
    rating: number;
    comment: string;
    created_at: string;
  }>;
}

export type GeocodePrecision = 'exact' | 'street' | 'area' | 'city' | 'region';

export interface GeocodeAddressParts {
  street: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface GeocodeCandidate {
  lat: number;
  lng: number;
  displayName: string;
  precision: GeocodePrecision;
  isCityOrBroader: boolean;
  placeType: string;
  addressParts: GeocodeAddressParts;
}

export interface GeocodeSearchResult {
  query: string;
  results: GeocodeCandidate[];
  isAmbiguous: boolean;
  cached: boolean;
}

export interface ReverseGeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
  precision: GeocodePrecision;
  isCityOrBroader: boolean;
  addressParts: GeocodeAddressParts;
  cached: boolean;
}

export interface PharmacyComparisonItem extends PharmacySummary {
  sku_count: number;
  avg_discount_pct: number;
  avg_freshness_score: number;
  basket_items: Array<{
    medicine_id: string;
    in_stock: boolean;
    price: number | null;
    available_qty: number;
  }>;
  basket_total: number;
  basket_coverage_pct: number;
}

export type ReservationStatus = 'pending' | 'confirmed' | 'fulfilled' | 'cancelled' | 'expired';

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
  status: ReservationStatus;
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
  reliability_score?: number;
}

export type DisputeStatus = 'open' | 'pharmacy_responded' | 'upheld' | 'dismissed';

export interface DisputeRecord {
  id: string;
  customer_id: string;
  pharmacy_id: string;
  inventory_id: string;
  medicine_id: string;
  reason: string;
  details: string;
  status: DisputeStatus;
  pharmacy_response: string;
  admin_notes: string;
  created_at: string;
  resolved_at: string | null;
  brand_name?: string;
  parent_org_name?: string;
  branch_name?: string;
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

export interface ProfileUpdateRequest {
  full_name?: string;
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
  preferred_radius_km?: number;
  allergies?: string;
}
