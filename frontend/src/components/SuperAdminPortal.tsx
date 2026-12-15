import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Building2,
  Pill,
  CalendarClock,
  MessageSquareWarning,
  ShieldAlert,
  FileText,
  Settings,
  BarChart3,
  Download,
  RefreshCw,
  Package,
  CheckCircle2,
  MapPin,
  Phone,
  Clock,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  apiRequest,
  downloadAuthenticatedReport,
  formatRelativeTime,
} from '../lib/api';
import type { UserProfile } from '../types';
import { PortalTabBar } from './PortalTabBar';

interface SuperAdminPortalProps {
  user: UserProfile | null;
  onRequestAuth: (role: 'customer' | 'pharmacy' | 'admin') => void;
}

type AdminTab =
  | 'overview'
  | 'pharmacies'
  | 'customers'
  | 'catalog'
  | 'inventory'
  | 'reservations'
  | 'disputes'
  | 'fraud'
  | 'audit'
  | 'config';

export function SuperAdminPortal({ user, onRequestAuth }: SuperAdminPortalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Catalog CRUD forms
  const [newMed, setNewMed] = useState({
    brand_name: '',
    generic_id: '',
    category_id: '',
    strength: '',
    dosage_form: 'Tablet',
    pack_size: '30 Tablets',
    mrp: '',
    barcode: '',
    rx_required: true,
    manufacturer: '',
  });
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });
  const [newGeneric, setNewGeneric] = useState({
    molecule_name: '',
    therapeutic_class: '',
    description: '',
  });
  const [newAlt, setNewAlt] = useState({
    medicine_id: '',
    alternative_medicine_id: '',
    equivalence_type: 'Exact Generic',
    notes: '',
  });

  // Config form
  const [configForm, setConfigForm] = useState<Record<string, string>>({});
  const [admins, setAdmins] = useState<
    Array<{
      id: string;
      email: string;
      full_name: string;
      status: string;
      must_change_password?: boolean;
      created_at: string;
    }>
  >([]);
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [newAdminForm, setNewAdminForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  const [adminActionBusy, setAdminActionBusy] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [reservationFilter, setReservationFilter] = useState<'all' | 'active' | 'completed' | 'cancelled' | 'expired'>(
    'all'
  );
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [inventoryData, setInventoryData] = useState<{
    summary: {
      totalSkus: number;
      disputed: number;
      needsReverification: number;
      lowStock: number;
      freshPct: number;
    };
    inventory: any[];
  } | null>(null);
  const [inventoryQuery, setInventoryQuery] = useState({ q: '', status: '', freshness: '' });
  const [editingMedicineId, setEditingMedicineId] = useState<string | null>(null);
  const [editMed, setEditMed] = useState({
    brand_name: '',
    category_id: '',
    strength: '',
    mrp: '',
    barcode: '',
    manufacturer: '',
  });

  // Audit search
  const [auditSearch, setAuditSearch] = useState('');
  const [selectedPharmacy, setSelectedPharmacy] = useState<any | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadDashboard = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/dashboard');
      setData(res);
      setConfigForm(res.config || {});
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadAdmins = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const res = await apiRequest('/api/admin/admins');
      setAdmins(res.admins || []);
    } catch {
      /* keep existing list */
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const loadInventory = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const params = new URLSearchParams();
      if (inventoryQuery.q.trim()) params.set('q', inventoryQuery.q.trim());
      if (inventoryQuery.status) params.set('status', inventoryQuery.status);
      if (inventoryQuery.freshness) params.set('freshness', inventoryQuery.freshness);
      const qs = params.toString();
      const res = await apiRequest(`/api/admin/inventory${qs ? `?${qs}` : ''}`);
      setInventoryData(res);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load inventory.');
    }
  }, [user, inventoryQuery]);

  useEffect(() => {
    if (activeTab === 'config') void loadAdmins();
  }, [activeTab, loadAdmins]);

  useEffect(() => {
    if (activeTab === 'inventory') void loadInventory();
  }, [activeTab, loadInventory]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mn-panel p-10 max-w-xl mx-auto text-center space-y-4">
        <ShieldCheck className="w-8 h-8 text-[#0f766e] mx-auto" strokeWidth={1.5} />
        <h2 className="text-xl font-medium text-[#111827]">Super Admin</h2>
        <p className="text-sm text-[#4b5565] leading-relaxed">
          Approve pharmacies, manage Medicine Master, review disputes, run fraud checks, and set platform thresholds
        </p>
        <button
          type="button"
          onClick={() => onRequestAuth('admin')}
          className="h-10 px-5 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] rounded-[10px]"
        >
          Sign in as Super Admin
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="mn-panel p-8 text-sm text-[#6b7487]">Loading admin console…</div>
    );
  }

  if (!data) return null;

  const kpis = data.kpis;
  const filteredLogs = (data.auditLogs || []).filter((log: any) => {
    if (!auditSearch.trim()) return true;
    const hay = `${log.action} ${log.actor_name} ${log.details} ${log.target_type}`.toLowerCase();
    return hay.includes(auditSearch.trim().toLowerCase());
  });

  const customerAccounts = (data.users || []).filter((u: any) => u.role === 'customer');
  const filteredCustomers = customerAccounts.filter((u: any) => {
    if (!customerSearch.trim()) return true;
    const q = customerSearch.trim().toLowerCase();
    return `${u.full_name} ${u.email} ${u.phone || ''}`.toLowerCase().includes(q);
  });
  const filteredReservations = (data.reservations || []).filter((r: any) => {
    if (reservationFilter === 'all') return true;
    if (reservationFilter === 'active') return r.status === 'pending' || r.status === 'confirmed';
    return r.status === reservationFilter;
  });

  const adminTabs = [
    { id: 'overview', label: 'Reports & Analytics', icon: BarChart3 },
    {
      id: 'pharmacies',
      label: 'Pharmacies',
      icon: Building2,
      count: kpis.pendingApprovals > 0 ? `${kpis.pendingApprovals} pending` : null,
      attention: kpis.pendingApprovals > 0,
    },
    { id: 'customers', label: 'Customers', icon: Users, count: customerAccounts.length || null },
    { id: 'catalog', label: 'Medicine Master', icon: Pill },
    { id: 'inventory', label: 'Inventory Monitoring', icon: Package },
    { id: 'reservations', label: 'Reservations', icon: CalendarClock },
    {
      id: 'disputes',
      label: 'Disputes',
      icon: MessageSquareWarning,
      count: kpis.openDisputes || null,
      attention: kpis.openDisputes > 0,
    },
    {
      id: 'fraud',
      label: 'Fraud Detection',
      icon: ShieldAlert,
      count: kpis.openFraudAlerts || null,
      attention: kpis.openFraudAlerts > 0,
    },
    { id: 'audit', label: 'Audit Logs', icon: FileText },
    { id: 'config', label: 'Configuration', icon: Settings },
  ] as const;

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className={`mn-toast fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 sm:max-w-md z-50 px-4 py-3 rounded-[10px] border text-sm font-medium shadow-lg flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-red-50 text-[#dc2626] border-red-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />}
            <span className="leading-snug">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-0.5 rounded hover:bg-black/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {selectedPharmacy && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setSelectedPharmacy(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-teal-700 uppercase tracking-wide">
                  Pharmacy Partner Details
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedPharmacy.parent_org_name} — {selectedPharmacy.branch_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPharmacy(null)}
                aria-label="Close pharmacy details"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-xs text-slate-500">Verification Status</div>
                  <div
                    className={`text-sm font-bold uppercase ${
                      selectedPharmacy.verification_status === 'verified'
                        ? 'text-emerald-700'
                        : selectedPharmacy.verification_status === 'pending'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {selectedPharmacy.verification_status}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-xs text-slate-500">Reliability &amp; Catalog</div>
                  <div className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                    {selectedPharmacy.reliability_score}/100 · {selectedPharmacy.sku_count} SKUs ·{' '}
                    {selectedPharmacy.dispute_count} active disputes
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <div className="text-slate-500 font-medium">Owner / Lead Manager</div>
                  <div className="text-slate-900 font-semibold">{selectedPharmacy.owner_name || 'N/A'}</div>
                  <div className="text-slate-600">{selectedPharmacy.owner_email || 'N/A'}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-slate-500 font-medium">License Number</div>
                  <div className="text-slate-900 font-mono font-semibold">
                    {selectedPharmacy.license_number || 'N/A'}
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 pt-0.5">
                    <Phone className="w-3.5 h-3.5 text-teal-600" />
                    <span>{selectedPharmacy.phone || 'Not provided'}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <MapPin className="w-4 h-4 text-teal-600" />
                  <span>Verified Address &amp; Coordinates</span>
                </div>
                <div className="text-slate-700 leading-relaxed">
                  {[
                    selectedPharmacy.address,
                    selectedPharmacy.area || selectedPharmacy.neighborhood,
                    selectedPharmacy.city,
                    selectedPharmacy.state,
                    selectedPharmacy.pin_code,
                    selectedPharmacy.country,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'No address provided'}
                </div>
                {selectedPharmacy.resolved_address && (
                  <div className="text-slate-500">
                    Resolved: {selectedPharmacy.resolved_address}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-slate-600 font-mono">
                  <span>
                    Coords: {selectedPharmacy.lat}, {selectedPharmacy.lng}
                  </span>
                  <span className="inline-flex items-center gap-1 font-sans">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    {selectedPharmacy.is_24_7 ? 'Open 24/7' : selectedPharmacy.hours || 'Not set'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                {selectedPharmacy.verification_status !== 'verified' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/pharmacies/${selectedPharmacy.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ verification_status: 'verified' }),
                      });
                      setSelectedPharmacy({ ...selectedPharmacy, verification_status: 'verified' });
                      showToast(
                        'success',
                        `Pharmacy "${selectedPharmacy.branch_name}" approved successfully!`
                      );
                      void loadDashboard();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                  >
                    Approve Pharmacy
                  </button>
                )}
                {selectedPharmacy.verification_status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/pharmacies/${selectedPharmacy.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ verification_status: 'rejected' }),
                      });
                      setSelectedPharmacy({ ...selectedPharmacy, verification_status: 'rejected' });
                      showToast('success', `Rejected ${selectedPharmacy.branch_name}.`);
                      void loadDashboard();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                  >
                    Reject
                  </button>
                )}
                {selectedPharmacy.verification_status === 'verified' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/pharmacies/${selectedPharmacy.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ verification_status: 'suspended' }),
                      });
                      setSelectedPharmacy({ ...selectedPharmacy, verification_status: 'suspended' });
                      showToast('success', `Suspended ${selectedPharmacy.branch_name}.`);
                      void loadDashboard();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                  >
                    Suspend
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPharmacy(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mn-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mn-verified-mark mb-2">Platform governance</div>
            <h1 className="text-2xl font-medium text-[#111827]">Super Admin</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await apiRequest('/api/admin/fraud/scan', { method: 'POST' });
                showToast(
                  'success',
                  `Fraud scan finished · ${res.newAlerts} new · ${res.flaggedInventory} SKUs checked`
                );
                void loadDashboard();
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] rounded-[8px] whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.5} />
              Run fraud scan
            </button>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium border border-[rgba(17,24,39,0.08)] rounded-[8px] text-[#4b5565] hover:bg-[#eceff4] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 pt-4 border-t border-[rgba(17,24,39,0.08)]">
          {(
            [
              { label: 'Verified pharmacies', value: kpis.verifiedPharmacies },
              { label: 'Pending approvals', value: kpis.pendingApprovals, tone: 'amber' },
              { label: 'Customers', value: kpis.totalCustomers },
              { label: 'Master SKUs', value: kpis.totalMedicines },
              { label: 'Fresh StockProof', value: `${kpis.stockProofFreshnessPct}%`, tone: 'teal' },
              { label: 'Open disputes', value: kpis.openDisputes, tone: 'amber' },
              { label: 'Fraud alerts', value: kpis.openFraudAlerts, tone: 'red' },
            ] as const
          ).map((item) => (
            <div key={item.label}>
              <div className="text-xs text-[#6b7487]">{item.label}</div>
              <div
                className={`text-xl font-medium font-mono tabular-nums mt-0.5 ${
                  'tone' in item && item.tone === 'amber'
                    ? 'text-amber-700'
                    : 'tone' in item && item.tone === 'teal'
                    ? 'text-[#0f766e]'
                    : 'tone' in item && item.tone === 'red'
                    ? 'text-[#dc2626]'
                    : 'text-[#111827]'
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      <PortalTabBar
        tabs={adminTabs}
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as AdminTab)}
      />

      {/* TAB 1: ANALYTICS, DEMAND ANALYSIS & DOWNLOADABLE REPORTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Medicine Demand Analysis — Search Velocity vs Network Stock
                </h2>
                <p className="text-xs text-slate-500">
                  Identifies high-demand medicines with tight network availability
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.analytics.demandByMedicine}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="searches" name="Customer Searches" fill="#0F172A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="networkStock" name="Available Network Stock" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Category Demand &amp; Supply Distribution
                </h2>
                <p className="text-xs text-slate-500">
                  Cumulative patient searches versus stocked inventory by therapeutic category
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.analytics.categoryDemand}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="searches" name="Demand Searches" fill="#0284C7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="totalStock" name="Stocked Units" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Downloadable Platform Reports</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { type: 'pharmacies', label: 'Pharmacy Reliability Ledger' },
                { type: 'demand', label: 'Medicine Demand & Supply' },
                { type: 'reservations', label: 'Network Reservations' },
                { type: 'audit', label: 'System Audit Trail' },
              ].map((rep) => (
                <div key={rep.type} className="p-4 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="text-sm font-semibold text-slate-900">{rep.label}</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAuthenticatedReport(
                          `/api/admin/reports/export?type=${rep.type}&format=csv`,
                          `medinear-platform-${rep.type}.csv`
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
                          `/api/admin/reports/export?type=${rep.type}&format=json`,
                          `medinear-platform-${rep.type}.json`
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

      {/* TAB 2: PHARMACY APPROVAL, MANAGEMENT & RELIABILITY SCORING */}
      {activeTab === 'pharmacies' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Pharmacy Directory, Approvals &amp; Reliability Scoring ({data.pharmacies.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Pharmacy &amp; Branch</th>
                  <th className="py-3 px-4">License &amp; Owner</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Reliability Score</th>
                  <th className="py-3 px-4 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.pharmacies.map((p: any) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedPharmacy(p)}
                    className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                    title="Click to view pharmacy details"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.parent_org_name}</div>
                      <div className="text-xs text-slate-500">
                        {p.branch_name} · {p.neighborhood} · {p.sku_count} SKUs
                      </div>
                      <div className="text-[11px] text-teal-700 font-medium mt-0.5">
                        Click row to view full details
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-mono text-slate-900">{p.license_number}</div>
                      <div className="text-slate-500">{p.owner_name} ({p.owner_email})</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold uppercase">
                      <span
                        className={
                          p.verification_status === 'verified'
                            ? 'text-emerald-700'
                            : p.verification_status === 'pending'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }
                      >
                        {p.verification_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">{p.reliability_score}/100</div>
                      <div className="text-xs text-slate-500">{p.dispute_count} active disputes</div>
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {p.verification_status !== 'verified' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/pharmacies/${p.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ verification_status: 'verified' }),
                              });
                              showToast(
                                'success',
                                `Pharmacy "${p.branch_name}" approved successfully!`
                              );
                              void loadDashboard();
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                        )}
                        {p.verification_status === 'pending' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/pharmacies/${p.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ verification_status: 'rejected' }),
                              });
                              showToast('success', `Rejected ${p.branch_name}.`);
                              void loadDashboard();
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                          >
                            Reject
                          </button>
                        )}
                        {p.verification_status === 'verified' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/pharmacies/${p.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ verification_status: 'suspended' }),
                              });
                              showToast('success', `Suspended ${p.branch_name}.`);
                              void loadDashboard();
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                          >
                            Suspend
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest(
                              `/api/admin/pharmacies/${p.id}/recalculate-reliability`,
                              { method: 'POST' }
                            );
                            showToast('success', `Recalculated reliability score: ${res.reliability_score}/100.`);
                            void loadDashboard();
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                        >
                          Recalculate Score
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOMER MANAGEMENT */}
      {activeTab === 'customers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Customers ({filteredCustomers.length})
            </h2>
            <input
              type="search"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search name, email, phone…"
              className="h-9 w-full sm:w-64 px-3 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Reservations / Disputes</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCustomers.map((u: any) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{u.full_name}</div>
                      <div className="text-xs text-slate-500">{u.email} · {u.phone || 'No phone'}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {u.reservation_count} res · {u.dispute_count} disp
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold uppercase">
                      <span className={u.status === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = u.status === 'active' ? 'suspended' : 'active';
                          await apiRequest(`/api/admin/users/${u.id}/status`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: next }),
                          });
                          showToast('success', `Customer ${u.full_name} set to ${next}.`);
                          void loadDashboard();
                        }}
                        className="px-3 py-1 text-xs font-medium border border-slate-200 rounded hover:bg-slate-50"
                      >
                        {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-sm text-slate-500">
                      No customers match this search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MEDICINE MASTER, CATEGORIES, GENERICS & ALTERNATIVES */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Pharmacy Catalogue Approval Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Pharmacy Catalogue Submissions ({(data.categoryRequests || []).length} categories ·{' '}
                  {(data.medicineRequests || []).length} medicines)
                </h2>
                <p className="text-xs text-slate-500">
                  Review decentralized category and medicine submissions before they go live.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-3">
              {(data.categoryRequests || []).length === 0 &&
                (data.medicineRequests || []).length === 0 && (
                  <div className="text-xs text-slate-500">
                    No pharmacy category or medicine submissions yet.
                  </div>
                )}

              {(data.categoryRequests || []).map((cr: any) => (
                <div
                  key={cr.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">[Category] {cr.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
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
                    </div>
                    <div className="text-slate-600">
                      Submitted by {cr.pharmacy_name}
                      {cr.description ? ` · ${cr.description}` : ''}
                    </div>
                    {cr.review_notes && (
                      <div className="text-slate-500">Note: {cr.review_notes}</div>
                    )}
                  </div>

                  {cr.status === 'in_review' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/category-requests/${cr.id}/review`, {
                            method: 'PATCH',
                            body: JSON.stringify({ action: 'approve' }),
                          });
                          showToast('success', `Category "${cr.name}" approved and published!`);
                          void loadDashboard();
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const note = window.prompt('Enter requested changes for this category:');
                          if (!note?.trim()) return;
                          await apiRequest(`/api/admin/category-requests/${cr.id}/review`, {
                            method: 'PATCH',
                            body: JSON.stringify({ action: 'request_changes', review_notes: note }),
                          });
                          showToast('success', `Requested changes for "${cr.name}".`);
                          void loadDashboard();
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-300 rounded hover:bg-amber-50"
                      >
                        Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt('Enter rejection reason:');
                          if (!reason?.trim()) return;
                          await apiRequest(`/api/admin/category-requests/${cr.id}/review`, {
                            method: 'PATCH',
                            body: JSON.stringify({ action: 'reject', review_notes: reason }),
                          });
                          showToast('success', `Rejected category "${cr.name}".`);
                          void loadDashboard();
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {(data.medicineRequests || []).map((mr: any) => (
                <div
                  key={mr.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        [Medicine] {mr.brand_name} ({mr.strength} · {mr.dosage_form})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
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
                    </div>
                    <div className="text-slate-600">
                      {mr.molecule_name} · {mr.category_name} · MRP ${mr.mrp} · Barcode {mr.barcode} ·{' '}
                      {mr.rx_required ? 'Rx' : 'OTC'} · By {mr.pharmacy_name}
                    </div>
                    {mr.review_notes && (
                      <div className="text-slate-500">Note: {mr.review_notes}</div>
                    )}
                  </div>

                  {mr.status === 'in_review' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiRequest(`/api/admin/medicine-requests/${mr.id}/review`, {
                              method: 'PATCH',
                              body: JSON.stringify({ action: 'approve' }),
                            });
                            showToast(
                              'success',
                              `Medicine "${mr.brand_name}" approved and added to Master Catalog!`
                            );
                            void loadDashboard();
                          } catch (err) {
                            showToast(
                              'error',
                              err instanceof Error ? err.message : 'Could not approve medicine.'
                            );
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const note = window.prompt('Enter requested changes for this medicine:');
                          if (!note?.trim()) return;
                          await apiRequest(`/api/admin/medicine-requests/${mr.id}/review`, {
                            method: 'PATCH',
                            body: JSON.stringify({ action: 'request_changes', review_notes: note }),
                          });
                          showToast('success', `Requested changes for "${mr.brand_name}".`);
                          void loadDashboard();
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-300 rounded hover:bg-amber-50"
                      >
                        Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = window.prompt('Enter rejection reason:');
                          if (!reason?.trim()) return;
                          await apiRequest(`/api/admin/medicine-requests/${mr.id}/review`, {
                            method: 'PATCH',
                            body: JSON.stringify({ action: 'reject', review_notes: reason }),
                          });
                          showToast('success', `Rejected medicine "${mr.brand_name}".`);
                          void loadDashboard();
                        }}
                        className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Medicine Master Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Medicine Master Catalog ({data.medicines.length})
              </h2>
            </div>
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Brand &amp; Generic</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Barcode</th>
                    <th className="py-3 px-4 text-right">MRP</th>
                    <th className="py-3 px-4 text-right">Network Stock</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.medicines.map((m: any) => (
                    <tr key={m.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 text-sm">
                          {m.brand_name} ({m.strength})
                        </div>
                        <div className="text-slate-500">{m.molecule_name}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{m.category_name}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{m.barcode}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        ${Number(m.mrp).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{m.network_stock}</td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMedicineId(m.id);
                            setEditMed({
                              brand_name: m.brand_name,
                              category_id: m.category_id,
                              strength: m.strength,
                              mrp: String(m.mrp),
                              barcode: m.barcode,
                              manufacturer: m.manufacturer || '',
                            });
                          }}
                          className="text-teal-700 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/medicines/${m.id}`, { method: 'DELETE' });
                            showToast('success', `Removed ${m.brand_name} from Medicine Master.`);
                            void loadDashboard();
                          }}
                          className="text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {editingMedicineId && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiRequest(`/api/admin/medicines/${editingMedicineId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ ...editMed, mrp: Number(editMed.mrp) }),
                  });
                  setEditingMedicineId(null);
                  showToast('success', 'Medicine master record updated.');
                  void loadDashboard();
                } catch (err) {
                  showToast('error', err instanceof Error ? err.message : 'Failed to update medicine.');
                }
              }}
              className="bg-white border border-teal-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900">Edit Medicine Master Record</h3>
                <button
                  type="button"
                  onClick={() => setEditingMedicineId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={editMed.brand_name}
                  onChange={(e) => setEditMed({ ...editMed, brand_name: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  placeholder="Brand name"
                />
                <select
                  required
                  value={editMed.category_id}
                  onChange={(e) => setEditMed({ ...editMed, category_id: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {data.categories.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={editMed.strength}
                  onChange={(e) => setEditMed({ ...editMed, strength: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  placeholder="Strength"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editMed.mrp}
                  onChange={(e) => setEditMed({ ...editMed, mrp: e.target.value })}
                  className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  placeholder="MRP"
                />
                <input
                  type="text"
                  required
                  value={editMed.barcode}
                  onChange={(e) => setEditMed({ ...editMed, barcode: e.target.value })}
                  className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  placeholder="Barcode"
                />
                <input
                  type="text"
                  value={editMed.manufacturer}
                  onChange={(e) => setEditMed({ ...editMed, manufacturer: e.target.value })}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  placeholder="Manufacturer"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Save medicine changes
              </button>
            </form>
          )}

          {/* Add New Medicine Master Entry */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest('/api/admin/medicines', {
                  method: 'POST',
                  body: JSON.stringify({ ...newMed, mrp: Number(newMed.mrp) }),
                });
                setNewMed({
                  brand_name: '',
                  generic_id: '',
                  category_id: '',
                  strength: '',
                  dosage_form: 'Tablet',
                  pack_size: '30 Tablets',
                  mrp: '',
                  barcode: '',
                  rx_required: true,
                  manufacturer: '',
                });
                showToast('success', 'Added new medicine to Medicine Master.');
                void loadDashboard();
              } catch (err) {
                showToast('error', err instanceof Error ? err.message : 'Failed to create medicine.');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">Add Medicine to Master Catalog</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Brand Name"
                value={newMed.brand_name}
                onChange={(e) => setNewMed({ ...newMed, brand_name: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <select
                required
                value={newMed.generic_id}
                onChange={(e) => setNewMed({ ...newMed, generic_id: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Generic Molecule...</option>
                {data.generics.map((g: any) => (
                  <option key={g.id} value={g.id}>
                    {g.molecule_name}
                  </option>
                ))}
              </select>
              <select
                required
                value={newMed.category_id}
                onChange={(e) => setNewMed({ ...newMed, category_id: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Category...</option>
                {data.categories.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Strength (e.g. 10 mg)"
                value={newMed.strength}
                onChange={(e) => setNewMed({ ...newMed, strength: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="MRP ($)"
                value={newMed.mrp}
                onChange={(e) => setNewMed({ ...newMed, mrp: e.target.value })}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="EAN-13 Barcode"
                value={newMed.barcode}
                onChange={(e) => setNewMed({ ...newMed, barcode: e.target.value })}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Manufacturer"
                value={newMed.manufacturer}
                onChange={(e) => setNewMed({ ...newMed, manufacturer: e.target.value })}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 px-2">
                <input
                  type="checkbox"
                  checked={newMed.rx_required}
                  onChange={(e) => setNewMed({ ...newMed, rx_required: e.target.checked })}
                />
                Prescription Required (Rx)
              </label>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
            >
              Add Medicine Master Record
            </button>
          </form>

          {/* 3-Column Sub-Managers: Categories, Generics, Alternatives */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/admin/categories', {
                  method: 'POST',
                  body: JSON.stringify(newCategory),
                });
                setNewCategory({ name: '', description: '' });
                showToast('success', 'Category added.');
                void loadDashboard();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Categories ({data.categories.length})
              </h3>
              <div className="text-xs text-slate-600 space-y-1.5 max-h-36 overflow-y-auto">
                {data.categories.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between gap-2">
                    <span>
                      {c.name}{' '}
                      <span className="font-mono text-slate-400">({c.medicine_count})</span>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
                          showToast('success', `Deleted category ${c.name}.`);
                          void loadDashboard();
                        } catch (err) {
                          showToast(
                            'error',
                            err instanceof Error ? err.message : 'Could not delete category.'
                          );
                        }
                      }}
                      className="text-[11px] text-red-600 hover:underline shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
              <input
                type="text"
                required
                placeholder="New Category Name"
                value={newCategory.name}
                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Add Category
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/admin/generics', {
                  method: 'POST',
                  body: JSON.stringify(newGeneric),
                });
                setNewGeneric({ molecule_name: '', therapeutic_class: '', description: '' });
                showToast('success', 'Generic molecule added.');
                void loadDashboard();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Generic Molecules ({data.generics.length})
              </h3>
              <div className="text-xs text-slate-600 space-y-1 max-h-32 overflow-y-auto">
                {data.generics.map((g: any) => (
                  <div key={g.id} className="flex justify-between gap-2">
                    <span className="truncate">{g.molecule_name}</span>
                    <span className="font-mono text-slate-400 shrink-0">{g.medicine_count}</span>
                  </div>
                ))}
              </div>
              <input
                type="text"
                required
                placeholder="Active Molecule Name"
                value={newGeneric.molecule_name}
                onChange={(e) => setNewGeneric({ ...newGeneric, molecule_name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Therapeutic Class"
                value={newGeneric.therapeutic_class}
                onChange={(e) => setNewGeneric({ ...newGeneric, therapeutic_class: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Add Generic Molecule
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/admin/alternatives', {
                  method: 'POST',
                  body: JSON.stringify(newAlt),
                });
                setNewAlt({ ...newAlt, notes: '' });
                showToast('success', 'Alternative medicine mapping saved.');
                void loadDashboard();
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Alternative Mappings ({data.alternatives.length})
              </h3>
              <div className="text-xs text-slate-600 space-y-1 max-h-24 overflow-y-auto">
                {data.alternatives.map((a: any) => (
                  <div key={a.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      {a.primary_name} &rarr; {a.alt_name}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/alternatives/${a.id}`, { method: 'DELETE' });
                        void loadDashboard();
                      }}
                      className="text-red-600 shrink-0"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
              <select
                required
                value={newAlt.medicine_id}
                onChange={(e) => setNewAlt({ ...newAlt, medicine_id: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Primary medicine...</option>
                {data.medicines.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.brand_name}
                  </option>
                ))}
              </select>
              <select
                required
                value={newAlt.alternative_medicine_id}
                onChange={(e) => setNewAlt({ ...newAlt, alternative_medicine_id: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Mapped alternative...</option>
                {data.medicines.map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.brand_name}
                  </option>
                ))}
              </select>
              <select
                value={newAlt.equivalence_type}
                onChange={(e) => setNewAlt({ ...newAlt, equivalence_type: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option>Exact Generic</option>
                <option>Therapeutic Equivalent</option>
                <option>Strength Variant</option>
              </select>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Map Alternative
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB: INVENTORY MONITORING */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="mn-panel p-5 grid grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <div className="text-xs text-[#6b7487]">Network SKUs</div>
              <div className="text-xl font-medium font-mono tabular-nums text-[#111827] mt-0.5">
                {inventoryData?.summary.totalSkus ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6b7487]">Fresh StockProof</div>
              <div className="text-xl font-medium font-mono tabular-nums text-[#0f766e] mt-0.5">
                {inventoryData ? `${inventoryData.summary.freshPct}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6b7487]">Disputed</div>
              <div className="text-xl font-medium font-mono tabular-nums text-[#dc2626] mt-0.5">
                {inventoryData?.summary.disputed ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6b7487]">Needs reverify</div>
              <div className="text-xl font-medium font-mono tabular-nums text-amber-700 mt-0.5">
                {inventoryData?.summary.needsReverification ?? '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6b7487]">Low stock</div>
              <div className="text-xl font-medium font-mono tabular-nums text-[#111827] mt-0.5">
                {inventoryData?.summary.lowStock ?? '—'}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Inventory Monitoring</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Network stock, StockProof freshness, and locks across pharmacies.{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalog')}
                    className="text-teal-700 hover:underline"
                  >
                    Manage categories
                  </button>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={inventoryQuery.q}
                  onChange={(e) => setInventoryQuery({ ...inventoryQuery, q: e.target.value })}
                  placeholder="Search medicine or pharmacy…"
                  className="h-9 w-48 px-3 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={inventoryQuery.status}
                  onChange={(e) => setInventoryQuery({ ...inventoryQuery, status: e.target.value })}
                  className="h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="needs_reverification">Needs reverify</option>
                  <option value="disputed">Disputed</option>
                  <option value="unverified">Unverified</option>
                </select>
                <select
                  value={inventoryQuery.freshness}
                  onChange={(e) =>
                    setInventoryQuery({ ...inventoryQuery, freshness: e.target.value })
                  }
                  className="h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All freshness</option>
                  <option value="Fresh">Fresh</option>
                  <option value="Aging">Aging</option>
                  <option value="Stale">Stale</option>
                  <option value="Unverified">Unverified</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4">Pharmacy</th>
                    <th className="py-3 px-4 text-right">Available / Locked</th>
                    <th className="py-3 px-4">Freshness</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(inventoryData?.inventory || []).map((row: any) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 text-sm">
                          {row.brand_name} ({row.strength})
                        </div>
                        <div className="font-mono text-slate-500">{row.barcode}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {row.parent_org_name} · {row.branch_name}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.available_qty} / {row.locked_qty}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            row.freshness?.label === 'Fresh'
                              ? 'text-teal-700 font-semibold'
                              : row.freshness?.label === 'Aging'
                              ? 'text-amber-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          {row.freshness?.label || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono uppercase text-slate-600">
                        {row.confirmation_status}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.confirmation_status !== 'needs_reverification' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/inventory/${row.id}/flag`, {
                                method: 'PATCH',
                              });
                              showToast('success', 'Marked for StockProof reverification.');
                              void loadInventory();
                            }}
                            className="text-amber-700 hover:underline"
                          >
                            Flag reverify
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!inventoryData?.inventory?.length && (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-sm text-slate-500">
                        No inventory rows match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: RESERVATION MONITORING */}
      {activeTab === 'reservations' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Reservation Monitoring ({filteredReservations.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={reservationFilter}
                onChange={(e) => setReservationFilter(e.target.value as typeof reservationFilter)}
                className="h-9 px-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All statuses</option>
                <option value="active">Active locks</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiRequest('/api/admin/reservations/sweep-expired', {
                    method: 'POST',
                  });
                  showToast('success', `Sweep completed: ${res.released} expired lock(s) released.`);
                  void loadDashboard();
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50"
              >
                Force Expired Lock Sweep
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Pharmacy</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredReservations.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{r.code}</td>
                    <td className="py-3 px-4 text-slate-900">
                      {r.quantity}x {r.brand_name}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {r.parent_org_name} ({r.branch_name})
                    </td>
                    <td className="py-3 px-4 text-slate-600">{r.customer_name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      ${Number(r.total_price).toFixed(2)}
                    </td>
                    <td className="py-3 px-4 font-mono uppercase font-semibold text-teal-700">
                      {r.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: STOCK DISPUTE MANAGEMENT */}
      {activeTab === 'disputes' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Stock Dispute Management ({data.disputes.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review customer and pharmacy statements, add notes, then uphold or dismiss.
            </p>
          </div>
          {data.disputes.map((d: any) => (
            <div key={d.id} className="p-5 space-y-3">
              <div className="space-y-1 text-xs">
                <div className="text-sm font-semibold text-slate-900">
                  {d.brand_name} at {d.parent_org_name} ({d.branch_name}) — {d.reason}
                </div>
                <div className="text-slate-600">
                  Customer: {d.customer_name} · &ldquo;{d.details}&rdquo;
                </div>
                {d.pharmacy_response && (
                  <div className="text-teal-800">Pharmacy response: {d.pharmacy_response}</div>
                )}
                {d.admin_notes && (
                  <div className="text-slate-500">Prior admin notes: {d.admin_notes}</div>
                )}
                <div className="font-mono uppercase text-amber-700 font-semibold">
                  Status: {d.status} · {formatRelativeTime(d.created_at)}
                </div>
              </div>

              {(d.status === 'open' || d.status === 'pharmacy_responded') && (
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Review notes
                    </label>
                    <textarea
                      rows={2}
                      value={disputeNotes[d.id] || ''}
                      onChange={(e) =>
                        setDisputeNotes({ ...disputeNotes, [d.id]: e.target.value })
                      }
                      placeholder="Document what you verified before resolving…"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/disputes/${d.id}/resolve`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            status: 'upheld',
                            admin_notes:
                              disputeNotes[d.id]?.trim() ||
                              'Confirmed stock/price mismatch during Super Admin review.',
                          }),
                        });
                        showToast('success', 'Dispute upheld and pharmacy reliability penalized.');
                        void loadDashboard();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                    >
                      Uphold &amp; Penalize
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/disputes/${d.id}/resolve`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            status: 'dismissed',
                            admin_notes:
                              disputeNotes[d.id]?.trim() ||
                              'Pharmacy count verified accurately.',
                          }),
                        });
                        showToast('success', 'Dispute dismissed and listing restored.');
                        void loadDashboard();
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 7: FRAUD DETECTION (Advanced Feature 9) */}
      {activeTab === 'fraud' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Automated Fraud &amp; Anomaly Detection ({data.fraudAlerts.length})
              </h2>
              <p className="text-xs text-slate-500">
                Monitors over-MRP pricing gouging, reservation hoarding bursts, dispute clustering, and StockProof SLA drift.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await apiRequest('/api/admin/fraud/scan', { method: 'POST' });
                showToast('success', `Scan complete: ${res.newAlerts} new alert(s).`);
                void loadDashboard();
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              Run Detection Engine
            </button>
          </div>
          {data.fraudAlerts.map((f: any) => (
            <div key={f.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono uppercase font-bold ${
                      f.severity === 'high'
                        ? 'text-red-700'
                        : f.severity === 'medium'
                        ? 'text-amber-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {f.severity} severity
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-slate-900 text-sm">{f.alert_type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono uppercase text-slate-500">{f.status}</span>
                </div>
                <div className="font-medium text-slate-800">{f.entity_name}</div>
                <div className="text-slate-600">{f.summary}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(['investigating', 'resolved', 'dismissed'] as const).map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/fraud/${f.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: nextStatus }),
                      });
                      showToast('success', `Fraud alert marked as ${nextStatus}.`);
                      void loadDashboard();
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 capitalize"
                  >
                    {nextStatus}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 8: SYSTEM AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              System Audit Logs ({filteredLogs.length})
            </h2>
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter logs by action, actor, or details..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-72"
            />
          </div>
          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.map((log: any) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(log.created_at)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{log.actor_name}</span>{' '}
                      <span className="text-slate-400">({log.actor_role})</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-teal-800 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 9: PLATFORM CONFIGURATION */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/config', {
                method: 'PATCH',
                body: JSON.stringify(configForm),
              });
              showToast('success', 'Platform configuration saved and active across StockProof Engine.');
              void loadDashboard();
            }}
            className="mn-panel p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-medium text-[#111827]">
                Platform &amp; StockProof Engine
              </h2>
              <p className="text-xs text-[#6b7487] mt-0.5">
                Adjust freshness windows, reservation lock duration, alert thresholds, and fraud triggers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { key: 'lock_duration_minutes', label: 'Reservation Lock Duration (minutes)' },
                { key: 'freshness_fresh_hours', label: 'StockProof Fresh Window (hours)' },
                { key: 'freshness_aging_hours', label: 'StockProof Aging Limit (hours)' },
                { key: 'low_stock_threshold', label: 'Low Stock Alert Threshold (units)' },
                { key: 'expiry_alert_days', label: 'Batch Expiry Alert Window (days)' },
                { key: 'fraud_reservation_burst_limit', label: 'Fraud Burst Limit (reservations / 24h)' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    value={configForm[field.key] || ''}
                    onChange={(e) =>
                      setConfigForm({ ...configForm, [field.key]: e.target.value })
                    }
                    className="w-full h-10 px-3.5 text-sm font-mono border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#4b5565] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={configForm.auto_release_enabled !== 'false'}
                onChange={(e) =>
                  setConfigForm({
                    ...configForm,
                    auto_release_enabled: e.target.checked ? 'true' : 'false',
                  })
                }
                className="rounded border-[rgba(17,24,39,0.2)] text-[#0f766e]"
              />
              Enable automatic stock release for expired reservations
            </label>

            <button
              type="submit"
              className="h-10 px-5 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] rounded-[10px]"
            >
              Save platform configuration
            </button>
          </form>

          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (passwordForm.new_password !== passwordForm.confirm_password) {
                  showToast('error', 'New password and confirmation do not match.');
                  return;
                }
                setAdminActionBusy(true);
                try {
                  await apiRequest('/api/admin/change-password', {
                    method: 'POST',
                    body: JSON.stringify({
                      current_password: passwordForm.current_password,
                      new_password: passwordForm.new_password,
                    }),
                  });
                  setPasswordForm({
                    current_password: '',
                    new_password: '',
                    confirm_password: '',
                  });
                  showToast('success', 'Password updated. Other sessions were signed out.');
                } catch (err) {
                  showToast(
                    'error',
                    err instanceof Error ? err.message : 'Could not change password.'
                  );
                } finally {
                  setAdminActionBusy(false);
                }
              }}
              className="mn-panel p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-medium text-[#111827]">Change password</h2>
                <p className="text-xs text-[#6b7487] mt-0.5">
                  Update the password for {user.email}. Other devices will need to sign in again.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                    Current password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={passwordForm.current_password}
                    onChange={(e) =>
                      setPasswordForm({ ...passwordForm, current_password: e.target.value })
                    }
                    className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                      New password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={passwordForm.new_password}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, new_password: e.target.value })
                      }
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                      Confirm new password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={passwordForm.confirm_password}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, confirm_password: e.target.value })
                      }
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                </div>
              </div>
              <button
                type="submit"
                disabled={adminActionBusy}
                className="h-10 px-5 text-sm font-medium text-white bg-[#111827] hover:bg-black disabled:opacity-60 rounded-[10px]"
              >
                {adminActionBusy ? 'Updating…' : 'Update password'}
              </button>
            </form>

            <div className="mn-panel p-6 space-y-5">
              <div>
                <h2 className="text-base font-medium text-[#111827]">Administrators</h2>
                <p className="text-xs text-[#6b7487] mt-0.5">
                  Create another Super Admin. They must change the temporary password on first sign-in.
                </p>
              </div>

              {admins.length > 0 && (
                <div className="overflow-x-auto rounded-[12px] border border-[rgba(17,24,39,0.08)]">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#f5f7fa] text-xs text-[#6b7487]">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Name</th>
                        <th className="px-3 py-2.5 font-medium">Email</th>
                        <th className="px-3 py-2.5 font-medium">Access</th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map((admin) => (
                        <tr
                          key={admin.id}
                          className="border-t border-[rgba(17,24,39,0.06)] text-[#111827]"
                        >
                          <td className="px-3 py-2.5">
                            {admin.full_name}
                            {admin.id === user.id ? (
                              <span className="ml-1.5 text-[11px] text-[#0f766e]">you</span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-[#4b5565]">
                            {admin.email}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#6b7487]">
                            {admin.must_change_password ? (
                              <span className="text-amber-700">Temp password</span>
                            ) : (
                              <span className="capitalize">{admin.status}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (newAdminForm.password !== newAdminForm.confirm_password) {
                    showToast('error', 'Password and confirmation do not match.');
                    return;
                  }
                  setAdminActionBusy(true);
                  try {
                    await apiRequest('/api/admin/admins', {
                      method: 'POST',
                      body: JSON.stringify({
                        email: newAdminForm.email.trim(),
                        password: newAdminForm.password,
                        full_name: newAdminForm.full_name.trim() || 'MediNear Admin',
                      }),
                    });
                    setNewAdminForm({
                      full_name: '',
                      email: '',
                      password: '',
                      confirm_password: '',
                    });
                    showToast(
                      'success',
                      'Administrator created. They must set a new password on first sign-in.'
                    );
                    void loadAdmins();
                  } catch (err) {
                    showToast(
                      'error',
                      err instanceof Error ? err.message : 'Could not create administrator.'
                    );
                  } finally {
                    setAdminActionBusy(false);
                  }
                }}
                className="space-y-4 pt-1 border-t border-[rgba(17,24,39,0.08)]"
              >
                <div className="text-xs font-medium text-[#4b5565]">Create another admin</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">Name</label>
                    <input
                      type="text"
                      required
                      value={newAdminForm.full_name}
                      onChange={(e) =>
                        setNewAdminForm({ ...newAdminForm, full_name: e.target.value })
                      }
                      placeholder="Ops lead"
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">Email</label>
                    <input
                      type="email"
                      required
                      value={newAdminForm.email}
                      onChange={(e) =>
                        setNewAdminForm({ ...newAdminForm, email: e.target.value })
                      }
                      placeholder="admin2@medinear.app"
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                      Temporary password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={newAdminForm.password}
                      onChange={(e) =>
                        setNewAdminForm({ ...newAdminForm, password: e.target.value })
                      }
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4b5565] mb-1.5">
                      Confirm password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={newAdminForm.confirm_password}
                      onChange={(e) =>
                        setNewAdminForm({ ...newAdminForm, confirm_password: e.target.value })
                      }
                      className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={adminActionBusy}
                  className="h-10 px-5 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] disabled:opacity-60 rounded-[10px]"
                >
                  {adminActionBusy ? 'Creating…' : 'Create administrator'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
