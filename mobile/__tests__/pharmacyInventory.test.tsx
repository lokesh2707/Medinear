import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Tabs: Object.assign(({ children }: { children: React.ReactNode }) => <>{children}</>, {
    Screen: () => null,
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, { get: () => (props: Record<string, unknown>) => <View {...props} /> });
});

const mockPharmacies = [
  {
    id: 'phm_1',
    owner_user_id: 'usr_phm',
    parent_org_name: 'BayCare',
    branch_name: 'Mission',
    license_number: 'LIC-01',
    verification_status: 'verified' as const,
    address: '100 Mission St',
    neighborhood: 'Mission',
    city: 'San Francisco',
    lat: 37.76,
    lng: -122.42,
    phone: '555-0101',
    hours: '8am-10pm',
    is_24_7: 0,
    reliability_score: 94,
    rating_avg: 4.8,
    review_count: 10,
    created_at: '2026-01-01',
  },
  {
    id: 'phm_2',
    owner_user_id: 'usr_phm',
    parent_org_name: 'BayCare',
    branch_name: 'Downtown',
    license_number: 'LIC-02',
    verification_status: 'pending' as const,
    address: '200 Market St',
    neighborhood: 'SoMa',
    city: 'San Francisco',
    lat: 37.78,
    lng: -122.41,
    phone: '555-0102',
    hours: '8am-10pm',
    is_24_7: 0,
    reliability_score: 90,
    rating_avg: 4.5,
    review_count: 2,
    created_at: '2026-01-02',
  },
];

jest.mock('../src/store/auth.store', () => ({
  useAuth: () => ({
    user: { id: 'usr_phm', role: 'pharmacy', full_name: 'BayCare Ops', email: 'ops@baycare.app' },
    pharmacies: mockPharmacies,
    unreadCount: 1,
    logout: jest.fn(),
  }),
}));

const mockDashboardQuery = jest.fn();
const mockMovementsQuery = jest.fn();
const mockAddInventoryMut = jest.fn();
const mockUpdateInventoryMut = jest.fn();
const mockDeleteInventoryMut = jest.fn();
const mockConfirmStockMut = jest.fn();
const mockBulkConfirmMut = jest.fn();
const mockAddBatchMut = jest.fn();
const mockQuarantineBatchMut = jest.fn();

jest.mock('../src/hooks/usePharmacyQueries', () => ({
  usePharmacyDashboardQuery: (branchId: string | null) => mockDashboardQuery(branchId),
  usePharmacyMovementsQuery: (branchId: string | null) => mockMovementsQuery(branchId),
  useAddInventoryMutation: () => mockAddInventoryMut(),
  useUpdateInventoryMutation: () => mockUpdateInventoryMut(),
  useDeleteInventoryMutation: () => mockDeleteInventoryMut(),
  useConfirmStockMutation: () => mockConfirmStockMut(),
  useBulkConfirmStockMutation: () => mockBulkConfirmMut(),
  useAddBatchMutation: () => mockAddBatchMut(),
  useQuarantineBatchMutation: () => mockQuarantineBatchMut(),
}));

import { PharmacyBranchProvider, usePharmacyBranch } from '../src/features/pharmacy/branch/branchStore';
import PharmacyDashboardScreen from '../app/(pharmacy)/(tabs)/index';
import PharmacyInventoryScreen from '../app/(pharmacy)/(tabs)/inventory';
import PharmacyBatchesScreen from '../app/(pharmacy)/(tabs)/batches';
import PharmacyQuarantineScreen from '../app/(pharmacy)/(tabs)/quarantine';
import PharmacyMovementsScreen from '../app/(pharmacy)/(tabs)/movements';
import AddInventoryScreen from '../app/(pharmacy)/inventory/add';
import EditInventoryScreen from '../app/(pharmacy)/inventory/[id]';
import AddBatchScreen from '../app/(pharmacy)/batches/add';

function BranchAuthHarness() {
  const { selectedBranchId, selectBranch } = usePharmacyBranch();
  const { Pressable, Text, View } = require('react-native');
  return (
    <View>
      <Text testID="selected-branch">{selectedBranchId}</Text>
      <Pressable onPress={() => selectBranch('phm_2')}>
        <Text>Switch Authorized</Text>
      </Pressable>
      <Pressable onPress={() => selectBranch('phm_unauthorized')}>
        <Text>Switch Unauthorized</Text>
      </Pressable>
    </View>
  );
}

