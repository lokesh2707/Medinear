import { apiClient } from '../api/client';
import { API_ENDPOINTS } from '../api/endpoints';
import type { UserProfile } from '../types/auth.types';
import type {
  DisputeRecord,
  GeocodeSearchResult,
  MedicineDetailResponse,
  MedicineRecord,
  MedicineSummary,
  NotificationItem,
  OverviewResponse,
  PharmacyComparisonItem,
  PharmacyDetailResponse,
  PharmacySummary,
  ProfileUpdateRequest,
  ReservationRecord,
  ReverseGeocodeResult,
} from '../types/customer.types';

export interface MedicineSearchParams {
  q?: string;
  category?: string;
  rx?: '' | 'rx' | 'otc';
  lat?: number | null;
  lng?: number | null;
}

export interface PharmacySearchParams {
  q?: string;
  medicineId?: string;
  lat?: number | null;
  lng?: number | null;
  radius?: number | null;
}

export interface GeocodeSearchInput {
  street?: string;
  area?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  query?: string;
}

export const customerService = {
  async getOverview(): Promise<OverviewResponse> {
    const { data } = await apiClient.get<OverviewResponse>(API_ENDPOINTS.OVERVIEW);
    return data;
  },

  async searchMedicines(params: MedicineSearchParams = {}): Promise<MedicineSummary[]> {
    const query: Record<string, string | number> = {};
    if (params.q?.trim()) query.q = params.q.trim();
    if (params.category && params.category !== 'all') query.category = params.category;
    if (params.rx) query.rx = params.rx;
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      query.lat = params.lat;
      query.lng = params.lng;
    }

    const { data } = await apiClient.get<{ medicines: MedicineSummary[] }>(
      API_ENDPOINTS.MEDICINES.LIST,
      { params: query }
    );
    return data.medicines ?? [];
  },

  async getMedicineByBarcode(code: string): Promise<MedicineRecord> {
    const cleaned = code.trim();
    const { data } = await apiClient.get<{ medicine: MedicineRecord }>(
      API_ENDPOINTS.MEDICINES.BY_BARCODE(cleaned)
    );
    return data.medicine;
  },

  async getMedicineDetail(
    id: string,
    coords?: { lat?: number | null; lng?: number | null }
  ): Promise<MedicineDetailResponse> {
    const params: Record<string, number> = {};
    if (typeof coords?.lat === 'number' && typeof coords?.lng === 'number') {
      params.lat = coords.lat;
      params.lng = coords.lng;
    }
    const { data } = await apiClient.get<MedicineDetailResponse>(
      API_ENDPOINTS.MEDICINES.DETAIL(id),
      { params }
    );
    return data;
  },

  async getPharmacies(params: PharmacySearchParams = {}): Promise<PharmacySummary[]> {
    const query: Record<string, string | number> = {};
    if (params.q?.trim()) query.q = params.q.trim();
    if (params.medicineId?.trim()) query.medicineId = params.medicineId.trim();
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      query.lat = params.lat;
      query.lng = params.lng;
      if (typeof params.radius === 'number' && params.radius > 0) {
        query.radius = params.radius;
      }
    }

    const { data } = await apiClient.get<{ pharmacies: PharmacySummary[] }>(
      API_ENDPOINTS.PHARMACIES.LIST,
      { params: query }
    );
    return data.pharmacies ?? [];
  },

  async getPharmacyDetail(id: string): Promise<PharmacyDetailResponse> {
    const { data } = await apiClient.get<PharmacyDetailResponse>(
      API_ENDPOINTS.PHARMACIES.DETAIL(id)
    );
    return data;
  },

  async comparePharmacies(
    ids: string[],
    medicineIds: string[] = [],
    coords?: { lat?: number | null; lng?: number | null }
  ): Promise<PharmacyComparisonItem[]> {
    const params: Record<string, string | number> = {
      ids: ids.join(','),
    };
    if (medicineIds.length > 0) {
      params.medicineIds = medicineIds.join(',');
    }
    if (typeof coords?.lat === 'number' && typeof coords?.lng === 'number') {
      params.lat = coords.lat;
      params.lng = coords.lng;
    }
    const { data } = await apiClient.get<{ comparison: PharmacyComparisonItem[] }>(
      API_ENDPOINTS.PHARMACIES.COMPARE,
      { params }
    );
    return data.comparison ?? [];
  },

  async submitPharmacyReview(
    pharmacyId: string,
    payload: { rating: number; comment: string }
  ): Promise<{ ok: boolean; id: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string }>(
      API_ENDPOINTS.PHARMACIES.REVIEWS(pharmacyId),
      payload
    );
    return data;
  },

  async searchGeocode(input: GeocodeSearchInput): Promise<GeocodeSearchResult> {
    const { data } = await apiClient.post<GeocodeSearchResult>(
      API_ENDPOINTS.GEOCODE.SEARCH,
      input
    );
    return data;
  },

  async reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult> {
    const { data } = await apiClient.post<ReverseGeocodeResult>(
      API_ENDPOINTS.GEOCODE.REVERSE,
      { lat, lng }
    );
    return data;
  },

  async resolveMapLink(url: string): Promise<{ lat: number; lng: number; resolvedUrl: string }> {
    const { data } = await apiClient.post<{ lat: number; lng: number; resolvedUrl: string }>(
      API_ENDPOINTS.GEOCODE.RESOLVE_LINK,
      { url }
    );
    return data;
  },

  async createReservation(payload: {
    inventory_id: string;
    quantity: number;
    notes?: string;
    prescription_image?: string;
  }): Promise<ReservationRecord> {
    const { data } = await apiClient.post<{ reservation: ReservationRecord }>(
      API_ENDPOINTS.RESERVATIONS.CREATE,
      payload
    );
    return data.reservation;
  },

  async getReservations(): Promise<ReservationRecord[]> {
    const { data } = await apiClient.get<{ reservations: ReservationRecord[] }>(
      API_ENDPOINTS.RESERVATIONS.LIST
    );
    return data.reservations ?? [];
  },

  async getReservationDetail(id: string): Promise<ReservationRecord> {
    const { data } = await apiClient.get<{ reservation: ReservationRecord }>(
      API_ENDPOINTS.RESERVATIONS.DETAIL(id)
    );
    return data.reservation;
  },

  async cancelReservation(id: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.RESERVATIONS.CANCEL(id)
    );
    return data;
  },

  async updateProfile(payload: ProfileUpdateRequest): Promise<UserProfile> {
    const { data } = await apiClient.patch<{ user: UserProfile }>(
      API_ENDPOINTS.AUTH.PROFILE,
      payload
    );
    return data.user;
  },

  async createDispute(payload: {
    inventory_id: string;
    reason: string;
    details?: string;
  }): Promise<{ ok: boolean; id: string }> {
    const { data } = await apiClient.post<{ ok: boolean; id: string }>(
      API_ENDPOINTS.DISPUTES.CREATE,
      payload
    );
    return data;
  },

  async getMyDisputes(): Promise<DisputeRecord[]> {
    const { data } = await apiClient.get<{ disputes: DisputeRecord[] }>(
      API_ENDPOINTS.DISPUTES.MINE
    );
    return data.disputes ?? [];
  },

  async getNotifications(): Promise<NotificationItem[]> {
    const { data } = await apiClient.get<{ notifications: NotificationItem[] }>(
      API_ENDPOINTS.AUTH.NOTIFICATIONS
    );
    return data.notifications ?? [];
  },

  async markNotificationRead(id: string): Promise<{ ok: boolean }> {
    const { data } = await apiClient.patch<{ ok: boolean }>(
      API_ENDPOINTS.AUTH.NOTIFICATION_READ(id)
    );
    return data;
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    const { data } = await apiClient.post<{ ok: boolean }>(
      API_ENDPOINTS.AUTH.NOTIFICATIONS_READ_ALL
    );
    return data;
  },
};
