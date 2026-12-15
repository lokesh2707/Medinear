import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush, back: mockBack }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => {
      React.useEffect(() => cb(), [cb]);
    },
    Tabs: Object.assign(({ children }: { children: React.ReactNode }) => <>{children}</>, {
      Screen: () => null,
    }),
  };
});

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

const mockUseCameraPermissions = jest.fn();
let lastOnBarcodeScanned: ((res: { data: string }) => void) | null = null;

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    useCameraPermissions: () => mockUseCameraPermissions(),
    CameraView: (props: { onBarcodeScanned?: (res: { data: string }) => void }) => {
      lastOnBarcodeScanned = props.onBarcodeScanned ?? null;
      return <View testID="qr-camera-view" />;
    },
  };
});

const mockWriteAsStringAsync = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache/' },
  File: jest.fn().mockImplementation((dir: string, name: string) => ({
    uri: `${dir}${name}`,
    write: (...args: unknown[]) => mockWriteAsStringAsync(...args),
  })),
}));

const mockIsAvailableAsync = jest.fn();
const mockShareAsync = jest.fn();
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailableAsync(),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockBranches = [
  {
    id: 'phm_1',
    owner_user_id: 'usr_phm',
    parent_org_name: 'BayCare',
    branch_name: 'Mission',
    license_number: 'LIC-01',
    verification_status: 'verified' as const,
    address: '100 Mission St',
    city: 'San Francisco',
    hours: '8am-10pm',
    reliability_score: 94,
  },
  {
    id: 'phm_2',
    owner_user_id: 'usr_phm',
    parent_org_name: 'BayCare',
    branch_name: 'Downtown',
    license_number: 'LIC-02',
    verification_status: 'verified' as const,
    address: '200 Market St',
    city: 'San Francisco',
    hours: '8am-10pm',
    reliability_score: 91,
  },
];

const mockSetUnreadCount = jest.fn();
jest.mock('../src/store/auth.store', () => ({
  useAuth: () => ({
    user: { id: 'usr_phm', role: 'pharmacy', full_name: 'BayCare Ops', email: 'ops@baycare.app' },
    pharmacies: mockBranches,
    unreadCount: 1,
    setUnreadCount: mockSetUnreadCount,
    restoreSession: jest.fn(),
    logout: jest.fn(),
  }),
}));

const mockDashboardQuery = jest.fn();
const mockMovementsQuery = jest.fn();
const mockReservationDetailQuery = jest.fn();
const mockConfirmReservationMut = jest.fn();
const mockCancelReservationMut = jest.fn();
const mockVerifyQrMut = jest.fn();
const mockTransferMut = jest.fn();
const mockRespondDisputeMut = jest.fn();
const mockExportReportMut = jest.fn();

jest.mock('../src/hooks/usePharmacyQueries', () => ({
  usePharmacyDashboardQuery: (b: string | null) => mockDashboardQuery(b),
  usePharmacyMovementsQuery: (b: string | null) => mockMovementsQuery(b),
  usePharmacyReservationDetailQuery: (id: string) => mockReservationDetailQuery(id),
  useConfirmPharmacyReservationMutation: () => mockConfirmReservationMut(),
  useCancelPharmacyReservationMutation: () => mockCancelReservationMut(),
  useVerifyReservationQrMutation: () => mockVerifyQrMut(),
  useTransferStockMutation: () => mockTransferMut(),
  useRespondDisputeMutation: () => mockRespondDisputeMut(),
  useExportReportMutation: () => mockExportReportMut(),
}));

const mockNotificationsQuery = jest.fn();
const mockMarkReadMut = jest.fn();
const mockMarkAllMut = jest.fn();
jest.mock('../src/hooks/useCustomerQueries', () => ({
  useNotificationsQuery: () => mockNotificationsQuery(),
  useMarkNotificationReadMutation: () => mockMarkReadMut(),
  useMarkAllNotificationsReadMutation: () => mockMarkAllMut(),
}));

import { PharmacyBranchProvider } from '../src/features/pharmacy/branch/branchStore';
import PharmacyReservationsScreen from '../app/(pharmacy)/(tabs)/reservations';
import PharmacyReservationDetailScreen from '../app/(pharmacy)/reservation/[id]';
import PharmacyQrScannerScreen from '../app/(pharmacy)/qr-scanner';
import PharmacyBranchesScreen from '../app/(pharmacy)/(tabs)/branches';
import PharmacyDisputesScreen from '../app/(pharmacy)/disputes';
import PharmacyReportsScreen from '../app/(pharmacy)/reports';
import PharmacyNotificationsScreen from '../app/(pharmacy)/notifications';

const FUTURE_ISO = new Date(Date.now() + 20 * 60 * 1000).toISOString();