const SAMPLE_DASHBOARD = {
  branches: mockPharmacies,
  activeBranch: mockPharmacies[0],
  kpis: {
    totalSkus: 2,
    totalUnits: 30,
    lockedUnits: 2,
    lowStockCount: 1,
    expiryAlertCount: 1,
    freshCompliancePct: 80,
    inventoryValue: 400,
    fulfilledRevenue: 120,
    activeReservations: 1,
  },
  inventory: [
    {
      id: 'inv_1',
      pharmacy_id: 'phm_1',
      medicine_id: 'med_1',
      brand_name: 'LipiGuard 20mg',
      molecule_name: 'Atorvastatin',
      category_name: 'Cardiology',
      strength: '20mg',
      dosage_form: 'Tablet',
      mrp: 18,
      price: 15,
      total_qty: 20,
      locked_qty: 0,
      available_qty: 20,
      barcode: '8901058000012',
      confirmation_status: 'confirmed',
      freshness: { score: 96, label: 'Fresh', ageMinutes: 5 },
      is_low_stock: false,
      incorrect_flag_count: 0,
    },
    {
      id: 'inv_2',
      pharmacy_id: 'phm_1',
      medicine_id: 'med_2',
      brand_name: 'FeverEase 650',
      molecule_name: 'Paracetamol',
      category_name: 'Analgesics',
      strength: '650mg',
      dosage_form: 'Tablet',
      mrp: 5,
      price: 4,
      total_qty: 10,
      locked_qty: 2,
      available_qty: 8,
      barcode: '8901234500101',
      confirmation_status: 'needs_reverification',
      freshness: { score: 20, label: 'Stale', ageMinutes: 900 },
      is_low_stock: true,
      incorrect_flag_count: 1,
    },
  ],
  batches: [
    {
      id: 'bat_1',
      inventory_id: 'inv_1',
      pharmacy_id: 'phm_1',
      medicine_id: 'med_1',
      batch_number: 'LOT-001',
      manufacture_date: '2026-01-01',
      expiry_date: '2027-01-01',
      quantity: 20,
      status: 'active',
      brand_name: 'LipiGuard 20mg',
      days_to_expiry: 380,
      expiry_status: 'healthy',
    },
    {
      id: 'bat_2',
      inventory_id: 'inv_2',
      pharmacy_id: 'phm_1',
      medicine_id: 'med_2',
      batch_number: 'LOT-BAD',
      manufacture_date: '2024-01-01',
      expiry_date: '2025-01-01',
      quantity: 5,
      status: 'quarantined',
      brand_name: 'FeverEase 650',
      days_to_expiry: -300,
      expiry_status: 'expired',
    },
  ],
  masterCatalog: [
    {
      id: 'med_3',
      brand_name: 'GlucoNorm XR 500',
      strength: '500mg',
      mrp: 12,
      barcode: '8901440100202',
      category_name: 'Diabetes',
      molecule_name: 'Metformin',
    },
  ],
};

