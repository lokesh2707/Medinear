import { apiClient } from '../api/client';
import { API_ENDPOINTS } from '../api/endpoints';
import type { PharmacyBranch } from '../types/auth.types';
import type {
  AddBatchRequest,
  AddBranchRequest,
  AddInventoryRequest,
  BranchTransferRequest,
  CreateCategoryRequestInput,
  CreateMedicineRequestInput,
  EditInventoryRequest,
  PharmacyDashboardResponse,
  PharmacyReservationRecord,
  StockMovementRecord,
  UpdateBranchProfileRequest,
  VerifyQrResponse,
} from '../types/pharmacy.types';

export type ReportExportType = 'inventory' | 'reservations' | 'expiry';
export type ReportExportFormat = 'csv' | 'json';

export const pharmacyService = {
  async getDashboard(branchId?: string | null): Promise<PharmacyDashboardResponse> {
    const params: Record<string, string> = {};
    if (branchId) params.branchId = branchId;
    const { data } = await apiClient.get<PharmacyDashboardResponse>(
      API_ENDPOINTS.PHARMACY.DASHBOARD,
      { params }
    );
    return data;
  },

  async addInventory(payload: AddInventoryRequest): Promise<{ ok: boolean; id: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string }>(
      API_ENDPOINTS.PHARMACY.INVENTORY_CREATE,
      payload
    );
    return data;
  },

  async updateInventory(
    inventoryId: string,
    payload: EditInventoryRequest
  ): Promise<{ ok: boolean }> {
    const { data } = await apiClient.patch<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.INVENTORY_ITEM(inventoryId),
      payload
    );
    return data;
  },

  async deleteInventory(inventoryId: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.delete<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.INVENTORY_ITEM(inventoryId)
    );
    return data;
  },

  async confirmStock(
    inventoryId: string,
    payload: { confirmed_qty?: number; notes?: string } = {}
  ): Promise<{ ok: boolean; verified_at: string; reliability_score: number }> {
    const { data } = await apiClient.post<{
      ok: boolean;
      verified_at: string;
      reliability_score: number;
    }>(API_ENDPOINTS.PHARMACY.INVENTORY_CONFIRM(inventoryId), payload);
    return data;
  },

  async bulkConfirmStock(
    pharmacyId: string
  ): Promise<{ ok: boolean; confirmedCount: number; reliability_score: number }> {
    const { data } = await apiClient.post<{
      ok: boolean;
      confirmedCount: number;
      reliability_score: number;
    }>(API_ENDPOINTS.PHARMACY.INVENTORY_BULK_CONFIRM, { pharmacy_id: pharmacyId });
    return data;
  },

  async addBatch(payload: AddBatchRequest): Promise<{ ok: boolean; id: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string }>(
      API_ENDPOINTS.PHARMACY.BATCHES_CREATE,
      payload
    );
    return data;
  },

  async quarantineBatch(batchId: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.patch<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.BATCH_QUARANTINE(batchId)
    );
    return data;
  },

  async getMovements(branchId: string, limit = 50): Promise<StockMovementRecord[]> {
    const { data } = await apiClient.get<{ movements: StockMovementRecord[] }>(
      API_ENDPOINTS.PHARMACY.MOVEMENTS,
      { params: { branchId, limit } }
    );
    return data.movements ?? [];
  },

  async getReservationDetail(id: string): Promise<PharmacyReservationRecord> {
    const { data } = await apiClient.get<{ reservation: PharmacyReservationRecord }>(
      API_ENDPOINTS.PHARMACY.RESERVATION_DETAIL(id)
    );
    return data.reservation;
  },

  async confirmReservation(id: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.RESERVATION_CONFIRM(id)
    );
    return data;
  },

  async cancelReservation(id: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.RESERVATION_CANCEL(id)
    );
    return data;
  },

  async verifyReservationQr(code: string): Promise<VerifyQrResponse> {
    const { data } = await apiClient.post<VerifyQrResponse>(
      API_ENDPOINTS.PHARMACY.RESERVATION_VERIFY_QR,
      { code: code.trim() }
    );
    return data;
  },

  async addBranch(payload: AddBranchRequest): Promise<{ ok: boolean; branchId: string }> {
    const { data } = await apiClient.post<{ ok: boolean; branchId: string }>(
      API_ENDPOINTS.PHARMACY.BRANCHES_CREATE,
      payload
    );
    return data;
  },

  async transferStock(payload: BranchTransferRequest): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.BRANCHES_TRANSFER,
      payload
    );
    return data;
  },

  async updateBranchProfile(
    pharmacyId: string,
    payload: UpdateBranchProfileRequest
  ): Promise<{ ok: boolean; branch: PharmacyBranch }> {
    const { data } = await apiClient.patch<{ ok: boolean; branch: PharmacyBranch }>(
      API_ENDPOINTS.PHARMACY.BRANCH_PROFILE(pharmacyId),
      payload
    );
    return data;
  },

  async respondToDispute(
    disputeId: string,
    payload: { response: string; corrected_qty?: number | null }
  ): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.PHARMACY.DISPUTE_RESPOND(disputeId),
      payload
    );
    return data;
  },

  async exportReport(
    branchId: string,
    type: ReportExportType,
    format: ReportExportFormat
  ): Promise<string> {
    const { data } = await apiClient.get<string>(API_ENDPOINTS.PHARMACY.REPORTS_EXPORT, {
      params: { branchId, type, format },
      responseType: 'text',
      transformResponse: [(raw) => raw],
    });
    return typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  },

  async createCategoryRequest(
    payload: CreateCategoryRequestInput
  ): Promise<{ ok: boolean; id: string; status: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string; status: string }>(
      API_ENDPOINTS.PHARMACY.CATEGORY_REQUESTS,
      payload
    );
    return data;
  },

  async updateCategoryRequest(
    id: string,
    payload: CreateCategoryRequestInput
  ): Promise<{ ok: boolean; status: string }> {
    const { data } = await apiClient.patch<{ ok: boolean; status: string }>(
      API_ENDPOINTS.PHARMACY.CATEGORY_REQUEST_DETAIL(id),
      payload
    );
    return data;
  },

  async createMedicineRequest(
    payload: CreateMedicineRequestInput
  ): Promise<{ ok: boolean; id: string; status: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string; status: string }>(
      API_ENDPOINTS.PHARMACY.MEDICINE_REQUESTS,
      payload
    );
    return data;
  },

  async updateMedicineRequest(
    id: string,
    payload: Partial<CreateMedicineRequestInput>
  ): Promise<{ ok: boolean; status: string }> {
    const { data } = await apiClient.patch<{ ok: boolean; status: string }>(
      API_ENDPOINTS.PHARMACY.MEDICINE_REQUEST_DETAIL(id),
      payload
    );
    return data;
  },
};
