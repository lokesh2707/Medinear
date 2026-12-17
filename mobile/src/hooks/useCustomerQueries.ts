import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  customerService,
  type GeocodeSearchInput,
  type MedicineSearchParams,
  type PharmacySearchParams,
} from '../services/customer.service';
import { useAuth } from '../store/auth.store';
import type { ProfileUpdateRequest } from '../types/customer.types';

export const customerQueryKeys = {
  overview: ['customer', 'overview'] as const,
  medicines: (params: MedicineSearchParams) => ['customer', 'medicines', params] as const,
  medicineDetail: (id: string, coords?: { lat?: number | null; lng?: number | null }) =>
    ['customer', 'medicine', id, coords ?? null] as const,
  pharmacies: (params: PharmacySearchParams) => ['customer', 'pharmacies', params] as const,
  pharmacyDetail: (id: string) => ['customer', 'pharmacy', id] as const,
  pharmacyCompare: (ids: string[], medicineIds: string[]) =>
    ['customer', 'pharmacy-compare', ids, medicineIds] as const,
  reservations: ['customer', 'reservations'] as const,
  reservationDetail: (id: string) => ['customer', 'reservation', id] as const,
  disputes: ['customer', 'disputes'] as const,
  notifications: ['customer', 'notifications'] as const,
};

export function useOverviewQuery() {
  return useQuery({
    queryKey: customerQueryKeys.overview,
    queryFn: () => customerService.getOverview(),
  });
}

export function useMedicinesQuery(params: MedicineSearchParams) {
  return useQuery({
    queryKey: customerQueryKeys.medicines(params),
    queryFn: () => customerService.searchMedicines(params),
  });
}

export function useMedicineDetailQuery(
  id: string | undefined,
  coords?: { lat?: number | null; lng?: number | null }
) {
  return useQuery({
    queryKey: customerQueryKeys.medicineDetail(id ?? '', coords),
    queryFn: () => customerService.getMedicineDetail(id!, coords),
    enabled: Boolean(id),
  });
}

export function usePharmaciesQuery(params: PharmacySearchParams = {}) {
  return useQuery({
    queryKey: customerQueryKeys.pharmacies(params),
    queryFn: () => customerService.getPharmacies(params),
  });
}

export function usePharmacyDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: customerQueryKeys.pharmacyDetail(id ?? ''),
    queryFn: () => customerService.getPharmacyDetail(id!),
    enabled: Boolean(id),
  });
}

export function usePharmacyCompareQuery(
  ids: string[],
  medicineIds: string[] = [],
  coords?: { lat?: number | null; lng?: number | null }
) {
  return useQuery({
    queryKey: customerQueryKeys.pharmacyCompare(ids, medicineIds),
    queryFn: () => customerService.comparePharmacies(ids, medicineIds, coords),
    enabled: ids.length >= 2,
  });
}

export function useBarcodeLookupMutation() {
  return useMutation({
    mutationFn: (code: string) => customerService.getMedicineByBarcode(code),
  });
}

export function useGeocodeSearchMutation() {
  return useMutation({
    mutationFn: (input: GeocodeSearchInput) => customerService.searchGeocode(input),
  });
}

export function useReverseGeocodeMutation() {
  return useMutation({
    mutationFn: ({ lat, lng }: { lat: number; lng: number }) =>
      customerService.reverseGeocode(lat, lng),
  });
}

export function useSubmitReviewMutation(pharmacyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { rating: number; comment: string }) =>
      customerService.submitPharmacyReview(pharmacyId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.pharmacyDetail(pharmacyId) });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'pharmacies'] });
    },
  });
}

export function useReservationsQuery() {
  const { status, user } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  return useQuery({
    queryKey: customerQueryKeys.reservations,
    queryFn: () => customerService.getReservations(),
    enabled: isAuthenticatedCustomer,
  });
}

export function useReservationDetailQuery(id: string | undefined) {
  const { status, user } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  return useQuery({
    queryKey: customerQueryKeys.reservationDetail(id ?? ''),
    queryFn: () => customerService.getReservationDetail(id!),
    enabled: isAuthenticatedCustomer && Boolean(id),
  });
}

export function useCreateReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      inventory_id: string;
      quantity: number;
      notes?: string;
      prescription_image?: string;
    }) => customerService.createReservation(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.reservations });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'medicine'] });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'pharmacy'] });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.overview });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.notifications });
    },
  });
}

export function useCancelReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customerService.cancelReservation(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.reservations });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.reservationDetail(id) });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'medicine'] });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'pharmacy'] });
    },
  });
}

export function useUpdateProfileMutation() {
  return useMutation({
    mutationFn: (payload: ProfileUpdateRequest) => customerService.updateProfile(payload),
  });
}

export function useMyDisputesQuery() {
  const { status, user } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  return useQuery({
    queryKey: customerQueryKeys.disputes,
    queryFn: () => customerService.getMyDisputes(),
    enabled: isAuthenticatedCustomer,
  });
}

export function useCreateDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { inventory_id: string; reason: string; details?: string }) =>
      customerService.createDispute(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.disputes });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'medicine'] });
      void queryClient.invalidateQueries({ queryKey: ['customer', 'pharmacy'] });
    },
  });
}

export function useNotificationsQuery() {
  const { status, user } = useAuth();
  const isAuthenticatedUser =
    status === 'authenticated' && (user?.role === 'customer' || user?.role === 'pharmacy');
  return useQuery({
    queryKey: customerQueryKeys.notifications,
    queryFn: () => customerService.getNotifications(),
    enabled: isAuthenticatedUser,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customerService.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.notifications });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => customerService.markAllNotificationsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.notifications });
    },
  });
}
