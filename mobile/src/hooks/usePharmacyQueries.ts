import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  pharmacyService,
  type ReportExportFormat,
  type ReportExportType,
} from '../services/pharmacy.service';
import type {
  AddBatchRequest,
  AddBranchRequest,
  AddInventoryRequest,
  BranchTransferRequest,
  EditInventoryRequest,
  UpdateBranchProfileRequest,
} from '../types/pharmacy.types';

export const pharmacyQueryKeys = {
  dashboard: (branchId?: string | null) => ['pharmacy', 'dashboard', branchId ?? 'default'] as const,
  movements: (branchId: string) => ['pharmacy', 'movements', branchId] as const,
  reservationDetail: (id: string) => ['pharmacy', 'reservation', id] as const,
};

export function usePharmacyDashboardQuery(branchId?: string | null) {
  return useQuery({
    queryKey: pharmacyQueryKeys.dashboard(branchId),
    queryFn: () => pharmacyService.getDashboard(branchId),
  });
}

export function usePharmacyMovementsQuery(branchId: string | null | undefined) {
  return useQuery({
    queryKey: pharmacyQueryKeys.movements(branchId ?? ''),
    queryFn: () => pharmacyService.getMovements(branchId!),
    enabled: Boolean(branchId),
  });
}

export function usePharmacyReservationDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: pharmacyQueryKeys.reservationDetail(id ?? ''),
    queryFn: () => pharmacyService.getReservationDetail(id!),
    enabled: Boolean(id),
  });
}

export function useAddInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddInventoryRequest) => pharmacyService.addInventory(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useUpdateInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      inventoryId,
      payload,
    }: {
      inventoryId: string;
      payload: EditInventoryRequest;
    }) => pharmacyService.updateInventory(inventoryId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useDeleteInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inventoryId: string) => pharmacyService.deleteInventory(inventoryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useConfirmStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      inventoryId,
      confirmed_qty,
      notes,
    }: {
      inventoryId: string;
      confirmed_qty?: number;
      notes?: string;
    }) => pharmacyService.confirmStock(inventoryId, { confirmed_qty, notes }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useBulkConfirmStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pharmacyId: string) => pharmacyService.bulkConfirmStock(pharmacyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useAddBatchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddBatchRequest) => pharmacyService.addBatch(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useQuarantineBatchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => pharmacyService.quarantineBatch(batchId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useConfirmPharmacyReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pharmacyService.confirmReservation(id),
    onSuccess: (_d, id) => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
      void queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.reservationDetail(id) });
    },
  });
}

export function useCancelPharmacyReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pharmacyService.cancelReservation(id),
    onSuccess: (_d, id) => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
      void queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.reservationDetail(id) });
    },
  });
}

export function useVerifyReservationQrMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => pharmacyService.verifyReservationQr(code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useAddBranchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AddBranchRequest) => pharmacyService.addBranch(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useTransferStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BranchTransferRequest) => pharmacyService.transferStock(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useUpdateBranchProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      pharmacyId,
      payload,
    }: {
      pharmacyId: string;
      payload: UpdateBranchProfileRequest;
    }) => pharmacyService.updateBranchProfile(pharmacyId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useRespondDisputeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      disputeId,
      response,
      corrected_qty,
    }: {
      disputeId: string;
      response: string;
      corrected_qty?: number | null;
    }) => pharmacyService.respondToDispute(disputeId, { response, corrected_qty }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pharmacy'] });
    },
  });
}

export function useExportReportMutation() {
  return useMutation({
    mutationFn: ({
      branchId,
      type,
      format,
    }: {
      branchId: string;
      type: ReportExportType;
      format: ReportExportFormat;
    }) => pharmacyService.exportReport(branchId, type, format),
  });
}
