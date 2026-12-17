import type { PharmacyBranch } from './auth.types';
import type { ConfirmationStatus, FreshnessInfo } from './customer.types';

export interface PharmacyThresholds {
  lowStockThreshold: number;
  expiryAlertDays: number;
  freshHours: number;
  agingHours: number;
}

export interface PharmacyKpis {
  totalSkus: number;
  totalUnits: number;
  lockedUnits: number;
  inventoryValue: number;
  fulfilledRevenue: number;
  activeReservations: number;
  freshCompliancePct: number;
  lowStockCount: number;
  expiryAlertCount: number;
}

export interface PharmacyInventoryRecord {
  id: string;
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
  brand_name: string;
  strength: string;
  dosage_form: string;
  mrp: number;
  barcode: string;
  rx_required: number;
  molecule_name: string;
  category_name: string;
  freshness: FreshnessInfo;
  is_low_stock: boolean;
  inventory_value: number;
}

export type BatchExpiryStatus = 'expired' | 'critical' | 'warning' | 'healthy';
export type BatchStatus = 'active' | 'quarantined' | 'expired';

export interface BatchRecord {
  id: string;
  inventory_id: string;
  pharmacy_id: string;
  medicine_id: string;
  batch_number: string;
  manufacture_date: string;
  expiry_date: string;
  quantity: number;
  status: BatchStatus;
  brand_name?: string;
  strength?: string;
  days_to_expiry: number;
  expiry_status: BatchExpiryStatus;
}

export interface MasterCatalogItem {
  id: string;
  brand_name: string;
  strength: string;
  mrp: number;
  barcode: string;
  category_name: string;
  molecule_name: string;
}

export interface StockMovementRecord {
  id: string;
  type: string;
  label: string;
  medicine_name: string;
  quantity: number | null;
  actor: string;
  notes: string;
  created_at: string;
  target_type?: string;
  target_id?: string;
}

export interface PharmacyDashboardResponse {
  branches: PharmacyBranch[];
  activeBranch: PharmacyBranch | null;
  thresholds?: PharmacyThresholds;
  kpis?: PharmacyKpis;
  inventory?: PharmacyInventoryRecord[];
  batches?: BatchRecord[];
  lowStockAlerts?: PharmacyInventoryRecord[];
  expiryAlerts?: BatchRecord[];
  reservations?: PharmacyReservationRecord[];
  disputes?: PharmacyDisputeRecord[];
  masterCatalog?: MasterCatalogItem[];
  categories?: Array<{ id: string; name: string; slug: string; description?: string }>;
  categoryRequests?: CategoryRequestRecord[];
  medicineRequests?: MedicineRequestRecord[];
  analytics?: PharmacyAnalytics;
}

export interface AddInventoryRequest {
  pharmacy_id: string;
  medicine_id: string;
  price: number;
  quantity: number;
  batch_number?: string;
  manufacture_date?: string;
  expiry_date?: string;
}

export interface EditInventoryRequest {
  price?: number;
  total_qty?: number;
  notes?: string;
}

export interface AddBatchRequest {
  inventory_id: string;
  batch_number: string;
  manufacture_date?: string;
  expiry_date: string;
  quantity: number;
}

export type PharmacyReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'fulfilled'
  | 'cancelled'
  | 'expired';

export interface PharmacyReservationRecord {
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
  status: PharmacyReservationStatus;
  expires_at: string;
  created_at: string;
  confirmed_at: string | null;
  fulfilled_at: string | null;
  notes: string;
  prescription_image?: string;
  brand_name?: string;
  strength?: string;
  dosage_form?: string;
  barcode?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  branch_name?: string;
  parent_org_name?: string;
}

export interface VerifyQrResponse {
  ok: boolean;
  reservation: {
    code: string;
    brand_name: string;
    quantity: number;
    total_price: number;
    customer_name: string;
    branch_name: string;
  };
}

export type PharmacyDisputeStatus = 'open' | 'pharmacy_responded' | 'upheld' | 'dismissed';

export interface PharmacyDisputeRecord {
  id: string;
  customer_id: string;
  pharmacy_id: string;
  inventory_id: string;
  medicine_id: string;
  reason: string;
  details: string;
  status: PharmacyDisputeStatus;
  pharmacy_response: string;
  admin_notes: string;
  created_at: string;
  resolved_at: string | null;
  brand_name?: string;
  customer_name?: string;
}

export interface PharmacyAnalytics {
  categoryValuation: Array<{ category: string; units: number; value: number }>;
  freshnessDistribution: Array<{ name: string; count: number }>;
}

export interface AddBranchRequest {
  parent_org_name?: string;
  branch_name: string;
  license_number: string;
  address: string;
  area?: string;
  city: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  phone?: string;
  hours?: string;
  is_24_7?: boolean;
  lat: number;
  lng: number;
}

export interface BranchTransferRequest {
  from_branch_id: string;
  to_branch_id: string;
  medicine_id: string;
  quantity: number;
}

export interface UpdateBranchProfileRequest {
  branch_name?: string;
  address?: string;
  area?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
  resolved_address?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  hours?: string;
  is_24_7?: boolean;
}

export type CatalogueRequestStatus =
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'rejected'
  | 'approved';

export interface CategoryRequestRecord {
  id: string;
  pharmacy_id: string;
  owner_user_id: string;
  pharmacy_name: string;
  name: string;
  description: string;
  status: CatalogueRequestStatus;
  review_notes: string;
  approved_category_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MedicineRequestRecord {
  id: string;
  pharmacy_id: string;
  owner_user_id: string;
  pharmacy_name: string;
  brand_name: string;
  molecule_name: string;
  category_id: string;
  category_request_id: string;
  category_name: string;
  strength: string;
  dosage_form: string;
  pack_size: string;
  mrp: number;
  barcode: string;
  manufacturer: string;
  rx_required: number;
  description: string;
  status: CatalogueRequestStatus;
  review_notes: string;
  approved_medicine_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateCategoryRequestInput {
  pharmacy_id?: string;
  name: string;
  description?: string;
  status?: 'draft' | 'in_review';
}

export interface CreateMedicineRequestInput {
  pharmacy_id?: string;
  brand_name: string;
  molecule_name: string;
  category_id?: string;
  category_request_id?: string;
  strength: string;
  dosage_form: string;
  pack_size?: string;
  mrp: number;
  barcode: string;
  manufacturer?: string;
  rx_required?: boolean;
  description?: string;
  status?: 'draft' | 'in_review';
}