describe('Phase 5 — Pharmacy Operations Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    lastOnBarcodeScanned = null;
    mockUseCameraPermissions.mockReturnValue([{ granted: true }, jest.fn()]);
    mockConfirmReservationMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockCancelReservationMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockVerifyQrMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockTransferMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockRespondDisputeMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockExportReportMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
  });

  it('lists and filters Pharmacy reservations', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        reservations: [
          {
            id: 'res_1',
            code: 'MN-100001',
            brand_name: 'LipiGuard 20mg',
            quantity: 2,
            total_price: 30,
            customer_name: 'Maya Patel',
            status: 'pending',
            expires_at: FUTURE_ISO,
          },
          {
            id: 'res_2',
            code: 'MN-100002',
            brand_name: 'FeverEase 650',
            quantity: 1,
            total_price: 4,
            customer_name: 'Alex',
            status: 'fulfilled',
            expires_at: FUTURE_ISO,
          },
        ],
      },
      refetch: jest.fn(),
    });

    await render(
      <PharmacyBranchProvider>
        <PharmacyReservationsScreen />
      </PharmacyBranchProvider>
    );

    expect(screen.getByText('MN-100001')).toBeTruthy();
    expect(screen.getByText('MN-100002')).toBeTruthy();

    const pendingElements = screen.getAllByText('Pending');
    await fireEvent.press(pendingElements[pendingElements.length - 1]);
    expect(screen.getByText('MN-100001')).toBeTruthy();
    expect(screen.queryByText('MN-100002')).toBeNull();
  });

  it('confirms ready and opens cancel confirmation on Reservation Detail', async () => {
    mockParams = { id: 'res_1' };
    const alertSpy = jest.spyOn(Alert, 'alert');
    const confirmMut = jest.fn().mockResolvedValueOnce({ ok: true });
    mockConfirmReservationMut.mockReturnValue({ isPending: false, mutateAsync: confirmMut });
    mockReservationDetailQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        id: 'res_1',
        code: 'MN-100001',
        brand_name: 'LipiGuard 20mg',
        quantity: 2,
        total_price: 30,
        customer_name: 'Maya Patel',
        branch_name: 'Mission',
        parent_org_name: 'BayCare',
        status: 'pending',
        created_at: new Date().toISOString(),
        expires_at: FUTURE_ISO,
      },
      refetch: jest.fn(),
    });

    await render(<PharmacyReservationDetailScreen />);
    await fireEvent.press(screen.getByText('Confirm Ready for Pickup'));
    expect(confirmMut).toHaveBeenCalledWith('res_1');

    await fireEvent.press(screen.getByText('Cancel Reservation & Release Stock'));
    expect(alertSpy).toHaveBeenCalled();
  });

  it('handles QR camera permission denial, duplicate scan lock, and verification results', async () => {
    mockUseCameraPermissions.mockReturnValueOnce([{ granted: false }, jest.fn()]);
    await render(<PharmacyQrScannerScreen />);
    expect(screen.getByText('Camera permission required')).toBeTruthy();

    const verifyMut = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        reservation: {
          code: 'MN-100001',
          brand_name: 'LipiGuard 20mg',
          quantity: 2,
          total_price: 30,
          customer_name: 'Maya Patel',
          branch_name: 'Mission',
        },
      })
      .mockRejectedValueOnce(new Error('Reservation MN-100001 was already fulfilled.'));
    mockVerifyQrMut.mockReturnValue({ isPending: false, mutateAsync: verifyMut });

    await render(<PharmacyQrScannerScreen />);
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. MN-123456'),
      'MEDINEAR:QR:MN-100001:SIGABCD'
    );
    await fireEvent.press(screen.getByText('Verify & Fulfill Pickup'));
    await waitFor(() =>
      expect(screen.getByText('Pickup Verified & Fulfilled')).toBeTruthy()
    );

    // Duplicate scan lock when camera emits same code twice
    await act(async () => {
      lastOnBarcodeScanned?.({ data: 'MEDINEAR:QR:MN-999999:SIG1111' });
      lastOnBarcodeScanned?.({ data: 'MEDINEAR:QR:MN-999999:SIG1111' });
    });
    await waitFor(() => expect(verifyMut).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Reservation MN-100001 was already fulfilled.')).toBeTruthy();
  });

  it('validates and executes inter-branch stock transfer', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        inventory: [
          {
            id: 'inv_1',
            medicine_id: 'med_1',
            brand_name: 'LipiGuard 20mg',
            available_qty: 10,
          },
        ],
      },
      refetch: jest.fn(),
    });
    mockMovementsQuery.mockReturnValue({ data: [], refetch: jest.fn() });
    const transferMut = jest.fn().mockResolvedValueOnce({ ok: true });
    mockTransferMut.mockReturnValue({ isPending: false, mutateAsync: transferMut });

    await render(
      <PharmacyBranchProvider>
        <PharmacyBranchesScreen />
      </PharmacyBranchProvider>
    );

    await fireEvent.press(screen.getByText('LipiGuard 20mg (10 avail)'));
    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 5'), '15');
    await fireEvent.press(screen.getByText('Transfer Stock'));
    expect(screen.getByText('Only 10 unlocked unit(s) available in Mission.')).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText('e.g. 5'), '4');
    await fireEvent.press(screen.getByText('Transfer Stock'));
    await waitFor(() =>
      expect(transferMut).toHaveBeenCalledWith({
        from_branch_id: 'phm_1',
        to_branch_id: 'phm_2',
        medicine_id: 'med_1',
        quantity: 4,
      })
    );
  });

  it('lists and responds to customer disputes', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        disputes: [
          {
            id: 'dsp_1',
            brand_name: 'LipiGuard 20mg',
            customer_name: 'Maya Patel',
            reason: 'Out of Stock at Counter',
            details: 'Empty shelf',
            status: 'open',
            pharmacy_response: '',
            created_at: new Date().toISOString(),
          },
        ],
      },
      refetch: jest.fn(),
    });
    const respondMut = jest.fn().mockResolvedValueOnce({ ok: true });
    mockRespondDisputeMut.mockReturnValue({ isPending: false, mutateAsync: respondMut });

    await render(
      <PharmacyBranchProvider>
        <PharmacyDisputesScreen />
      </PharmacyBranchProvider>
    );

    await fireEvent.press(screen.getByText('Respond to Dispute'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('Explain shelf recount or stock status...'),
      'Restocked 12 units on shelf.'
    );
    await fireEvent.changeText(screen.getByPlaceholderText('Leave blank if unchanged'), '12');
    await fireEvent.press(screen.getByText('Submit Response'));

    await waitFor(() =>
      expect(respondMut).toHaveBeenCalledWith({
        disputeId: 'dsp_1',
        response: 'Restocked 12 units on shelf.',
        corrected_qty: 12,
      })
    );
  });

  it('displays Pharmacy reports and exports CSV via FileSystem + Sharing', async () => {
    mockDashboardQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        kpis: {
          inventoryValue: 500,
          fulfilledRevenue: 150,
          freshCompliancePct: 90,
          lowStockCount: 1,
          expiryAlertCount: 2,
        },
        analytics: {
          categoryValuation: [{ category: 'Cardiology', units: 20, value: 300 }],
          freshnessDistribution: [],
        },
      },
      refetch: jest.fn(),
    });
    const exportMut = jest.fn().mockResolvedValueOnce('brand_name,price\nLipiGuard,15');
    mockExportReportMut.mockReturnValue({ isPending: false, mutateAsync: exportMut });
    mockIsAvailableAsync.mockResolvedValueOnce(true);

    await render(
      <PharmacyBranchProvider>
        <PharmacyReportsScreen />
      </PharmacyBranchProvider>
    );

    expect(screen.getByText('$500.00')).toBeTruthy();
    await fireEvent.press(screen.getByText('Download & Share Report'));

    await waitFor(() =>
      expect(exportMut).toHaveBeenCalledWith({
        branchId: 'phm_1',
        type: 'inventory',
        format: 'csv',
      })
    );
    expect(mockWriteAsStringAsync).toHaveBeenCalled();
    expect(mockShareAsync).toHaveBeenCalled();
  });

  it('handles Pharmacy notifications, unread count, mark read, and navigation', async () => {
    const markRead = jest.fn().mockResolvedValueOnce({ ok: true });
    const markAll = jest.fn().mockResolvedValueOnce({ ok: true });
    mockMarkReadMut.mockReturnValue({ mutateAsync: markRead });
    mockMarkAllMut.mockReturnValue({ isPending: false, mutateAsync: markAll });
    mockNotificationsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [
        {
          id: 'ntf_p1',
          title: 'New Reservation MN-100001',
          message: 'Maya Patel reserved 2x LipiGuard',
          type: 'info',
          is_read: 0,
          created_at: new Date().toISOString(),
        },
      ],
      refetch: jest.fn(),
    });

    await render(<PharmacyNotificationsScreen />);
    expect(screen.getByText('1 unread')).toBeTruthy();
    await fireEvent.press(screen.getByText('New Reservation MN-100001'));
    expect(markRead).toHaveBeenCalledWith('ntf_p1');
    expect(mockPush).toHaveBeenCalledWith('/(pharmacy)/reservations');
    await fireEvent.press(screen.getByText('Mark All Read'));
    expect(markAll).toHaveBeenCalled();
  });
});
