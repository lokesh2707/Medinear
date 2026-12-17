import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Package,
  ShieldCheck,
  QrCode,
  AlertTriangle,
  BarChart3,
  Download,
  Plus,
  CheckCircle2,
  ArrowLeftRight,
  Layers,
  Clock,
  MessageSquareWarning,
  Settings,
  LayoutDashboard,
  BookOpen,
  History,
  ArrowRight,
  Pencil,
  Trash2,
  Bell,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  apiRequest,
  downloadAuthenticatedReport,
  formatCountdown,
  formatRelativeTime,
} from '../lib/api';
import type { StructuredAddressFields, UserProfile } from '../types';
import {
  AddressLocationPicker,
  type ConfirmedLocationValue,
} from './AddressLocationPicker';
import { isValidCoordinate } from './LeafletMapCore';
import { PortalTabBar } from './PortalTabBar';

interface PharmacyPortalProps {
  user: UserProfile | null;
  onRequestAuth: (role: 'customer' | 'pharmacy' | 'admin') => void;
}

type PharmacyTab =
  | 'dashboard'
  | 'medicines'
  | 'inventory'
  | 'stockproof'
  | 'reservations'
  | 'batches'
  | 'movements'
  | 'disputes'
  | 'branches'
  | 'analytics'
  | 'notifications'
  | 'profile';