describe('Phase 4 Workstream A — Pharmacy Inventory Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockAddInventoryMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockUpdateInventoryMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockDeleteInventoryMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockConfirmStockMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockBulkConfirmMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockAddBatchMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockQuarantineBatchMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
  });

  it('enforces branch ownership when switching branches', async () => {
    await render(
      <PharmacyBranchProvider>
        <BranchAuthHarness />
      </PharmacyBranchProvider>
    );

    expect(screen.getByTestId('selected-branch').props.children).toBe('phm_1');
    await fireEvent.press(screen.getByText('Switch Unauthorized'));
    expect(screen.getByTestId('selected-branch').props.children).toBe('phm_1');

    await fireEvent.press(screen.getByText('Switch Authorized'));
    expect(screen.getByTestId('selected-branch').props.children).toBe('phm_2');
  });

  it('renders Pharmacy dashboard KPIs, bulk confirm, and error state', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: SAMPLE_DASHBOARD,
      refetch: jest.fn(),
    });
    mockMovementsQuery.mockReturnValue({
      isLoading: false,
      isRefetching: false,
      data: [
        {
          id: 'mov_1',
          label: 'Stock Verification',
          medicine_name: 'LipiGuard 20mg',
          quantity: 20,
          actor: 'BayCare Ops',
          notes: 'Verified',
          created_at: '2026-12-14T10:00:00Z',
        },
      ],
      refetch: jest.fn(),
    });
    const bulkMut = jest.fn().mockResolvedValueOnce({ confirmedCount: 2, reliability_score: 96 });
    mockBulkConfirmMut.mockReturnValue({ isPending: false, mutateAsync: bulkMut });

    await render(
      <PharmacyBranchProvider>
        <PharmacyDashboardScreen />
      </PharmacyBranchProvider>
    );

    expect(screen.getByText('28')).toBeTruthy(); // 30 total - 2 locked
    expect(screen.getByText('Stock Verification')).toBeTruthy();
    await fireEvent.press(screen.getByText('Bulk Confirm All Stock (StockProof)'));
    await waitFor(() => expect(bulkMut).toHaveBeenCalledWith('phm_1'));

    // Error state
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: true,
      isRefetching: false,
      error: new Error('Dashboard failed'),
      refetch: jest.fn(),
    });
    await render(
      <PharmacyBranchProvider>
        <PharmacyDashboardScreen />
      </PharmacyBranchProvider>
    );
    expect(screen.getByText('Dashboard failed')).toBeTruthy();
  });

  it('filters inventory by search and low-stock chip and confirms shelf stock', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: SAMPLE_DASHBOARD,
      refetch: jest.fn(),
    });
    const confirmMut = jest.fn().mockResolvedValueOnce({ ok: true });
    mockConfirmStockMut.mockReturnValue({ isPending: false, mutateAsync: confirmMut });

    await render(
      <PharmacyBranchProvider>
        <PharmacyInventoryScreen />
      </PharmacyBranchProvider>
    );

    expect(screen.getByText('LipiGuard 20mg')).toBeTruthy();
    expect(screen.getByText('FeverEase 650')).toBeTruthy();

    await fireEvent.press(screen.getByText('Low Stock'));
    expect(screen.queryByText('LipiGuard 20mg')).toBeNull();
    expect(screen.getByText('FeverEase 650')).toBeTruthy();

    await fireEvent.press(screen.getByText('Confirm Shelf'));
    expect(confirmMut).toHaveBeenCalledWith({ inventoryId: 'inv_2' });
  });

  it('validates and submits Add Inventory SKU', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: SAMPLE_DASHBOARD,
    });
    const addMut = jest.fn().mockResolvedValueOnce({ ok: true, id: 'inv_3' });
    mockAddInventoryMut.mockReturnValue({ isPending: false, mutateAsync: addMut });

    await render(
      <PharmacyBranchProvider>
        <AddInventoryScreen />
      </PharmacyBranchProvider>
    );

    await fireEvent.press(screen.getByText('Add to Branch Inventory'));
    expect(screen.getByText('Please select a medicine from the master catalog.')).toBeTruthy();

    await fireEvent.press(screen.getByText('GlucoNorm XR 500'));
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 25'), '15');
    await fireEvent.press(screen.getByText('Add to Branch Inventory'));

    await waitFor(() =>
      expect(addMut).toHaveBeenCalledWith(
        expect.objectContaining({
          pharmacy_id: 'phm_1',
          medicine_id: 'med_3',
          price: 12,
          quantity: 15,
        })
      )
    );
  });

  it('edits inventory and blocks delete when units are locked', async () => {
    mockParams = { id: 'inv_2' };
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: SAMPLE_DASHBOARD,
    });
    const updateMut = jest.fn().mockResolvedValueOnce({ ok: true });
    mockUpdateInventoryMut.mockReturnValue({ isPending: false, mutateAsync: updateMut });

    await render(
      <PharmacyBranchProvider>
        <EditInventoryScreen />
      </PharmacyBranchProvider>
    );

    await fireEvent.press(screen.getByText('Delete SKU from Branch'));
    expect(
      screen.getByText('Cannot remove SKU while 2 unit(s) are locked by active reservations.')
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByDisplayValue('10'), '14');
    await fireEvent.press(screen.getByText('Save Changes'));
    await waitFor(() =>
      expect(updateMut).toHaveBeenCalledWith({
        inventoryId: 'inv_2',
        payload: { price: 4, total_qty: 14, notes: undefined },
      })
    );
  });

  it('handles batch creation, quarantine confirmation, quarantine view, and movements', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: SAMPLE_DASHBOARD,
      refetch: jest.fn(),
    });
    mockMovementsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [],
      refetch: jest.fn(),
    });
    const addBatchMut = jest.fn().mockResolvedValueOnce({ ok: true, id: 'bat_9' });
    mockAddBatchMut.mockReturnValue({ isPending: false, mutateAsync: addBatchMut });

    await render(
      <PharmacyBranchProvider>
        <PharmacyBatchesScreen />
      </PharmacyBranchProvider>
    );
    await fireEvent.press(screen.getByText('Quarantine Batch'));
    expect(alertSpy).toHaveBeenCalled();

    await render(
      <PharmacyBranchProvider>
        <PharmacyQuarantineScreen />
      </PharmacyBranchProvider>
    );
    expect(screen.getByText('Batch: LOT-BAD')).toBeTruthy();

    await render(
      <PharmacyBranchProvider>
        <PharmacyMovementsScreen />
      </PharmacyBranchProvider>
    );
    expect(screen.getByText('No stock movements recorded')).toBeTruthy();

    await render(
      <PharmacyBranchProvider>
        <AddBatchScreen />
      </PharmacyBranchProvider>
    );
    await fireEvent.press(screen.getByText('LipiGuard 20mg (20mg)'));
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. LOT-2026-09'), 'LOT-NEW');
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 2027-06-30'), '2027-08-01');
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 50'), '40');
    await fireEvent.press(screen.getByText('Save Batch'));
    await waitFor(() =>
      expect(addBatchMut).toHaveBeenCalledWith({
        inventory_id: 'inv_1',
        batch_number: 'LOT-NEW',
        manufacture_date: undefined,
        expiry_date: '2027-08-01',
        quantity: 40,
      })
    );
  });
});