export function PharmacyPortal({ user, onRequestAuth }: PharmacyPortalProps) {
  const [activeTab, setActiveTab] = useState<PharmacyTab>('dashboard');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedReservationId, setSelectedReservationId] = useState<string | null>(null);
  const [reservationDetail, setReservationDetail] = useState<any>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [catalogueQuery, setCatalogueQuery] = useState('');

  // Add Inventory Form
  const [addInv, setAddInv] = useState({
    medicine_id: '',
    price: '',
    quantity: '25',
    batch_number: 'BCH-2026-NEW',
    expiry_date: '2027-08-30',
  });

  // Catalogue Approval Submissions (Pharmacy -> Super Admin)
  const [catReqForm, setCatReqForm] = useState({
    id: '',
    name: '',
    description: '',
  });
  const [medReqForm, setMedReqForm] = useState({
    id: '',
    brand_name: '',
    molecule_name: '',
    categoryKey: '',
    strength: '',
    dosage_form: 'Tablet',
    pack_size: '10 Tablets',
    mrp: '',
    barcode: '',
    manufacturer: '',
    rx_required: false,
    description: '',
  });

  // Add Batch Form
  const [addBatch, setAddBatch] = useState({
    inventory_id: '',
    batch_number: '',
    manufacture_date: new Date().toISOString().slice(0, 10),
    expiry_date: '2027-06-30',
    quantity: '20',
  });

  // QR Verification Input
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Multi-Branch Add & Transfer forms
  const [newBranch, setNewBranch] = useState({
    branch_name: '',
    license_number: '',
    phone: '',
    hours: '08:00 AM - 09:00 PM',
    is_24_7: false,
  });
  const [newBranchAddress, setNewBranchAddress] = useState<StructuredAddressFields>({
    country: '',
    state: '',
    city: '',
    area: '',
    street: '',
    pin_code: '',
  });
  const [newBranchLocation, setNewBranchLocation] = useState<ConfirmedLocationValue>({
    lat: null,
    lng: null,
    resolved_address: '',
    confirmed: false,
  });
  const [transferForm, setTransferForm] = useState({
    to_branch_id: '',
    medicine_id: '',
    quantity: '5',
  });

  // Dispute Response state
  const [respondingDisputeId, setRespondingDisputeId] = useState<string | null>(null);
  const [disputeResponseText, setDisputeResponseText] = useState('');
  const [disputeCorrectedQty, setDisputeCorrectedQty] = useState('');

  // Branch Profile edit state
  const [branchProfile, setBranchProfile] = useState({
    branch_name: '',
    phone: '',
    hours: '',
    is_24_7: false,
  });
  const [branchProfileAddress, setBranchProfileAddress] = useState<StructuredAddressFields>({
    country: '',
    state: '',
    city: '',
    area: '',
    street: '',
    pin_code: '',
  });
  const [branchProfileLocation, setBranchProfileLocation] = useState<ConfirmedLocationValue>({
    lat: null,
    lng: null,
    resolved_address: '',
    confirmed: false,
  });

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadDashboard = useCallback(async () => {
    if (!user || user.role !== 'pharmacy') return;
    setLoading(true);
    try {
      const qs = selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : '';
      const data = await apiRequest(`/api/pharmacy/dashboard${qs}`);
      setDashboard(data);
      if (data.activeBranch) {
        if (!selectedBranchId) setSelectedBranchId(data.activeBranch.id);
        setBranchProfile({
          branch_name: data.activeBranch.branch_name || '',
          phone: data.activeBranch.phone || '',
          hours: data.activeBranch.hours || '',
          is_24_7: Boolean(data.activeBranch.is_24_7),
        });
        setBranchProfileAddress({
          country: data.activeBranch.country || '',
          state: data.activeBranch.state || '',
          city: data.activeBranch.city || '',
          area: data.activeBranch.area || data.activeBranch.neighborhood || '',
          street: data.activeBranch.address || '',
          pin_code: data.activeBranch.pin_code || '',
        });
        const hasCoords = isValidCoordinate(data.activeBranch.lat, data.activeBranch.lng);
        setBranchProfileLocation({
          lat: hasCoords ? data.activeBranch.lat : null,
          lng: hasCoords ? data.activeBranch.lng : null,
          resolved_address: data.activeBranch.resolved_address || data.activeBranch.address || '',
          confirmed: hasCoords,
        });
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load pharmacy console.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedBranchId]);

  const loadMovements = useCallback(async (branchId: string) => {
    try {
      const res = await apiRequest(`/api/pharmacy/movements?branchId=${encodeURIComponent(branchId)}&limit=60`);
      setMovements(res.movements || []);
    } catch {
      setMovements([]);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const loadNotifications = useCallback(async () => {
    if (!user || user.role !== 'pharmacy') return;
    try {
      const res = await apiRequest('/api/auth/notifications');
      setNotifications(res.notifications || []);
    } catch {
      /* keep existing */
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'movements' && selectedBranchId) {
      void loadMovements(selectedBranchId);
    }
  }, [activeTab, selectedBranchId, loadMovements]);

  useEffect(() => {
    if (user?.role === 'pharmacy') void loadNotifications();
  }, [user, loadNotifications]);

  useEffect(() => {
    if (activeTab === 'notifications') void loadNotifications();
  }, [activeTab, loadNotifications]);

  if (!user || user.role !== 'pharmacy') {
    return (
      <div className="mn-panel p-10 max-w-xl mx-auto text-center space-y-4">
        <Building2 className="w-9 h-9 text-[#0f766e] mx-auto" strokeWidth={1.5} />
        <h2 className="text-xl font-medium text-[#111827]">Pharmacy operations</h2>
        <p className="text-sm text-[#4b5565] leading-relaxed">
          Manage inventory, confirm StockProof counts, verify QR pickups, track batch expiry, resolve disputes, and coordinate multi-branch pharmacies.
        </p>
        <button
          type="button"
          onClick={() => onRequestAuth('pharmacy')}
          className="h-11 px-5 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] rounded-[10px]"
        >
          Sign in or register pharmacy
        </button>
      </div>
    );
  }

  if (loading && !dashboard) {
    return (
      <div className="mn-panel p-8 text-sm text-[#6b7487]">
        Loading pharmacy operations…
      </div>
    );
  }

  if (!dashboard?.activeBranch) {
    return (
      <div className="mn-panel p-8 text-sm text-[#4b5565]">
        No pharmacy branches linked to this account yet.
      </div>
    );
  }

  const branch = dashboard.activeBranch;
  const kpis = dashboard.kpis;
  const otherBranches = (dashboard.branches || []).filter((b: any) => b.id !== branch.id);

  const handleConfirmSingle = async (inventoryId: string, currentQty: number) => {
    try {
      await apiRequest(`/api/pharmacy/inventory/${inventoryId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ confirmed_qty: currentQty }),
      });
      showToast('success', 'StockProof timestamp refreshed and reliability score recalculated.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Confirmation failed.');
    }
  };

  const handleBulkConfirm = async () => {
    try {
      const res = await apiRequest('/api/pharmacy/inventory/bulk-confirm', {
        method: 'POST',
        body: JSON.stringify({ pharmacy_id: branch.id }),
      });
      showToast('success', `Bulk verified ${res.confirmedCount} SKUs via StockProof.`);
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Bulk confirmation failed.');
    }
  };

  const handleAdjustStock = async (inv: any, delta: number) => {
    const nextQty = Math.max(inv.locked_qty, inv.total_qty + delta);
    try {
      await apiRequest(`/api/pharmacy/inventory/${inv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          total_qty: nextQty,
          notes: delta > 0 ? `Restocked +${delta} units` : `Adjusted ${delta} units`,
        }),
      });
      showToast('success', `Updated ${inv.brand_name} stock to ${nextQty} units.`);
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Stock adjustment failed.');
    }
  };

  const handleSavePrice = async (inv: any) => {
    const price = Number(editPrice);
    if (!Number.isFinite(price) || price <= 0) {
      showToast('error', 'Enter a valid selling price.');
      return;
    }
    try {
      await apiRequest(`/api/pharmacy/inventory/${inv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ price, notes: `Price updated to $${price.toFixed(2)}` }),
      });
      setEditingInvId(null);
      showToast('success', `Updated price for ${inv.brand_name}.`);
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Price update failed.');
    }
  };

  const handleRemoveSku = async (inv: any) => {
    if (!window.confirm(`Remove ${inv.brand_name} from this branch catalogue?`)) return;
    try {
      await apiRequest(`/api/pharmacy/inventory/${inv.id}`, { method: 'DELETE' });
      showToast('success', `${inv.brand_name} removed from branch catalogue.`);
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not remove SKU.');
    }
  };

  const openReservationDetail = async (id: string) => {
    setSelectedReservationId(id);
    setActiveTab('reservations');
    try {
      const res = await apiRequest(`/api/pharmacy/reservations/${id}`);
      setReservationDetail(res.reservation);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not load reservation details.');
      const fallback = dashboard?.reservations?.find((r: any) => r.id === id);
      setReservationDetail(fallback || null);
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pharmacy/inventory', {
        method: 'POST',
        body: JSON.stringify({
          pharmacy_id: branch.id,
          medicine_id: addInv.medicine_id,
          price: Number(addInv.price),
          quantity: Number(addInv.quantity),
          batch_number: addInv.batch_number,
          expiry_date: addInv.expiry_date,
        }),
      });
      setAddInv({ ...addInv, medicine_id: '', price: '' });
      showToast('success', 'Medicine onboarded to branch inventory with initial StockProof confirmation.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not add medicine.');
    }
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrResult(null);
    try {
      const res = await apiRequest('/api/pharmacy/reservations/verify-qr', {
        method: 'POST',
        body: JSON.stringify({ code: qrInput }),
      });
      setQrResult(res.reservation);
      setQrInput('');
      showToast('success', `Pickup ${res.reservation.code} verified and fulfilled`);
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'QR verification failed.');
    }
  };

  const handleQuarantineBatch = async (batchId: string) => {
    try {
      await apiRequest(`/api/pharmacy/batches/${batchId}/quarantine`, { method: 'PATCH' });
      showToast('success', 'Batch quarantined and deducted from active shelf count.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Quarantine failed.');
    }
  };

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pharmacy/batches', {
        method: 'POST',
        body: JSON.stringify({
          ...addBatch,
          quantity: Number(addBatch.quantity),
        }),
      });
      setAddBatch({ ...addBatch, batch_number: '' });
      showToast('success', 'New batch logged and active inventory synced.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to log batch.');
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !newBranchLocation.confirmed ||
      !isValidCoordinate(newBranchLocation.lat, newBranchLocation.lng)
    ) {
      showToast(
        'error',
        'Please locate and confirm the new branch address on the map before submitting.'
      );
      return;
    }

    try {
      await apiRequest('/api/pharmacy/branches', {
        method: 'POST',
        body: JSON.stringify({
          ...newBranch,
          parent_org_name: branch.parent_org_name,
          address: newBranchAddress.street.trim(),
          area: newBranchAddress.area.trim(),
          neighborhood: newBranchAddress.area.trim() || newBranchAddress.city.trim(),
          city: newBranchAddress.city.trim(),
          state: newBranchAddress.state.trim(),
          country: newBranchAddress.country.trim(),
          pin_code: newBranchAddress.pin_code.trim(),
          resolved_address: newBranchLocation.resolved_address,
          lat: newBranchLocation.lat,
          lng: newBranchLocation.lng,
        }),
      });
      setNewBranch({
        branch_name: '',
        license_number: '',
        phone: '',
        hours: '08:00 AM - 09:00 PM',
        is_24_7: false,
      });
      setNewBranchAddress({
        country: '',
        state: '',
        city: '',
        area: '',
        street: '',
        pin_code: '',
      });
      setNewBranchLocation({
        lat: null,
        lng: null,
        resolved_address: '',
        confirmed: false,
      });
      showToast('success', 'New branch submitted with verified coordinates for approval.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to add branch.');
    }
  };

  const handleBranchTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/pharmacy/branches/transfer', {
        method: 'POST',
        body: JSON.stringify({
          from_branch_id: branch.id,
          to_branch_id: transferForm.to_branch_id,
          medicine_id: transferForm.medicine_id,
          quantity: Number(transferForm.quantity),
        }),
      });
      showToast('success', 'Stock rebalanced across branches and StockProof updated.');
      void loadDashboard();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Transfer failed.');
    }
  };

  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  const pharmacyTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'medicines', label: 'Medicine Management', icon: BookOpen },
    { id: 'inventory', label: 'Inventory', icon: Package },
    {
      id: 'batches',
      label: 'Batches',
      icon: AlertTriangle,
      count: kpis.expiryAlertCount || null,
      attention: kpis.expiryAlertCount > 0,
    },
    { id: 'movements', label: 'Stock Movements', icon: History },
    { id: 'stockproof', label: 'Stock Verification', icon: ShieldCheck },
    {
      id: 'reservations',
      label: 'Reservations',
      icon: QrCode,
      count: kpis.activeReservations || null,
    },
    {
      id: 'disputes',
      label: 'Disputes',
      icon: MessageSquareWarning,
      count: dashboard.disputes.length || null,
      attention: dashboard.disputes.length > 0,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      count: unreadNotifs || null,
      attention: unreadNotifs > 0,
    },
    {
      id: 'branches',
      label: 'Branches',
      icon: Layers,
      count: dashboard.branches.length || null,
    },
    { id: 'analytics', label: 'Reports', icon: BarChart3 },
    { id: 'profile', label: 'Pharmacy Profile', icon: Settings },
  ] as const;

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`mn-toast fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 sm:max-w-md z-50 px-4 py-3 rounded-[10px] border text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-[#111827] text-white border-transparent'
              : 'bg-white text-[#dc2626] border-[rgba(17,24,39,0.08)]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Pharmacy Organization & Multi-Branch Switcher Header */}
      <div className="mn-panel p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="mn-verified-mark mb-1">
              {branch.verification_status === 'verified'
                ? 'Verified pharmacy'
                : branch.verification_status === 'pending'
                ? 'Pending verification'
                : branch.verification_status}
            </div>
            <div className="text-xs text-[#6b7487] flex flex-wrap items-center gap-2">
              <span>{branch.parent_org_name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">License {branch.license_number}</span>
            </div>
            <h1 className="text-2xl font-medium text-[#111827]">{branch.branch_name}</h1>
            <p className="text-xs text-[#6b7487]">
              {branch.address} ({branch.neighborhood}) · {branch.hours} · Reliability{' '}
              <span className="font-mono font-medium text-[#0f766e]">{branch.reliability_score}/100</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dashboard.branches.length > 1 && (
              <select
                value={branch.id}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="h-9 px-3 text-xs font-medium border border-[rgba(17,24,39,0.12)] rounded-[8px] bg-white text-[#111827]"
                aria-label="Switch active pharmacy branch"
              >
                {dashboard.branches.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.branch_name} ({b.verification_status})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void handleBulkConfirm()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] rounded-[8px] whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
              Bulk Confirm StockProof
            </button>
          </div>
        </div>

        {/* 5 KPI Operational Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 border-t border-[rgba(17,24,39,0.08)]">
          <div>
            <div className="text-xs text-[#6b7487]">StockProof Freshness</div>
            <div className="text-xl font-medium font-mono tabular-nums text-[#0f766e] mt-0.5">
              {kpis.freshCompliancePct}%
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6b7487]">Total / Locked Units</div>
            <div className="text-xl font-medium font-mono tabular-nums text-[#111827] mt-0.5">
              {kpis.totalUnits}{' '}
              <span className="text-xs font-normal text-[#6b7487]">/ {kpis.lockedUnits} locked</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6b7487]">Active Reservations</div>
            <div className="text-xl font-medium font-mono tabular-nums text-[#111827] mt-0.5">
              {kpis.activeReservations}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6b7487]">Low Stock Alerts</div>
            <div
              className={`text-xl font-medium font-mono tabular-nums mt-0.5 ${
                kpis.lowStockCount > 0 ? 'text-amber-700' : 'text-[#111827]'
              }`}
            >
              {kpis.lowStockCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#6b7487]">Expiry Alerts</div>
            <div
              className={`text-xl font-medium font-mono tabular-nums mt-0.5 ${
                kpis.expiryAlertCount > 0 ? 'text-[#dc2626]' : 'text-[#111827]'
              }`}
            >
              {kpis.expiryAlertCount}
            </div>
          </div>
        </div>
      </div>

      <PortalTabBar
        tabs={pharmacyTabs}
        activeId={activeTab}
        onChange={(id) => {
          setActiveTab(id as PharmacyTab);
          if (id !== 'reservations') {
            setSelectedReservationId(null);
            setReservationDetail(null);
          }
        }}
      />

      {/* Pharmacy Dashboard hub */}
      {activeTab === 'dashboard' && (
        <section className="space-y-6">
          <div className="mn-panel p-6 sm:p-8 space-y-2">
            <div className="mn-verified-mark">Pharmacy operations</div>
            <h2 className="text-2xl font-medium text-[#111827] tracking-tight">
              {branch.parent_org_name} — {branch.branch_name}
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Medicines, inventory, batches, stock verification, reservations, disputes, and reports
            </p>
            <div className="text-xs font-mono tabular-nums text-slate-500 pt-1">
              Fulfilled revenue ${Number(kpis.fulfilledRevenue || 0).toFixed(2)} · Fresh compliance {kpis.freshCompliancePct}%
            </div>
            {branch.verification_status !== 'verified' && (
              <div className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-[10px] px-3.5 py-2.5">
                This branch is <span className="font-medium">{branch.verification_status}</span>. Customers
                cannot see or reserve your stock until a Super Admin marks it verified at{' '}
                <span className="font-mono">/admin</span>.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                { title: 'Pharmacy Profile', desc: 'Update branch address, hours, and contact details.', icon: Settings, tab: 'profile' as PharmacyTab },
                { title: 'Medicine Management', desc: 'Add, edit price, and manage the branch catalogue.', icon: BookOpen, tab: 'medicines' as PharmacyTab },
                { title: 'Inventory Management', desc: 'Adjust stock levels and review low-stock alerts.', icon: Package, tab: 'inventory' as PharmacyTab },
                { title: 'Manage Batches', desc: 'Receive batches and monitor expiry risk.', icon: AlertTriangle, tab: 'batches' as PharmacyTab },
                { title: 'Stock Movements', desc: 'Audit stock adjustments, verification, and pickups.', icon: History, tab: 'movements' as PharmacyTab },
                { title: 'Stock Verification', desc: 'Confirm shelf counts with StockProof timestamps.', icon: ShieldCheck, tab: 'stockproof' as PharmacyTab },
                { title: 'Customer Reservations', desc: 'Reservation list, details, and pickup verification.', icon: QrCode, tab: 'reservations' as PharmacyTab },
                { title: 'Stock Disputes', desc: 'Respond to customer stock discrepancy reports.', icon: MessageSquareWarning, tab: 'disputes' as PharmacyTab },
                { title: 'Reports', desc: 'Analytics charts and CSV/JSON exports.', icon: BarChart3, tab: 'analytics' as PharmacyTab },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setActiveTab(card.tab)}
                  className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-teal-500 hover:shadow-sm transition-all space-y-3"
                >
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-teal-50 text-teal-700">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-base font-semibold text-slate-900">{card.title}</div>
                    <p className="text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Medicine Management: catalogue + add + edit */}
      {activeTab === 'medicines' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Manage Catalogue</h2>
                <p className="text-xs text-slate-500">Branch SKUs onboarded from the platform medicine master.</p>
              </div>
              <input
                type="text"
                value={catalogueQuery}
                onChange={(e) => setCatalogueQuery(e.target.value)}
                placeholder="Search brand, molecule, barcode..."
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg w-full sm:w-72"
              />
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4 text-right">Price / MRP</th>
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {dashboard.inventory
                    .filter((inv: any) => {
                      if (!catalogueQuery.trim()) return true;
                      const q = catalogueQuery.trim().toLowerCase();
                      return (
                        String(inv.brand_name).toLowerCase().includes(q) ||
                        String(inv.molecule_name).toLowerCase().includes(q) ||
                        String(inv.barcode).toLowerCase().includes(q)
                      );
                    })
                    .map((inv: any) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{inv.brand_name}</div>
                          <div className="text-xs text-slate-500">
                            {inv.molecule_name} · {inv.strength} · <span className="font-mono">{inv.barcode}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {editingInvId === inv.id ? (
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <input
                                type="number"
                                step="0.01"
                                value={editPrice}
                                onChange={(e) => setEditPrice(e.target.value)}
                                className="w-24 px-2 py-1 text-xs border border-slate-300 rounded"
                              />
                              <button type="button" onClick={() => void handleSavePrice(inv)} className="px-2 py-1 text-xs font-semibold text-white bg-teal-600 rounded">
                                Save
                              </button>
                              <button type="button" onClick={() => setEditingInvId(null)} className="px-2 py-1 text-xs border border-slate-200 rounded">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="font-semibold text-slate-900">${Number(inv.price).toFixed(2)}</div>
                              <div className="text-xs text-slate-400">MRP ${Number(inv.mrp).toFixed(2)}</div>
                            </>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <div className="font-semibold">{inv.available_qty} unlocked</div>
                          <div className="text-xs text-slate-500">{inv.locked_qty} locked</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInvId(inv.id);
                                setEditPrice(String(inv.price));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveSku(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleAddInventory} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-semibold text-slate-900">Add Medicine from Master Catalog</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <select
                required
                value={addInv.medicine_id}
                onChange={(e) => {
                  const chosen = dashboard.masterCatalog.find((m: any) => m.id === e.target.value);
                  setAddInv({
                    ...addInv,
                    medicine_id: e.target.value,
                    price: chosen ? String(Number((chosen.mrp * 0.92).toFixed(2))) : '',
                  });
                }}
                className="md:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select medicine...</option>
                {dashboard.masterCatalog.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.brand_name} ({m.strength}) — MRP ${m.mrp}
                  </option>
                ))}
              </select>
              <input type="number" step="0.01" required placeholder="Selling Price ($)" value={addInv.price} onChange={(e) => setAddInv({ ...addInv, price: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
              <input type="number" required placeholder="Initial Qty" value={addInv.quantity} onChange={(e) => setAddInv({ ...addInv, quantity: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
              <input type="text" required placeholder="Batch #" value={addInv.batch_number} onChange={(e) => setAddInv({ ...addInv, batch_number: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
              <input type="date" required value={addInv.expiry_date} onChange={(e) => setAddInv({ ...addInv, expiry_date: e.target.value })} className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg">
              Add Medicine to Branch
            </button>
          </form>

          {/* Decentralized Catalogue Submission & Approval Workflow */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {catReqForm.id ? 'Edit & Resubmit Category' : '1. Submit New Medicine Category'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create a new category (e.g. Safety &amp; First Aid) for Super Admin approval.
                </p>
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Category Name (e.g. Analgesics & Fever)"
                  value={catReqForm.name}
                  onChange={(e) => setCatReqForm({ ...catReqForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Short description (optional)"
                  value={catReqForm.description}
                  onChange={(e) => setCatReqForm({ ...catReqForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (catReqForm.id) {
                        await apiRequest(`/api/pharmacy/category-requests/${catReqForm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            name: catReqForm.name,
                            description: catReqForm.description,
                            status: 'in_review',
                          }),
                        });
                        showToast('success', 'Category resubmitted for Super Admin approval.');
                      } else {
                        await apiRequest('/api/pharmacy/category-requests', {
                          method: 'POST',
                          body: JSON.stringify({
                            pharmacy_id: selectedBranchId,
                            name: catReqForm.name,
                            description: catReqForm.description,
                            status: 'in_review',
                          }),
                        });
                        showToast('success', 'Category submitted for Super Admin approval.');
                      }
                      setCatReqForm({ id: '', name: '', description: '' });
                      void loadDashboard();
                    } catch (err) {
                      showToast('error', err instanceof Error ? err.message : 'Failed to submit category.');
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                >
                  {catReqForm.id ? 'Resubmit for Approval' : 'Submit for Approval'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (catReqForm.id) {
                        await apiRequest(`/api/pharmacy/category-requests/${catReqForm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            name: catReqForm.name,
                            description: catReqForm.description,
                            status: 'draft',
                          }),
                        });
                      } else {
                        await apiRequest('/api/pharmacy/category-requests', {
                          method: 'POST',
                          body: JSON.stringify({
                            pharmacy_id: selectedBranchId,
                            name: catReqForm.name,
                            description: catReqForm.description,
                            status: 'draft',
                          }),
                        });
                      }
                      setCatReqForm({ id: '', name: '', description: '' });
                      showToast('success', 'Category saved as draft.');
                      void loadDashboard();
                    } catch (err) {
                      showToast('error', err instanceof Error ? err.message : 'Failed to save draft.');
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Save Draft
                </button>
                {catReqForm.id && (
                  <button
                    type="button"
                    onClick={() => setCatReqForm({ id: '', name: '', description: '' })}
                    className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {medReqForm.id ? 'Edit & Resubmit Medicine' : '2. Submit New Medicine for Approval'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Once Super Admin approves it, it appears in the Master Catalog above for your branch.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Brand Name (e.g. Dolo 650)"
                  value={medReqForm.brand_name}
                  onChange={(e) => setMedReqForm({ ...medReqForm, brand_name: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Generic Molecule (e.g. Paracetamol)"
                  value={medReqForm.molecule_name}
                  onChange={(e) => setMedReqForm({ ...medReqForm, molecule_name: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={medReqForm.categoryKey}
                  onChange={(e) => setMedReqForm({ ...medReqForm, categoryKey: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select live or submitted category...</option>
                  {(dashboard.categories || []).map((c: any) => (
                    <option key={c.id} value={`cat:${c.id}`}>
                      [Live] {c.name}
                    </option>
                  ))}
                  {(dashboard.categoryRequests || [])
                    .filter((cr: any) => cr.status !== 'rejected' && cr.status !== 'approved')
                    .map((cr: any) => (
                      <option key={cr.id} value={`creq:${cr.id}`}>
                        [Submitted: {cr.status}] {cr.name}
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  placeholder="Strength (e.g. 650 mg)"
                  value={medReqForm.strength}
                  onChange={(e) => setMedReqForm({ ...medReqForm, strength: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Dosage Form (e.g. Tablet)"
                  value={medReqForm.dosage_form}
                  onChange={(e) => setMedReqForm({ ...medReqForm, dosage_form: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Pack Size (e.g. 15 Tablets)"
                  value={medReqForm.pack_size}
                  onChange={(e) => setMedReqForm({ ...medReqForm, pack_size: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="MRP ($)"
                  value={medReqForm.mrp}
                  onChange={(e) => setMedReqForm({ ...medReqForm, mrp: e.target.value })}
                  className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Barcode / SKU (e.g. 8901058000012)"
                  value={medReqForm.barcode}
                  onChange={(e) => setMedReqForm({ ...medReqForm, barcode: e.target.value })}
                  className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Manufacturer (e.g. Micro Labs)"
                  value={medReqForm.manufacturer}
                  onChange={(e) => setMedReqForm({ ...medReqForm, manufacturer: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={medReqForm.rx_required}
                  onChange={(e) => setMedReqForm({ ...medReqForm, rx_required: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600"
                />
                Prescription Required (Rx)
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const isReqCat = medReqForm.categoryKey.startsWith('creq:');
                      const payload = {
                        pharmacy_id: selectedBranchId,
                        brand_name: medReqForm.brand_name,
                        molecule_name: medReqForm.molecule_name,
                        category_id: medReqForm.categoryKey.startsWith('cat:')
                          ? medReqForm.categoryKey.slice(4)
                          : '',
                        category_request_id: isReqCat ? medReqForm.categoryKey.slice(5) : '',
                        strength: medReqForm.strength,
                        dosage_form: medReqForm.dosage_form,
                        pack_size: medReqForm.pack_size,
                        mrp: Number(medReqForm.mrp),
                        barcode: medReqForm.barcode,
                        manufacturer: medReqForm.manufacturer,
                        rx_required: medReqForm.rx_required,
                        description: medReqForm.description,
                        status: 'in_review',
                      };
                      if (medReqForm.id) {
                        await apiRequest(`/api/pharmacy/medicine-requests/${medReqForm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify(payload),
                        });
                        showToast('success', 'Medicine resubmitted for Super Admin approval.');
                      } else {
                        await apiRequest('/api/pharmacy/medicine-requests', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        showToast('success', 'Medicine submitted for Super Admin approval.');
                      }
                      setMedReqForm({
                        id: '',
                        brand_name: '',
                        molecule_name: '',
                        categoryKey: '',
                        strength: '',
                        dosage_form: 'Tablet',
                        pack_size: '10 Tablets',
                        mrp: '',
                        barcode: '',
                        manufacturer: '',
                        rx_required: false,
                        description: '',
                      });
                      void loadDashboard();
                    } catch (err) {
                      showToast('error', err instanceof Error ? err.message : 'Failed to submit medicine.');
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                >
                  {medReqForm.id ? 'Resubmit for Approval' : 'Submit Medicine for Approval'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const isReqCat = medReqForm.categoryKey.startsWith('creq:');
                      const payload = {
                        pharmacy_id: selectedBranchId,
                        brand_name: medReqForm.brand_name,
                        molecule_name: medReqForm.molecule_name,
                        category_id: medReqForm.categoryKey.startsWith('cat:')
                          ? medReqForm.categoryKey.slice(4)
                          : '',
                        category_request_id: isReqCat ? medReqForm.categoryKey.slice(5) : '',
                        strength: medReqForm.strength,
                        dosage_form: medReqForm.dosage_form,
                        pack_size: medReqForm.pack_size,
                        mrp: Number(medReqForm.mrp),
                        barcode: medReqForm.barcode,
                        manufacturer: medReqForm.manufacturer,
                        rx_required: medReqForm.rx_required,
                        description: medReqForm.description,
                        status: 'draft',
                      };
                      if (medReqForm.id) {
                        await apiRequest(`/api/pharmacy/medicine-requests/${medReqForm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify(payload),
                        });
                      } else {
                        await apiRequest('/api/pharmacy/medicine-requests', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                      }
                      setMedReqForm({
                        id: '',
                        brand_name: '',
                        molecule_name: '',
                        categoryKey: '',
                        strength: '',
                        dosage_form: 'Tablet',
                        pack_size: '10 Tablets',
                        mrp: '',
                        barcode: '',
                        manufacturer: '',
                        rx_required: false,
                        description: '',
                      });
                      showToast('success', 'Medicine saved as draft.');
                      void loadDashboard();
                    } catch (err) {
                      showToast('error', err instanceof Error ? err.message : 'Failed to save draft.');
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Save Draft
                </button>
                {medReqForm.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setMedReqForm({
                        id: '',
                        brand_name: '',
                        molecule_name: '',
                        categoryKey: '',
                        strength: '',
                        dosage_form: 'Tablet',
                        pack_size: '10 Tablets',
                        mrp: '',
                        barcode: '',
                        manufacturer: '',
                        rx_required: false,
                        description: '',
                      })
                    }
                    className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Submission Status Tracker */}
          {((dashboard.categoryRequests || []).length > 0 ||
            (dashboard.medicineRequests || []).length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Catalogue Submission Status ({(dashboard.categoryRequests || []).length} categories ·{' '}
                  {(dashboard.medicineRequests || []).length} medicines)
                </h3>
              </div>
              <div className="p-6 space-y-3">
                {(dashboard.categoryRequests || []).map((cr: any) => (
                  <div
                    key={cr.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">[Category] {cr.name}</span>
                      {cr.review_notes ? (
                        <div className="text-slate-600 mt-0.5">Reviewer note: {cr.review_notes}</div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                          cr.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : cr.status === 'in_review'
                            ? 'bg-amber-100 text-amber-800'
                            : cr.status === 'changes_requested'
                            ? 'bg-purple-100 text-purple-800'
                            : cr.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {cr.status.replace('_', ' ')}
                      </span>
                      {(cr.status === 'draft' || cr.status === 'changes_requested') && (
                        <button
                          type="button"
                          onClick={() =>
                            setCatReqForm({
                              id: cr.id,
                              name: cr.name,
                              description: cr.description || '',
                            })
                          }
                          className="px-2.5 py-1 text-xs font-medium text-teal-700 border border-teal-200 rounded hover:bg-teal-50"
                        >
                          Edit &amp; Resubmit
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {(dashboard.medicineRequests || []).map((mr: any) => (
                  <div
                    key={mr.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        [Medicine] {mr.brand_name} ({mr.strength} · {mr.dosage_form})
                      </span>
                      <div className="text-slate-500">
                        {mr.molecule_name} · {mr.category_name} · Barcode {mr.barcode} · MRP ${mr.mrp}
                      </div>
                      {mr.review_notes ? (
                        <div className="text-slate-700 mt-0.5">Reviewer note: {mr.review_notes}</div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                          mr.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : mr.status === 'in_review'
                            ? 'bg-amber-100 text-amber-800'
                            : mr.status === 'changes_requested'
                            ? 'bg-purple-100 text-purple-800'
                            : mr.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {mr.status.replace('_', ' ')}
                      </span>
                      {(mr.status === 'draft' || mr.status === 'changes_requested') && (
                        <button
                          type="button"
                          onClick={() =>
                            setMedReqForm({
                              id: mr.id,
                              brand_name: mr.brand_name,
                              molecule_name: mr.molecule_name,
                              categoryKey: mr.category_id
                                ? `cat:${mr.category_id}`
                                : mr.category_request_id
                                ? `creq:${mr.category_request_id}`
                                : '',
                              strength: mr.strength,
                              dosage_form: mr.dosage_form,
                              pack_size: mr.pack_size || '10 Tablets',
                              mrp: String(mr.mrp),
                              barcode: mr.barcode,
                              manufacturer: mr.manufacturer || '',
                              rx_required: Boolean(mr.rx_required),
                              description: mr.description || '',
                            })
                          }
                          className="px-2.5 py-1 text-xs font-medium text-teal-700 border border-teal-200 rounded hover:bg-teal-50"
                        >
                          Edit &amp; Resubmit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: INVENTORY & LOW STOCK ALERTS */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {dashboard.lowStockAlerts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <span className="font-semibold">Low Stock Alert:</span>{' '}
                  {dashboard.lowStockAlerts.map((a: any) => `${a.brand_name} (${a.available_qty} left)`).join(', ')} — below threshold ({dashboard.thresholds.lowStockThreshold} units).
                </span>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Branch Medicine Inventory ({dashboard.inventory.length} SKUs)
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Valuation: ${kpis.inventoryValue.toLocaleString()}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4 text-right">Price / MRP</th>
                    <th className="py-3 px-4 text-right">Available / Locked</th>
                    <th className="py-3 px-4">StockProof Freshness</th>
                    <th className="py-3 px-4 text-right">Quick Stock &amp; Verify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {dashboard.inventory.map((inv: any) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{inv.brand_name}</div>
                        <div className="text-xs text-slate-500">
                          {inv.molecule_name} · {inv.strength} ·{' '}
                          <span className="font-mono">{inv.barcode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">${Number(inv.price).toFixed(2)}</div>
                        <div className="text-xs text-slate-400">MRP ${Number(inv.mrp).toFixed(2)}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <div className={`font-semibold ${inv.is_low_stock ? 'text-amber-700' : 'text-slate-900'}`}>
                          {inv.available_qty} unlocked
                        </div>
                        <div className="text-xs text-slate-500">{inv.locked_qty} locked</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div
                          className={`font-semibold ${
                            inv.freshness.label === 'Fresh'
                              ? 'text-emerald-700'
                              : inv.freshness.label === 'Aging'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {inv.freshness.label} ({inv.freshness.score}%)
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {formatRelativeTime(inv.verified_at)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(inv, -5)}
                            className="px-2 py-1 text-xs font-mono border border-slate-200 rounded hover:bg-slate-100"
                          >
                            -5
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAdjustStock(inv, 10)}
                            className="px-2 py-1 text-xs font-mono border border-slate-200 rounded hover:bg-slate-100"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmSingle(inv.id, inv.total_qty)}
                            className="px-2.5 py-1 text-xs font-medium text-teal-700 border border-teal-200 rounded hover:bg-teal-50 whitespace-nowrap"
                          >
                            Verify Now
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingInvId(inv.id);
                              setEditPrice(String(inv.price));
                              setActiveTab('medicines');
                            }}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-50 whitespace-nowrap"
                          >
                            Edit Price
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
            <span>Need to onboard a new SKU or edit catalogue pricing? Use Medicine Management.</span>
            <button
              type="button"
              onClick={() => setActiveTab('medicines')}
              className="px-3 py-1.5 text-xs font-semibold text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50"
            >
              Open Medicine Management
            </button>
          </div>
        </div>
      )}

      {/* Stock Verification (StockProof) */}
      {activeTab === 'stockproof' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">StockProof Re-Verification Queue</h2>
                <p className="text-xs text-slate-500">
                  Items sorted by staleness — confirm shelf counts to maintain &ge;90 reliability score.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleBulkConfirm()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
              >
                Confirm All ({dashboard.inventory.length})
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {[...dashboard.inventory]
                .sort((a: any, b: any) => a.freshness.score - b.freshness.score)
                .map((inv: any) => (
                  <div key={inv.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{inv.brand_name}</div>
                      <div className="text-slate-500 font-mono">
                        {inv.freshness.label} ({inv.freshness.score}%) · Verified {formatRelativeTime(inv.verified_at)} · Qty {inv.total_qty}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleConfirmSingle(inv.id, inv.total_qty)}
                      className="px-3 py-1.5 font-medium text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50 whitespace-nowrap"
                    >
                      Confirm Count
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent StockProof Confirmation Log</h3>
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {(dashboard.confirmations || []).map((c: any) => (
                <div key={c.id} className="pb-3 border-b border-slate-100 last:border-0 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{c.brand_name}</span>
                    <span className="font-mono text-slate-500">{formatRelativeTime(c.confirmed_at)}</span>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    Confirmed <span className="font-mono font-medium">{c.confirmed_qty}</span> units by {c.confirmed_by}
                  </div>
                  <div className="text-[11px] text-slate-400">{c.notes}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RESERVATION LIST → DETAILS → PICKUP VERIFICATION */}
      {activeTab === 'reservations' && (
        <div className="space-y-6">
          {selectedReservationId && reservationDetail ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedReservationId(null);
                  setReservationDetail(null);
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                &larr; Back to Reservation List
              </button>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">Reservation Details</div>
                      <h2 className="text-xl font-bold text-slate-900">{reservationDetail.brand_name}</h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Code <span className="font-mono font-semibold">{reservationDetail.code}</span>
                        {' · '}
                        {reservationDetail.quantity} unit{reservationDetail.quantity > 1 ? 's' : ''}
                        {' · '}${Number(reservationDetail.total_price).toFixed(2)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 text-xs font-semibold uppercase tracking-wide rounded-md bg-teal-50 text-teal-700">
                      {reservationDetail.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {(
                      [
                        { label: 'Created', at: reservationDetail.created_at },
                        { label: 'Confirmed', at: reservationDetail.confirmed_at },
                        { label: 'Expires', at: reservationDetail.expires_at },
                        { label: 'Fulfilled', at: reservationDetail.fulfilled_at },
                      ] as const
                    ).map((step) => (
                      <div key={step.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="font-semibold text-slate-800">{step.label}</div>
                        <div className="font-mono tabular-nums text-slate-500 mt-1">
                          {step.at ? formatRelativeTime(step.at) : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-sm text-slate-700 space-y-1">
                    <div>
                      <span className="text-xs font-semibold uppercase text-slate-500">Customer</span>
                      <div>
                        {reservationDetail.customer_name} · {reservationDetail.customer_phone || 'No phone'}
                      </div>
                    </div>
                    {reservationDetail.notes && (
                      <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                        Notes: {reservationDetail.notes}
                      </div>
                    )}
                    {reservationDetail.prescription_image && (
                      <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold uppercase text-slate-500">
                            Customer Prescription
                          </span>
                          <a
                            href={reservationDetail.prescription_image}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-teal-700 hover:underline"
                          >
                            Open Full Image
                          </a>
                        </div>
                        <img
                          src={reservationDetail.prescription_image}
                          alt="Customer prescription"
                          className="w-full max-h-64 object-contain rounded border border-slate-200 bg-white"
                        />
                      </div>
                    )}
                    <div className="text-[11px] font-mono break-all text-slate-500">
                      QR: {reservationDetail.qr_token}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(reservationDetail.status === 'pending' || reservationDetail.status === 'confirmed') && (
                      <>
                        {reservationDetail.status === 'pending' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/pharmacy/reservations/${reservationDetail.id}/confirm`, {
                                method: 'POST',
                              });
                              showToast('success', `Confirmed ${reservationDetail.code} ready for pickup.`);
                              void openReservationDetail(reservationDetail.id);
                              void loadDashboard();
                            }}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                          >
                            Confirm Ready
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setQrInput(reservationDetail.qr_token || reservationDetail.code)
                          }
                          className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          Load for Pickup Verification
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const code =
                                reservationDetail.qr_token || reservationDetail.code;
                              const res = await apiRequest(
                                '/api/pharmacy/reservations/verify-qr',
                                {
                                  method: 'POST',
                                  body: JSON.stringify({ code }),
                                }
                              );
                              setQrResult(res.reservation);
                              showToast(
                                'success',
                                `Pickup ${res.reservation.code} verified and fulfilled`
                              );
                              void openReservationDetail(reservationDetail.id);
                              void loadDashboard();
                            } catch (err) {
                              showToast(
                                'error',
                                err instanceof Error ? err.message : 'QR verification failed.'
                              );
                            }
                          }}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-black rounded-lg"
                        >
                          Fulfill Pickup Now
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/pharmacy/reservations/${reservationDetail.id}/cancel`, {
                              method: 'POST',
                            });
                            showToast('success', `Cancelled ${reservationDetail.code}.`);
                            setSelectedReservationId(null);
                            setReservationDetail(null);
                            void loadDashboard();
                          }}
                          className="px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                        >
                          Release Hold
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">Pickup Verification</h3>
                  <p className="text-xs text-slate-500">
                    Enter or load the customer QR / pickup code, then fulfill at the counter.
                  </p>
                  <form onSubmit={handleVerifyQr} className="space-y-3">
                    <input
                      type="text"
                      required
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="QR token or MN-######"
                      className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="submit"
                      className="w-full px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                    >
                      Verify &amp; Fulfill Pickup
                    </button>
                  </form>
                  {qrResult && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                      Fulfilled {qrResult.code}: {qrResult.quantity}x {qrResult.brand_name}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-teal-600" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Pickup Verification</h2>
                    <p className="text-xs text-slate-500">
                      Scan or enter the customer QR token or pickup code to fulfill locked stock.
                    </p>
                  </div>
                </div>
                <form onSubmit={handleVerifyQr} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    required
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="Paste QR token (MEDINEAR:QR:...) or pickup code (MN-849201)"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                  >
                    Verify &amp; Fulfill Pickup
                  </button>
                </form>
                {qrResult && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Verified &amp; Fulfilled <span className="font-mono font-bold">{qrResult.code}</span>: {qrResult.quantity}x{' '}
                      {qrResult.brand_name} for {qrResult.customer_name} (${Number(qrResult.total_price).toFixed(2)}).
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-base font-semibold text-slate-900">
                    Reservation List ({dashboard.reservations.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {dashboard.reservations.map((r: any) => {
                    const isActive = r.status === 'pending' || r.status === 'confirmed';
                    const cd = formatCountdown(r.expires_at);
                    return (
                      <div
                        key={r.id}
                        className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-slate-900">{r.code}</span>
                            <span aria-hidden="true">·</span>
                            <span className="uppercase font-semibold text-teal-700">{r.status}</span>
                            {isActive && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-600 inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {cd.expired ? 'Expired' : `Lock ${cd.label}`}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900">
                            {r.quantity}x {r.brand_name} — ${Number(r.total_price).toFixed(2)}
                          </div>
                          <div className="text-xs text-slate-500">
                            Customer: {r.customer_name} ({r.customer_phone || 'No phone'}) · Note: {r.notes || 'None'}
                            {r.prescription_image ? ' · Prescription attached' : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void openReservationDetail(r.id)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            Reservation Details
                          </button>
                          {r.status === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/pharmacy/reservations/${r.id}/confirm`, { method: 'POST' });
                                showToast('success', `Confirmed ${r.code} ready for pickup.`);
                                void loadDashboard();
                              }}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                            >
                              Confirm Ready
                            </button>
                          )}
                          {isActive && (
                            <>
                              <button
                                type="button"
                                onClick={() => setQrInput(r.qr_token)}
                                className="px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                              >
                                Load QR Token
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/pharmacy/reservations/${r.id}/cancel`, { method: 'POST' });
                                  showToast('success', `Cancelled ${r.code} and released locked stock.`);
                                  void loadDashboard();
                                }}
                                className="px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                              >
                                Release Hold
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Stock Movements ledger */}
      {activeTab === 'movements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Stock Movements</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Combined ledger of stock verification, adjustments, transfers, and reservation outcomes.
            </p>
          </div>
          {movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No stock movements recorded yet for this branch.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {movements.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">{m.label}</div>
                    <div className="text-xs text-slate-600">
                      {m.medicine_name ? `${m.medicine_name} · ` : ''}
                      {m.quantity !== null && m.quantity !== undefined ? `Qty ${m.quantity} · ` : ''}
                      {m.actor}
                    </div>
                    {m.notes && <div className="text-xs text-slate-500">{m.notes}</div>}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {formatRelativeTime(m.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BATCH MANAGEMENT & EXPIRY TRACKING / ALERTS */}
      {activeTab === 'batches' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Batch Registry &amp; Expiry Alert Monitor ({dashboard.batches.length} batches)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Batch #</th>
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4">Manufacture / Expiry</th>
                    <th className="py-3 px-4">Expiry Status</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {dashboard.batches.map((b: any) => {
                    const tone =
                      b.status === 'quarantined'
                        ? 'text-slate-400'
                        : b.expiry_status === 'expired'
                        ? 'text-red-700 font-semibold'
                        : b.expiry_status === 'critical'
                        ? 'text-red-600 font-semibold'
                        : b.expiry_status === 'warning'
                        ? 'text-amber-700 font-semibold'
                        : 'text-emerald-700';

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                          {b.batch_number}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{b.brand_name}</div>
                          <div className="text-xs text-slate-500">{b.strength}</div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                          {b.manufacture_date} &rarr; {b.expiry_date}
                        </td>
                        <td className={`py-3 px-4 text-xs ${tone}`}>
                          {b.status === 'quarantined'
                            ? 'Quarantined'
                            : b.days_to_expiry <= 0
                            ? `Expired (${Math.abs(b.days_to_expiry)}d ago)`
                            : `${b.days_to_expiry} days left (${b.expiry_status})`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{b.quantity}</td>
                        <td className="py-3 px-4 text-right">
                          {b.status !== 'quarantined' && (
                            <button
                              type="button"
                              onClick={() => void handleQuarantineBatch(b.id)}
                              className="px-3 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                            >
                              Quarantine
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleAddBatch} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Receive New Supplier Batch</h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <select
                required
                value={addBatch.inventory_id}
                onChange={(e) => setAddBatch({ ...addBatch, inventory_id: e.target.value })}
                className="md:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select inventory SKU...</option>
                {dashboard.inventory.map((inv: any) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.brand_name} ({inv.strength})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Batch # (e.g. BCH-2026-409)"
                value={addBatch.batch_number}
                onChange={(e) => setAddBatch({ ...addBatch, batch_number: e.target.value })}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                required
                value={addBatch.expiry_date}
                onChange={(e) => setAddBatch({ ...addBatch, expiry_date: e.target.value })}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                min={1}
                required
                placeholder="Qty"
                value={addBatch.quantity}
                onChange={(e) => setAddBatch({ ...addBatch, quantity: e.target.value })}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg"
            >
              Log Batch &amp; Increment Stock
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: CUSTOMER DISPUTE MANAGEMENT */}
      {activeTab === 'disputes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Customer Stock Disputes ({dashboard.disputes.length})
            </h2>
          </div>
          {dashboard.disputes.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No stock disputes recorded for this branch.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {dashboard.disputes.map((d: any) => (
                <div key={d.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">
                      {d.brand_name} — {d.reason}
                    </span>
                    <span className="font-mono uppercase text-amber-700 font-semibold">{d.status}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Filed by {d.customer_name} ({formatRelativeTime(d.created_at)}): &ldquo;{d.details}&rdquo;
                  </p>
                  {d.pharmacy_response && (
                    <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700">
                      <span className="font-semibold">Your response:</span> {d.pharmacy_response}
                    </div>
                  )}
                  {(d.status === 'open' || d.status === 'pharmacy_responded') && (
                    <div>
                      {respondingDisputeId === d.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await apiRequest(`/api/pharmacy/disputes/${d.id}/respond`, {
                              method: 'POST',
                              body: JSON.stringify({
                                response: disputeResponseText,
                                corrected_qty: disputeCorrectedQty,
                              }),
                            });
                            setRespondingDisputeId(null);
                            setDisputeResponseText('');
                            setDisputeCorrectedQty('');
                            showToast('success', 'Dispute response sent and StockProof inventory synced.');
                            void loadDashboard();
                          }}
                          className="space-y-2.5 bg-slate-50 p-3.5 rounded-lg border border-slate-200"
                        >
                          <input
                            type="text"
                            required
                            value={disputeResponseText}
                            onChange={(e) => setDisputeResponseText(e.target.value)}
                            placeholder="Explain corrective action taken..."
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              value={disputeCorrectedQty}
                              onChange={(e) => setDisputeCorrectedQty(e.target.value)}
                              placeholder="Corrected shelf qty (optional)"
                              className="w-56 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                            />
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700"
                            >
                              Send Response
                            </button>
                            <button
                              type="button"
                              onClick={() => setRespondingDisputeId(null)}
                              className="px-3 py-1.5 text-xs text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRespondingDisputeId(d.id)}
                          className="px-3.5 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50"
                        >
                          Respond &amp; Re-Verify Stock
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Notifications ({notifications.length})
            </h2>
            {unreadNotifs > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/auth/notifications/read-all', { method: 'POST' });
                  void loadNotifications();
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No notifications yet. New reservations and disputes will appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n: any) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    if (!n.is_read) {
                      await apiRequest(`/api/auth/notifications/${n.id}/read`, { method: 'PATCH' });
                      void loadNotifications();
                    }
                  }}
                  className={`w-full text-left px-6 py-4 hover:bg-slate-50 ${
                    n.is_read ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                      <div className="text-xs text-slate-600 leading-relaxed">{n.body}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatRelativeTime(n.created_at)}
                      </div>
                    </div>
                    {!n.is_read && (
                      <span className="mt-1 w-2 h-2 rounded-full bg-teal-600 shrink-0" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: MULTI-BRANCH PHARMACY MANAGEMENT (Advanced Feature 6) */}
      {activeTab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Branch Network — {branch.parent_org_name}
              </h2>
              <div className="divide-y divide-slate-100">
                {dashboard.branches.map((b: any) => (
                  <div key={b.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{b.branch_name}</div>
                      <div className="text-xs text-slate-500">
                        {b.address} ({b.neighborhood}) · {b.license_number} · Reliability {b.reliability_score}/100
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBranchId(b.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap ${
                        b.id === branch.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {b.id === branch.id ? 'Active Branch' : 'Switch Here'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {otherBranches.length > 0 && (
              <form
                onSubmit={handleBranchTransfer}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-teal-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Inter-Branch Stock Transfer (From {branch.branch_name})
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    required
                    value={transferForm.to_branch_id}
                    onChange={(e) => setTransferForm({ ...transferForm, to_branch_id: e.target.value })}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Destination branch...</option>
                    {otherBranches.map((ob: any) => (
                      <option key={ob.id} value={ob.id}>
                        {ob.branch_name}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={transferForm.medicine_id}
                    onChange={(e) => setTransferForm({ ...transferForm, medicine_id: e.target.value })}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Medicine to transfer...</option>
                    {dashboard.inventory.map((inv: any) => (
                      <option key={inv.medicine_id} value={inv.medicine_id}>
                        {inv.brand_name} ({inv.available_qty} unlocked)
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    value={transferForm.quantity}
                    onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                    placeholder="Qty"
                    className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                >
                  Transfer Stock &amp; Sync StockProof
                </button>
              </form>
            )}
          </div>

          <form
            onSubmit={handleAddBranch}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">Register Additional Branch</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Branch Name (e.g. Kukatpally Branch)"
                value={newBranch.branch_name}
                onChange={(e) => setNewBranch({ ...newBranch, branch_name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="State License # (e.g. TS-PHY-884109)"
                value={newBranch.license_number}
                onChange={(e) => setNewBranch({ ...newBranch, license_number: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <AddressLocationPicker
              roleContext="pharmacy"
              addressFields={newBranchAddress}
              onAddressFieldsChange={setNewBranchAddress}
              location={newBranchLocation}
              onLocationChange={setNewBranchLocation}
              allowBrowserGeolocation={false}
              required
              title="New Branch Address & Map Pin"
              subtitle="Locate and confirm the new branch storefront on OpenStreetMap."
            />

            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg"
            >
              Submit New Branch for Approval
            </button>
          </form>
        </div>
      )}

      {/* TAB 7: INVENTORY ANALYTICS & DOWNLOADABLE REPORTS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Inventory Valuation by Therapeutic Category ($)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboard.analytics.categoryValuation}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                StockProof Freshness Health Breakdown (SKUs)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboard.analytics.freshnessDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0F172A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Downloadable Branch Reports</h3>
                <p className="text-xs text-slate-500">
                  Export live StockProof inventory ledgers, reservation histories, or batch expiry schedules in CSV or JSON format.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Print Summary
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { type: 'inventory', label: 'StockProof Inventory Ledger' },
                { type: 'reservations', label: 'Reservations & Fulfillment' },
                { type: 'expiry', label: 'Batch Expiry Risk Report' },
              ].map((rep) => (
                <div key={rep.type} className="p-4 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="text-sm font-semibold text-slate-900">{rep.label}</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAuthenticatedReport(
                          `/api/pharmacy/reports/export?branchId=${branch.id}&type=${rep.type}&format=csv`,
                          `medinear-${rep.type}.csv`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 rounded-md hover:bg-teal-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAuthenticatedReport(
                          `/api/pharmacy/reports/export?branchId=${branch.id}&type=${rep.type}&format=json`,
                          `medinear-${rep.type}.json`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      JSON
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: PHARMACY PROFILE MANAGEMENT */}
      {activeTab === 'profile' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              !branchProfileLocation.confirmed ||
              !isValidCoordinate(branchProfileLocation.lat, branchProfileLocation.lng)
            ) {
              showToast(
                'error',
                'Please click "Confirm Location" on the map to verify your branch coordinates before saving.'
              );
              return;
            }
            try {
              await apiRequest(`/api/pharmacy/profile/${branch.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                  ...branchProfile,
                  address: branchProfileAddress.street.trim(),
                  area: branchProfileAddress.area.trim(),
                  neighborhood: branchProfileAddress.area.trim() || branchProfileAddress.city.trim(),
                  city: branchProfileAddress.city.trim(),
                  state: branchProfileAddress.state.trim(),
                  country: branchProfileAddress.country.trim(),
                  pin_code: branchProfileAddress.pin_code.trim(),
                  resolved_address: branchProfileLocation.resolved_address,
                  lat: branchProfileLocation.lat,
                  lng: branchProfileLocation.lng,
                }),
              });
              showToast('success', 'Pharmacy branch profile and map coordinates updated.');
              void loadDashboard();
            } catch (err) {
              showToast('error', err instanceof Error ? err.message : 'Failed to update branch profile.');
            }
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Branch Profile Management</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update branch contact details, operating hours, and verified OpenStreetMap storefront location.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Branch Name</label>
              <input
                type="text"
                required
                value={branchProfile.branch_name}
                onChange={(e) => setBranchProfile({ ...branchProfile, branch_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                value={branchProfile.phone}
                onChange={(e) =>
                  setBranchProfile({
                    ...branchProfile,
                    phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                  })
                }
                placeholder="9848012345"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <AddressLocationPicker
            roleContext="pharmacy"
            addressFields={branchProfileAddress}
            onAddressFieldsChange={setBranchProfileAddress}
            location={branchProfileLocation}
            onLocationChange={setBranchProfileLocation}
            allowBrowserGeolocation={false}
            required
            title="Verified Branch Address & Storefront Pin"
            subtitle="Edit address fields and click Locate Address, or drag the marker directly to your storefront, then click Confirm Location."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Operating Hours</label>
              <input
                type="text"
                value={branchProfile.hours}
                onChange={(e) => setBranchProfile({ ...branchProfile, hours: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={branchProfile.is_24_7}
                onChange={(e) => setBranchProfile({ ...branchProfile, is_24_7: e.target.checked })}
                className="rounded border-slate-300 text-teal-600"
              />
              24/7 Emergency Pickup Enabled
            </label>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
          >
            Save Branch Settings &amp; Location
          </button>
        </form>
      )}
    </div>
  );
}
