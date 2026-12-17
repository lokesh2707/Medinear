import { useEffect, useState, useCallback } from 'react';
import {
  Search,
  ScanBarcode,
  MapPin,
  ShieldCheck,
  Clock,
  Star,
  AlertTriangle,
  ArrowRight,
  Bell,
  User as UserIcon,
  CalendarClock,
  Scale,
  CheckCircle2,
  X,
  Sparkles,
  LayoutDashboard,
  BookOpen,
  RefreshCw,
  History,
  Phone,
  Navigation,
  Package,
} from 'lucide-react';
import { apiRequest, formatRelativeTime, formatCountdown } from '../lib/api';
import { compressPrescriptionImage } from '../lib/imageUtils';
import type {
  Category,
  HeatmapZone,
  InventoryListing,
  MedicineAlternative,
  MedicineSummary,
  NotificationItem,
  PharmacySummary,
  ReservationRecord,
  StructuredAddressFields,
  UserProfile,
} from '../types';
import { PharmacyMapView } from './PharmacyMapView';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { QrCodeView } from './QrCodeView';
import {
  AddressLocationPicker,
  type ConfirmedLocationValue,
} from './AddressLocationPicker';
import { isValidCoordinate } from './LeafletMapCore';
import { PortalTabBar } from './PortalTabBar';

interface CustomerPortalProps {
  user: UserProfile | null;
  onRequestAuth: (role: 'customer' | 'pharmacy' | 'admin') => void;
  onProfileUpdated: (user: UserProfile) => void;
  openProfileNonce?: number;
}

type CustomerTab =
  | 'dashboard'
  | 'discover'
  | 'map'
  | 'compare'
  | 'alternatives'
  | 'reservations'
  | 'notifications'
  | 'profile';

type ReservationListFilter = 'active' | 'history' | 'all';

export function CustomerPortal({
  user,
  onRequestAuth,
  onProfileUpdated,
  openProfileNonce = 0,
}: CustomerPortalProps) {
  const [activeTab, setActiveTab] = useState<CustomerTab>(
    user && user.role === 'customer' ? 'dashboard' : 'discover'
  );

  useEffect(() => {
    if (openProfileNonce > 0) {
      setActiveTab('profile');
    }
  }, [openProfileNonce]);
  const [overviewStats, setOverviewStats] = useState<any>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [medicines, setMedicines] = useState<MedicineSummary[]>([]);
  const [pharmacies, setPharmacies] = useState<PharmacySummary[]>([]);
  const [heatmapZones, setHeatmapZones] = useState<HeatmapZone[]>([]);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [rxFilter, setRxFilter] = useState<'all' | 'rx' | 'otc'>('all');
  const [medicineSort, setMedicineSort] = useState<
    'top' | 'price_asc' | 'price_desc' | 'nearest' | 'available'
  >('top');
  const [radiusKm, setRadiusKm] = useState<number>(() =>
    user?.preferred_radius_km && user.preferred_radius_km > 0 ? user.preferred_radius_km : 0
  ); // 0 = show all verified regions by default
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(() =>
    user && isValidCoordinate(user.lat, user.lng)
      ? { lat: user.lat as number, lng: user.lng as number }
      : null
  );
  const [locationNotice, setLocationNotice] = useState('');

  // Selected medicine detail drawer/panel
  const [selectedMedicineId, setSelectedMedicineId] = useState<string | null>(null);
  const [medicineDetail, setMedicineDetail] = useState<{
    medicine: MedicineSummary & { generic_description?: string };
    listings: InventoryListing[];
    alternatives: MedicineAlternative[];
    recommendations: {
      bestOverall: InventoryListing | null;
      lowestPricePick: InventoryListing | null;
      nearestVerified: InventoryListing | null;
      bestGenericAlternative: MedicineAlternative | null;
    };
  } | null>(null);
  const [listingSort, setListingSort] = useState<'smart' | 'price' | 'distance' | 'freshness'>('smart');

  // Selected pharmacy inspection modal
  const [inspectPharmacyId, setInspectPharmacyId] = useState<string | null>(null);
  const [pharmacyDetail, setPharmacyDetail] = useState<{
    pharmacy: PharmacySummary;
    inventory: any[];
    reviews: any[];
  } | null>(null);

  // Reservation, Dispute, Review forms
  const [reserveTarget, setReserveTarget] = useState<{
    inventoryId: string;
    brandName: string;
    pharmacyName: string;
    unitPrice: number;
    availableQty: number;
  } | null>(null);
  const [reserveQty, setReserveQty] = useState(1);
  const [reserveNotes, setReserveNotes] = useState('');
  const [reservePrescriptionImage, setReservePrescriptionImage] = useState('');
  const [disputeTarget, setDisputeTarget] = useState<{
    inventoryId: string;
    brandName: string;
    pharmacyName: string;
  } | null>(null);
  const [disputeReason, setDisputeReason] = useState('Out of Stock at Counter');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Customer personal records
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [myDisputes, setMyDisputes] = useState<any[]>([]);
  const [selectedQrReservation, setSelectedQrReservation] = useState<ReservationRecord | null>(null);
  const [selectedReservationId, setSelectedReservationId] = useState<string | null>(null);
  const [reservationListFilter, setReservationListFilter] = useState<ReservationListFilter>('all');
  const [showPickupInfo, setShowPickupInfo] = useState(false);
  const [alternativesQuery, setAlternativesQuery] = useState('');
  const [alternativesFocusId, setAlternativesFocusId] = useState<string | null>(null);

  // Advanced Pharmacy Comparison state
  const [comparePharmacyIds, setComparePharmacyIds] = useState<string[]>([]);
  const [compareBasketIds, setCompareBasketIds] = useState<string[]>([]);
  const [comparisonMatrix, setComparisonMatrix] = useState<any[]>([]);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_radius_km: user?.preferred_radius_km || 10,
    allergies: user?.allergies || '',
  });
  const [profileAddress, setProfileAddress] = useState<StructuredAddressFields>({
    country: user?.country || '',
    state: user?.state || '',
    city: user?.city || '',
    area: user?.area || '',
    street: user?.address || '',
    pin_code: user?.pin_code || '',
  });
  const [profileLocation, setProfileLocation] = useState<ConfirmedLocationValue>({
    lat: user && isValidCoordinate(user.lat, user.lng) ? user.lat : null,
    lng: user && isValidCoordinate(user.lat, user.lng) ? user.lng : null,
    resolved_address: user?.resolved_address || '',
    confirmed: Boolean(user && isValidCoordinate(user.lat, user.lng)),
  });

  const [scannerOpen, setScannerOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [, setClockTick] = useState(0);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    const id = window.setInterval(() => setClockTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        phone: user.phone || '',
        preferred_radius_km: user.preferred_radius_km || 10,
        allergies: user.allergies || '',
      });
      setProfileAddress({
        country: user.country || '',
        state: user.state || '',
        city: user.city || '',
        area: user.area || '',
        street: user.address || '',
        pin_code: user.pin_code || '',
      });
      const hasCoords = isValidCoordinate(user.lat, user.lng);
      setProfileLocation({
        lat: hasCoords ? user.lat : null,
        lng: hasCoords ? user.lng : null,
        resolved_address: user.resolved_address || '',
        confirmed: hasCoords,
      });
      if (hasCoords) {
        setUserLocation({ lat: user.lat!, lng: user.lng! });
      }
      if (user.preferred_radius_km && user.preferred_radius_km > 0) {
        setRadiusKm(user.preferred_radius_km);
      }
    }
  }, [user]);

  const loadCoreCatalog = useCallback(async () => {
    try {
      const locQs = userLocation ? `&lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
      const radiusQs = radiusKm > 0 && userLocation ? `&radius=${radiusKm}` : '';
      const [ov, meds, phms, hm] = await Promise.all([
        apiRequest('/api/overview'),
        apiRequest(
          `/api/medicines?q=${encodeURIComponent(searchQuery)}&category=${encodeURIComponent(
            selectedCategory
          )}&rx=${rxFilter}&sort=${medicineSort}${locQs}`
        ),
        apiRequest(
          `/api/pharmacies?q=${encodeURIComponent(searchQuery)}${locQs}${radiusQs}${
            selectedMedicineId ? `&medicineId=${encodeURIComponent(selectedMedicineId)}` : ''
          }`
        ),
        apiRequest(
          `/api/heatmap?categoryId=${encodeURIComponent(selectedCategory)}${
            selectedMedicineId ? `&medicineId=${encodeURIComponent(selectedMedicineId)}` : ''
          }`
        ),
      ]);

      setOverviewStats(ov.stats);
      setCategories(ov.categories || []);
      setMedicines(meds.medicines || []);
      setPharmacies(phms.pharmacies || []);
      setHeatmapZones(hm.zones || []);

      if (comparePharmacyIds.length === 0 && phms.pharmacies?.length >= 2) {
        setComparePharmacyIds(phms.pharmacies.slice(0, 3).map((p: PharmacySummary) => p.id));
      }
      if (compareBasketIds.length === 0 && meds.medicines?.length >= 3) {
        setCompareBasketIds(meds.medicines.slice(0, 3).map((m: MedicineSummary) => m.id));
      }
    } catch {
      // handled gracefully
    }
  }, [searchQuery, selectedCategory, rxFilter, medicineSort, userLocation?.lat, userLocation?.lng, radiusKm, selectedMedicineId]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void loadCoreCatalog();
    }, 150);
    return () => window.clearTimeout(handle);
  }, [loadCoreCatalog]);

  const loadCustomerRecords = useCallback(async () => {
    if (!user || user.role !== 'customer') return;
    try {
      const [resData, notifData, dispData] = await Promise.all([
        apiRequest('/api/reservations'),
        apiRequest('/api/auth/notifications'),
        apiRequest('/api/disputes/mine'),
      ]);
      setReservations(resData.reservations || []);
      setNotifications(notifData.notifications || []);
      setMyDisputes(dispData.disputes || []);
    } catch {
      // ignore if signed out
    }
  }, [user]);

  useEffect(() => {
    void loadCustomerRecords();
  }, [loadCustomerRecords]);

  useEffect(() => {
    if (!selectedMedicineId) {
      setMedicineDetail(null);
      return;
    }
    const locQs = userLocation ? `?lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
    apiRequest(`/api/medicines/${encodeURIComponent(selectedMedicineId)}${locQs}`)
      .then(setMedicineDetail)
      .catch(() => setMedicineDetail(null));
  }, [selectedMedicineId, userLocation?.lat, userLocation?.lng]);

  useEffect(() => {
    if (!inspectPharmacyId) {
      setPharmacyDetail(null);
      return;
    }
    apiRequest(`/api/pharmacies/${encodeURIComponent(inspectPharmacyId)}`)
      .then(setPharmacyDetail)
      .catch(() => setPharmacyDetail(null));
  }, [inspectPharmacyId]);

  useEffect(() => {
    if (activeTab !== 'compare' || comparePharmacyIds.length === 0) return;
    const locQs = userLocation ? `&lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
    apiRequest(
      `/api/pharmacies/compare?ids=${encodeURIComponent(
        comparePharmacyIds.join(',')
      )}&medicineIds=${encodeURIComponent(compareBasketIds.join(','))}${locQs}`
    )
      .then((res) => setComparisonMatrix(res.comparison || []))
      .catch(() => setComparisonMatrix([]));
  }, [activeTab, comparePharmacyIds, compareBasketIds, userLocation?.lat, userLocation?.lng]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice(
        'Browser geolocation is unavailable on this device. Set your default address in Customer Profile to locate nearby pharmacies.'
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocationNotice('Updated nearby pharmacy map and distances using your device location.');
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setLocationNotice(
            'Browser location permission was denied. Showing all verified pharmacies—you can set your address in Customer Profile instead.'
          );
        } else {
          setLocationNotice(
            'Could not determine device location. Showing verified pharmacies across available areas.'
          );
        }
      },
      { timeout: 8000 }
    );
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveTarget) return;
    if (!user || user.role !== 'customer') {
      onRequestAuth('customer');
      return;
    }
    try {
      const res = await apiRequest('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          inventory_id: reserveTarget.inventoryId,
          quantity: reserveQty,
          notes: reserveNotes,
          prescription_image: reservePrescriptionImage,
        }),
      });
      setReserveTarget(null);
      setReserveQty(1);
      setReserveNotes('');
      setReservePrescriptionImage('');
      showToast('success', `Stock locked under code ${res.reservation.code}`);
      setSelectedQrReservation(res.reservation);
      setSelectedReservationId(res.reservation.id);
      setShowPickupInfo(true);
      setReservationListFilter('active');
      setActiveTab('reservations');
      await Promise.all([loadCoreCatalog(), loadCustomerRecords()]);
      if (selectedMedicineId) {
        const locQs = userLocation ? `?lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
        const refreshed = await apiRequest(
          `/api/medicines/${encodeURIComponent(selectedMedicineId)}${locQs}`
        );
        setMedicineDetail(refreshed);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Reservation failed.');
    }
  };

  const handleCancelReservation = async (id: string) => {
    try {
      await apiRequest(`/api/reservations/${id}/cancel`, { method: 'POST' });
      showToast('success', 'Reservation cancelled and locked stock released.');
      if (selectedReservationId === id) {
        setSelectedReservationId(null);
        setShowPickupInfo(false);
      }
      if (selectedQrReservation?.id === id) {
        setSelectedQrReservation(null);
      }
      await Promise.all([loadCoreCatalog(), loadCustomerRecords()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not cancel reservation.');
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget) return;
    if (!user || user.role !== 'customer') {
      onRequestAuth('customer');
      return;
    }
    try {
      await apiRequest('/api/disputes', {
        method: 'POST',
        body: JSON.stringify({
          inventory_id: disputeTarget.inventoryId,
          reason: disputeReason,
          details: disputeDetails,
        }),
      });
      setDisputeTarget(null);
      setDisputeDetails('');
      showToast('success', 'Stock dispute logged. StockProof flagged this listing for audit.');
      await Promise.all([loadCoreCatalog(), loadCustomerRecords()]);
      if (selectedMedicineId) {
        const locQs = userLocation ? `?lat=${userLocation.lat}&lng=${userLocation.lng}` : '';
        const refreshed = await apiRequest(
          `/api/medicines/${encodeURIComponent(selectedMedicineId)}${locQs}`
        );
        setMedicineDetail(refreshed);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to file dispute.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectPharmacyId) return;
    if (!user || user.role !== 'customer') {
      onRequestAuth('customer');
      return;
    }
    try {
      await apiRequest(`/api/pharmacies/${inspectPharmacyId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      setReviewComment('');
      showToast('success', 'Thank you for rating this pharmacy.');
      const refreshed = await apiRequest(`/api/pharmacies/${inspectPharmacyId}`);
      setPharmacyDetail(refreshed);
      void loadCoreCatalog();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not post review.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasAddressInput = Object.values(profileAddress).some((v) => v.trim().length > 0);
    if (hasAddressInput && profileLocation.lat !== null && !profileLocation.confirmed) {
      showToast('error', 'Click "Confirm Location" on the map before saving your updated address.');
      return;
    }

    try {
      const payload: Record<string, unknown> = {
        ...profileForm,
        address: profileAddress.street.trim() || [profileAddress.area, profileAddress.city].filter(Boolean).join(', '),
        area: profileAddress.area.trim(),
        city: profileAddress.city.trim(),
        state: profileAddress.state.trim(),
        country: profileAddress.country.trim(),
        pin_code: profileAddress.pin_code.trim(),
      };
      if (profileLocation.confirmed && isValidCoordinate(profileLocation.lat, profileLocation.lng)) {
        payload.lat = profileLocation.lat;
        payload.lng = profileLocation.lng;
        payload.resolved_address = profileLocation.resolved_address;
      }

      const res = await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onProfileUpdated(res.user);
      if (isValidCoordinate(res.user?.lat, res.user?.lng)) {
        setUserLocation({ lat: res.user.lat, lng: res.user.lng });
      }
      showToast('success', 'Customer profile and confirmed location updated.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const sortedListings = medicineDetail
    ? [...medicineDetail.listings].sort((a, b) => {
        if (listingSort === 'price') return a.price - b.price;
        if (listingSort === 'distance') return a.distance_km - b.distance_km;
        if (listingSort === 'freshness') return b.freshness.score - a.freshness.score;
        return b.smart_rank_score - a.smart_rank_score;
      })
    : [];

  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  const activeReservations = reservations.filter(
    (r) => r.status === 'pending' || r.status === 'confirmed'
  );
  const historyReservations = reservations.filter(
    (r) => r.status === 'fulfilled' || r.status === 'cancelled' || r.status === 'expired'
  );
  const filteredReservations =
    reservationListFilter === 'active'
      ? activeReservations
      : reservationListFilter === 'history'
      ? historyReservations
      : reservations;

  const selectedReservationDetail = selectedReservationId
    ? reservations.find((r) => r.id === selectedReservationId) ||
      (selectedQrReservation?.id === selectedReservationId ? selectedQrReservation : null)
    : null;

  const openReservationDetail = (reservation: ReservationRecord, pickup = false) => {
    setSelectedReservationId(reservation.id);
    setSelectedQrReservation(reservation);
    setShowPickupInfo(pickup);
    setActiveTab('reservations');
  };

  const goToDashboardDestination = (tab: CustomerTab, opts?: { history?: boolean }) => {
    setActiveTab(tab);
    if (tab !== 'discover' && tab !== 'alternatives') {
      setSelectedMedicineId(null);
    }
    if (tab === 'reservations') {
      setReservationListFilter(opts?.history ? 'history' : 'active');
      if (!opts?.history) {
        setSelectedReservationId(null);
        setShowPickupInfo(false);
      }
    }
  };

  const alternativesSource =
    alternativesFocusId && medicineDetail && medicineDetail.medicine.id === alternativesFocusId
      ? medicineDetail
      : null;

  const alternativesCandidates = medicines.filter((m) => {
    if (!alternativesQuery.trim()) return m.alternatives_count > 0;
    const q = alternativesQuery.trim().toLowerCase();
    return (
      m.brand_name.toLowerCase().includes(q) ||
      m.molecule_name.toLowerCase().includes(q) ||
      m.category_name.toLowerCase().includes(q)
    );
  });

  const customerTabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'discover', label: 'Medicine Search', icon: Search },
    { id: 'map', label: 'Nearby Pharmacies', icon: MapPin },
    { id: 'alternatives', label: 'Alternatives', icon: RefreshCw },
    { id: 'compare', label: 'Compare Pharmacies', icon: Scale },
    {
      id: 'reservations',
      label: 'Reservations',
      icon: CalendarClock,
      count: reservations.length || null,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      count: unreadNotifs || null,
      attention: unreadNotifs > 0,
    },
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

      <div className="flex flex-col gap-3 min-w-0">
        <PortalTabBar
          tabs={customerTabs}
          activeId={activeTab}
          onChange={(id) => {
            setActiveTab(id as CustomerTab);
            if (id !== 'discover' && id !== 'alternatives' && id !== 'map') {
              setSelectedMedicineId(null);
            }
            if (id === 'reservations' && reservationListFilter === 'all') {
              setReservationListFilter('all');
            }
          }}
        />
      </div>

      {/* Customer Dashboard — primary hub from the customer E2E flow */}
      {activeTab === 'dashboard' && (
        <section className="space-y-6">
          <div className="mn-panel p-6 sm:p-8 space-y-3">
            <div className="mn-verified-mark">StockProof network</div>
            <h1 className="text-2xl font-medium text-[#111827] tracking-tight">
              Customer dashboard
            </h1>
            <p className="text-sm text-[#4b5565] max-w-2xl leading-relaxed">
              Search medicines, browse the catalogue, find nearby pharmacies, compare alternatives, manage reservations, and update your profile
            </p>
            {activeReservations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  openReservationDetail(activeReservations[0], true);
                  setReservationListFilter('active');
                }}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#0f766e] hover:underline"
              >
                <Clock className="w-4 h-4" strokeWidth={1.5} />
                {activeReservations.length} active reservation
                {activeReservations.length > 1 ? 's' : ''} — view pickup info
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                {
                  title: 'Search Medicines',
                  desc: 'Find brands, molecules, or scan a barcode, then open medicine details.',
                  icon: Search,
                  action: () => goToDashboardDestination('discover'),
                },
                {
                  title: 'Browse Medicine Catalogue',
                  desc: 'Explore categories and OTC / Rx listings with live verified pricing.',
                  icon: BookOpen,
                  action: () => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                    goToDashboardDestination('discover');
                  },
                },
                {
                  title: 'Nearby Pharmacies',
                  desc: 'Map verified pharmacies, inspect inventory, and reserve from pharmacy details.',
                  icon: MapPin,
                  action: () => goToDashboardDestination('map'),
                },
                {
                  title: 'Medicine Alternatives',
                  desc: 'Compare generic and therapeutic equivalents before you reserve.',
                  icon: RefreshCw,
                  action: () => goToDashboardDestination('alternatives'),
                },
                {
                  title: 'My Reservations',
                  desc: 'Track active stock locks, open reservation details, and show pickup QR.',
                  icon: CalendarClock,
                  action: () => goToDashboardDestination('reservations'),
                },
                {
                  title: 'Reservation History',
                  desc: 'Review fulfilled, cancelled, and expired pickup records.',
                  icon: History,
                  action: () => goToDashboardDestination('reservations', { history: true }),
                },
                {
                  title: 'My Profile',
                  desc: 'Update address, preferred search radius, allergies, and contact details.',
                  icon: UserIcon,
                  action: () => goToDashboardDestination('profile'),
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.action}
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

          {overviewStats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Verified Pharmacies</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {overviewStats.verifiedPharmacies}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Fresh StockProof Ratio</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
                  {overviewStats.freshStockProofRatio}%
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Your Active Locks</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {activeReservations.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Unread Alerts</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {unreadNotifs}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Editorial Hero Split (2-column balanced stretch + full-width KPI strip below) */}
      {activeTab === 'discover' && !selectedMedicineId && (
        <section className="space-y-4">
          <div className="mn-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="mn-verified-mark">
                  StockProof verified · San Francisco
                </div>
                <h1 className="text-3xl sm:text-4xl font-medium text-[#111827] tracking-tight leading-[1.15]">
                  Verify medicine stock before you leave home
                </h1>
                <p className="text-sm sm:text-base text-[#4b5565] leading-relaxed max-w-xl">
                  Compare live pharmacy prices, inspect pharmacist confirmation timestamps, discover exact generic alternatives, and lock your pickup with a QR-verified reservation.
                </p>
              </div>

              {/* Search & Barcode Bar */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search brand, generic molecule, or barcode (e.g. Atorvastatin, Metformin)..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <ScanBarcode className="w-4 h-4" />
                    Scan Barcode
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Quick search:</span>
                  {['Atorvastatin', 'AugmaShield', 'Metformin', 'Inhaler', 'FeverEase'].map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setSearchQuery(term)}
                      className="text-slate-700 hover:text-teal-700 underline underline-offset-2"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[240px] bg-slate-100">
              <img
                src="/src/assets/images/hero_modern_pharmacy_1796625629163.jpg"
                alt="Modern clinical pharmacy counter with organized apothecary shelving and pharmacist verifying prescriptions"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent flex items-end p-5">
                <div className="text-white text-xs space-y-0.5">
                  <div className="font-semibold">Live StockProof Freshness Protocol</div>
                  <div className="text-slate-200">
                    Reservations atomically lock inventory and release automatically if uncollected.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Full-Width KPI Proof Strip */}
          {overviewStats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Verified Pharmacies</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {overviewStats.verifiedPharmacies}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">Licensed &amp; audited partners</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Fresh StockProof Ratio</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
                  {overviewStats.freshStockProofRatio}%
                </div>
                <div className="text-xs text-slate-500 mt-0.5">Confirmed within 2h window</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Unlocked Units Ready</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {overviewStats.totalAvailableUnits}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">Across {overviewStats.totalInventorySkus} live SKUs</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">Active Stock Locks</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {overviewStats.activeReservations}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{overviewStats.totalLockedUnits} units reserved for pickup</div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 1: MEDICINE SEARCH, CATEGORIES, PRICE COMPARISON & ALTERNATIVES */}
      {activeTab === 'discover' && (
        <div className="space-y-6">
          {selectedMedicineId && medicineDetail ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedMedicineId(null)}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  &larr; Back to all medicines
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-teal-700"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  View on Pharmacy Map &amp; Heatmap
                </button>
              </div>

              {/* Medicine Overview Header */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{medicineDetail.medicine.category_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{medicineDetail.medicine.rx_required ? 'Prescription (Rx)' : 'Over-the-Counter'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">EAN {medicineDetail.medicine.barcode}</span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900">
                      {medicineDetail.medicine.brand_name}
                    </h2>
                    <p className="text-sm text-slate-600">
                      Active molecule: <span className="font-medium text-slate-900">{medicineDetail.medicine.molecule_name}</span> · {medicineDetail.medicine.strength} · {medicineDetail.medicine.dosage_form} ({medicineDetail.medicine.pack_size})
                    </p>
                    <p className="text-xs text-slate-500 max-w-2xl">
                      {medicineDetail.medicine.description} — Manufactured by {medicineDetail.medicine.manufacturer}.
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-slate-500">Standard MRP</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                      ${medicineDetail.medicine.mrp.toFixed(2)}
                    </div>
                    <div className="text-xs text-teal-700 font-medium mt-0.5">
                      {medicineDetail.listings.filter((l) => l.available_qty > 0).length} verified pharmacies in stock
                    </div>
                  </div>
                </div>

                {/* Smart Medicine Recommendations (Advanced Feature 3) */}
                {(medicineDetail.recommendations.bestOverall ||
                  medicineDetail.recommendations.bestGenericAlternative) && (
                  <div className="pt-4 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-3">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                      Smart Medicine Recommendations
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {medicineDetail.recommendations.bestOverall && (
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                          <div className="text-xs font-semibold text-teal-700">Best Verified Overall</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {medicineDetail.recommendations.bestOverall.parent_org_name}
                          </div>
                          <div className="text-xs text-slate-600 font-mono tabular-nums">
                            ${medicineDetail.recommendations.bestOverall.price.toFixed(2)} ·{' '}
                            {medicineDetail.recommendations.bestOverall.freshness.label} ·{' '}
                            {medicineDetail.recommendations.bestOverall.distance_km} km
                          </div>
                        </div>
                      )}

                      {medicineDetail.recommendations.lowestPricePick && (
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                          <div className="text-xs font-semibold text-slate-800">Lowest Price Nearby</div>
                          <div className="text-sm font-semibold text-slate-900">
                            {medicineDetail.recommendations.lowestPricePick.parent_org_name}
                          </div>
                          <div className="text-xs text-slate-600 font-mono tabular-nums">
                            ${medicineDetail.recommendations.lowestPricePick.price.toFixed(2)} (Save $
                            {Math.max(0, medicineDetail.recommendations.lowestPricePick.savings).toFixed(2)})
                          </div>
                        </div>
                      )}

                      {medicineDetail.recommendations.bestGenericAlternative && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMedicineId(
                              medicineDetail.recommendations.bestGenericAlternative!.id
                            )
                          }
                          className="text-left p-3.5 bg-teal-50/50 border border-teal-200 rounded-lg hover:border-teal-400 transition-colors space-y-1"
                        >
                          <div className="text-xs font-semibold text-teal-800">
                            Smart Generic Savings Option &rarr;
                          </div>
                          <div className="text-sm font-semibold text-slate-900">
                            {medicineDetail.recommendations.bestGenericAlternative.brand_name}
                          </div>
                          <div className="text-xs text-teal-800 font-mono tabular-nums">
                            From ${medicineDetail.recommendations.bestGenericAlternative.lowest_price.toFixed(2)} · Save $
                            {medicineDetail.recommendations.bestGenericAlternative.estimated_savings.toFixed(2)}
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Price Comparison & StockProof Verification Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Price Comparison &amp; StockProof Availability
                    </h3>
                    <p className="text-xs text-slate-500">
                      Compare real-time pharmacy pricing, unlocked units, freshness timestamps, and reliability scores
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                    {(
                      [
                        { id: 'smart', label: 'Recommended' },
                        { id: 'price', label: 'Lowest Price' },
                        { id: 'distance', label: 'Nearest' },
                        { id: 'freshness', label: 'Freshest StockProof' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setListingSort(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                          listingSort === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {sortedListings.map((l) => {
                    const freshTone =
                      l.freshness.label === 'Fresh'
                        ? 'text-emerald-700'
                        : l.freshness.label === 'Aging'
                        ? 'text-amber-700'
                        : 'text-red-700';

                    return (
                      <div
                        key={l.id}
                        className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectPharmacyId(l.pharmacy_id)}
                              className="text-base font-semibold text-slate-900 hover:text-teal-700"
                            >
                              {l.parent_org_name} — {l.branch_name}
                            </button>
                            <span className="text-xs text-slate-500 font-mono tabular-nums">
                              · {l.distance_km} km · ★ {l.rating_avg} ({l.review_count})
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {l.address} ({l.neighborhood}) · {l.hours}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                            <span className={`font-semibold inline-flex items-center gap-1 ${freshTone}`}>
                              <ShieldCheck className="w-3.5 h-3.5" />
                              StockProof {l.freshness.label} ({l.freshness.score}%)
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              Verified {formatRelativeTime(l.verified_at)} by {l.verified_by}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums text-slate-700">
                              Reliability {l.reliability_score}/100
                            </span>
                            {l.confirmation_status === 'disputed' && (
                              <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Disputed Listing
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-5 shrink-0">
                          <div className="text-right font-mono tabular-nums">
                            <div className="text-xl font-bold text-slate-900">${l.price.toFixed(2)}</div>
                            <div className="text-xs text-slate-500">
                              {l.savings > 0 ? (
                                <span className="text-emerald-700">Save ${l.savings.toFixed(2)} vs MRP</span>
                              ) : l.savings < 0 ? (
                                <span className="text-red-600">+${Math.abs(l.savings).toFixed(2)} above MRP</span>
                              ) : (
                                'At MRP'
                              )}
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums min-w-[100px]">
                            <div className="text-sm font-semibold text-slate-900">
                              {l.available_qty} unlocked
                            </div>
                            <div className="text-xs text-slate-500">
                              {l.locked_qty} locked · {l.total_qty} total
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={l.available_qty <= 0}
                              onClick={() => {
                                if (!user || user.role !== 'customer') {
                                  onRequestAuth('customer');
                                  return;
                                }
                                setReserveTarget({
                                  inventoryId: l.inventory_id || l.id,
                                  brandName: medicineDetail.medicine.brand_name,
                                  pharmacyName: `${l.parent_org_name} (${l.branch_name})`,
                                  unitPrice: l.price,
                                  availableQty: l.available_qty,
                                });
                                setReserveQty(1);
                              }}
                              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-40 whitespace-nowrap"
                            >
                              {l.available_qty > 0 ? 'Reserve & Lock' : 'Out of Stock'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!user || user.role !== 'customer') {
                                  onRequestAuth('customer');
                                  return;
                                }
                                setDisputeTarget({
                                  inventoryId: l.inventory_id || l.id,
                                  brandName: medicineDetail.medicine.brand_name,
                                  pharmacyName: `${l.parent_org_name} (${l.branch_name})`,
                                });
                              }}
                              className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-200 rounded-lg hover:border-red-200 whitespace-nowrap"
                            >
                              Report Issue
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Medicine Alternative Finder (Customer Feature 12) */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Medicine Alternative Finder
                  </h3>
                  <p className="text-xs text-slate-500">
                    Verified exact generic and therapeutic alternatives mapped by active molecule
                  </p>
                </div>

                {medicineDetail.alternatives.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No direct alternative mappings registered for this item yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {medicineDetail.alternatives.map((alt) => (
                      <div
                        key={alt.id}
                        className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4 hover:border-teal-500 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-medium text-teal-700">
                            {alt.equivalence_type} · {alt.molecule_name}
                          </div>
                          <div className="text-sm font-semibold text-slate-900">
                            {alt.brand_name} ({alt.strength})
                          </div>
                          <p className="text-xs text-slate-500">{alt.notes}</p>
                          <div className="text-xs font-mono tabular-nums text-slate-700 pt-1">
                            From ${alt.lowest_price.toFixed(2)} · {alt.pharmacies_available} pharmacies in stock
                            {alt.estimated_savings > 0 && (
                              <span className="text-emerald-700 font-semibold">
                                {' '}
                                · Save ${alt.estimated_savings.toFixed(2)}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedMedicineId(alt.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50 whitespace-nowrap shrink-0"
                        >
                          Compare
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Medicine Search & Category Catalog View */
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      selectedCategory === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    All Categories
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedCategory === cat.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={medicineSort}
                    onChange={(e) =>
                      setMedicineSort(
                        e.target.value as 'top' | 'price_asc' | 'price_desc' | 'nearest' | 'available'
                      )
                    }
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
                    aria-label="Sort medicines"
                  >
                    <option value="top">Top Recommended (Smart)</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="nearest">Nearest Pharmacy</option>
                    <option value="available">Most Stock Available</option>
                  </select>
                  <select
                    value={rxFilter}
                    onChange={(e) => setRxFilter(e.target.value as 'all' | 'rx' | 'otc')}
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
                    aria-label="Filter by prescription requirement"
                  >
                    <option value="all">All Rx &amp; OTC</option>
                    <option value="rx">Prescription (Rx)</option>
                    <option value="otc">Over-the-Counter (OTC)</option>
                  </select>
                </div>
              </div>

              {/* Medicine Cards Grid */}
              {medicines.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-900">No medicines match your current search.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setRxFilter('all');
                    }}
                    className="text-xs font-medium text-teal-700 hover:underline"
                  >
                    Reset search &amp; filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {medicines.map((med, idx) => (
                    <div
                      key={med.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-teal-500 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            {medicineSort === 'top' && idx < 3 && med.pharmacies_in_stock > 0 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-teal-50 text-teal-700 border border-teal-200">
                                Top Pick
                              </span>
                            )}
                            <span>
                              {med.category_name} · {med.rx_required ? 'Rx' : 'OTC'}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[11px]">{med.strength}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{med.brand_name}</h3>
                        <p className="text-xs text-slate-600">{med.molecule_name}</p>
                        <p className="text-xs text-slate-500 line-clamp-2">{med.description}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-3">
                        <div className="flex items-end justify-between">
                          <div>
                            <div className="text-[11px] text-slate-500">Lowest verified price</div>
                            <div className="flex items-baseline gap-2 font-mono tabular-nums">
                              <span className="text-lg font-bold text-slate-900">
                                {med.lowest_price !== null ? `$${med.lowest_price.toFixed(2)}` : 'N/A'}
                              </span>
                              <span className="text-xs text-slate-400 line-through">
                                ${med.mrp.toFixed(2)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right text-xs font-mono tabular-nums">
                            <div className="font-semibold text-teal-700">
                              {med.pharmacies_in_stock} pharmacies
                            </div>
                            <div className="text-slate-500">
                              {med.total_available_units} units · {med.nearest_km ?? '-'} km
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            {med.fresh_verified_count} fresh StockProof · {med.alternatives_count} alternatives
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedMedicineId(med.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Compare &amp; Reserve
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE PHARMACY MAP, NEARBY FINDER & AREA HEATMAP */}
      {activeTab === 'map' && (
        <div className="space-y-6">
          {locationNotice && (
            <div className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 flex items-center justify-between">
              <span>{locationNotice}</span>
              <button type="button" onClick={() => setLocationNotice('')} className="text-slate-500 hover:text-slate-800">
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-medium text-slate-700">Filter by Medicine:</label>
              <select
                value={selectedMedicineId || ''}
                onChange={(e) => setSelectedMedicineId(e.target.value || null)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                <option value="">All Verified Stock</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brand_name} ({m.strength})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-600">Search Radius:</label>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
              >
                <option value={0}>All Verified Areas</option>
                <option value={5}>5 km</option>
                <option value={10}>10 km</option>
                <option value={15}>15 km</option>
                <option value={30}>30 km</option>
                <option value={100}>100 km</option>
              </select>
            </div>
          </div>

          <PharmacyMapView
            pharmacies={pharmacies}
            heatmapZones={heatmapZones}
            userLocation={userLocation}
            onUseMyLocation={handleUseMyLocation}
            onSelectPharmacy={(p) => setInspectPharmacyId(p.id)}
            selectedMedicineName={
              medicines.find((m) => m.id === selectedMedicineId)?.brand_name || null
            }
          />

          {/* Nearby Pharmacies List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Nearby Verified Pharmacies ({pharmacies.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {pharmacies.map((p) => (
                <div
                  key={p.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-slate-900">
                        {p.parent_org_name} — {p.branch_name}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {p.distance_km !== null && p.distance_km !== undefined
                          ? `· ${p.distance_km} km `
                          : p.has_valid_location === false
                          ? '· Map coordinates unavailable '
                          : ''}
                        · ★ {p.rating_avg} ({p.review_count})
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {[p.address, p.area || p.neighborhood, p.city, p.state, p.pin_code]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      · {p.hours} · {p.phone}
                    </div>
                    <div className="text-xs text-slate-600 font-mono tabular-nums">
                      StockProof Reliability {p.reliability_score}/100 · {p.fresh_ratio}% fresh SKUs ·{' '}
                      {p.in_stock_skus}/{p.total_skus} medicines in stock
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectPharmacyId(p.id)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                    >
                      View Inventory &amp; Reviews
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: MEDICINE ALTERNATIVES (top-level entry from customer dashboard) */}
      {activeTab === 'alternatives' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Medicine Alternatives</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a medicine to discover generic and therapeutic equivalents with live pharmacy availability and estimated savings.
              </p>
            </div>
            <div className="relative max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={alternativesQuery}
                onChange={(e) => setAlternativesQuery(e.target.value)}
                placeholder="Search by brand or molecule (e.g. Atorvastatin)..."
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Choose a medicine</h3>
              {alternativesCandidates.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
                  No medicines match this alternatives search.
                </div>
              ) : (
                <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                  {alternativesCandidates.slice(0, 40).map((med) => (
                    <button
                      key={med.id}
                      type="button"
                      onClick={() => {
                        setAlternativesFocusId(med.id);
                        setSelectedMedicineId(med.id);
                      }}
                      className={`w-full text-left bg-white border rounded-xl p-4 transition-colors ${
                        alternativesFocusId === med.id
                          ? 'border-teal-500 ring-1 ring-teal-200'
                          : 'border-slate-200 hover:border-teal-400'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{med.brand_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {med.molecule_name} · {med.strength}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-teal-700 mt-1.5">
                        {med.alternatives_count} alternatives · from{' '}
                        {med.lowest_price !== null ? `$${med.lowest_price.toFixed(2)}` : 'N/A'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              {!alternativesFocusId ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  Select a medicine on the left to load StockProof-verified alternatives.
                </div>
              ) : !alternativesSource ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  Loading alternatives…
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">Reference medicine</div>
                      <h3 className="text-xl font-bold text-slate-900">
                        {alternativesSource.medicine.brand_name}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {alternativesSource.medicine.molecule_name} · {alternativesSource.medicine.strength}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMedicineId(alternativesSource.medicine.id);
                        setActiveTab('discover');
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg"
                    >
                      Open Medicine Details
                    </button>
                  </div>

                  {alternativesSource.alternatives.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No linked alternatives for this medicine yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {alternativesSource.alternatives.map((alt) => (
                        <div
                          key={alt.id}
                          className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-medium text-teal-700">
                              {alt.equivalence_type} · {alt.molecule_name}
                            </div>
                            <div className="text-sm font-semibold text-slate-900">
                              {alt.brand_name} ({alt.strength})
                            </div>
                            <p className="text-xs text-slate-500">{alt.notes}</p>
                            <div className="text-xs font-mono tabular-nums text-slate-700">
                              From ${alt.lowest_price.toFixed(2)} · {alt.pharmacies_available} pharmacies
                              {alt.estimated_savings > 0 && (
                                <span className="text-emerald-700 font-semibold">
                                  {' '}
                                  · Save ${alt.estimated_savings.toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMedicineId(alt.id);
                              setAlternativesFocusId(alt.id);
                              setActiveTab('discover');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50 whitespace-nowrap shrink-0"
                          >
                            View &amp; Reserve
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ADVANCED PHARMACY COMPARISON (Advanced Feature 7) */}
      {activeTab === 'compare' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Advanced Pharmacy Comparison Matrix</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select up to 4 pharmacies and build a prescription basket to compare total cost, StockProof reliability, freshness compliance, and distance side-by-side.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  1. Select Pharmacies to Compare ({comparePharmacyIds.length}/4)
                </div>
                <div className="space-y-1.5">
                  {pharmacies.map((p) => {
                    const checked = comparePharmacyIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center justify-between px-3 py-2 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setComparePharmacyIds((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((id) => id !== p.id)
                                  : prev.length < 4
                                  ? [...prev, p.id]
                                  : prev
                              );
                            }}
                            className="rounded border-slate-300 text-teal-600"
                          />
                          <span className="font-medium text-slate-900">
                            {p.parent_org_name} — {p.branch_name}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">{p.distance_km} km</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  2. Prescription Basket ({compareBasketIds.length} medicines)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                  {medicines.map((m) => {
                    const checked = compareBasketIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setCompareBasketIds((prev) =>
                              prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            );
                          }}
                          className="rounded border-slate-300 text-teal-600"
                        />
                        <span className="truncate text-slate-800">{m.brand_name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {comparisonMatrix.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4">Metric</th>
                    {comparisonMatrix.map((col) => (
                      <th key={col.id} className="py-3.5 px-4">
                        <div className="text-slate-900">{col.parent_org_name}</div>
                        <div className="text-[11px] font-normal text-slate-500">{col.branch_name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  <tr>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">Distance</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3 px-4 font-mono tabular-nums">{c.distance_km} km</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">StockProof Reliability</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3 px-4 font-mono tabular-nums font-semibold text-teal-700">
                        {c.reliability_score}/100
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">Average Freshness Score</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3 px-4 font-mono tabular-nums">{c.avg_freshness_score}%</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">Customer Rating</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3 px-4 font-mono tabular-nums">
                        ★ {c.rating_avg} ({c.review_count})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 text-xs font-medium text-slate-600">24/7 Pickup</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3 px-4 text-xs">{c.is_24_7 ? 'Yes — 24 Hours' : c.hours}</td>
                    ))}
                  </tr>
                  <tr className="bg-teal-50/40">
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-900">Basket Coverage</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3.5 px-4 font-mono tabular-nums font-semibold">
                        {c.basket_coverage_pct}% in stock
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-teal-50/40">
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-900">Estimated Basket Total</td>
                    {comparisonMatrix.map((c) => (
                      <td key={c.id} className="py-3.5 px-4 font-mono tabular-nums text-base font-bold text-slate-900">
                        ${Number(c.basket_total).toFixed(2)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MY RESERVATIONS → DETAILS → PICKUP INFORMATION */}
      {activeTab === 'reservations' && (
        <div className="space-y-6">
          {!user || user.role !== 'customer' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <h3 className="text-base font-semibold text-slate-900">Sign in to track your reservations</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                View active StockProof lock timers, reservation details, pickup instructions, and full history.
              </p>
              <button
                type="button"
                onClick={() => onRequestAuth('customer')}
                className="px-4 py-2 text-sm font-medium bg-teal-600 text-white rounded-lg hover:bg-teal-700"
              >
                Sign In as Customer
              </button>
            </div>
          ) : selectedReservationDetail && selectedReservationId ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setSelectedReservationId(null);
                  setShowPickupInfo(false);
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                &larr; Back to My Reservations
              </button>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500">Reservation Details</div>
                        <h2 className="text-2xl font-bold text-slate-900">
                          {selectedReservationDetail.brand_name}
                        </h2>
                        <p className="text-sm text-slate-600 mt-1">
                          Code <span className="font-mono font-semibold">{selectedReservationDetail.code}</span>
                          {' · '}
                          {selectedReservationDetail.quantity} unit
                          {selectedReservationDetail.quantity > 1 ? 's' : ''}
                          {' · '}${selectedReservationDetail.total_price.toFixed(2)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold uppercase tracking-wide rounded-md ${
                          selectedReservationDetail.status === 'fulfilled'
                            ? 'bg-emerald-50 text-emerald-700'
                            : selectedReservationDetail.status === 'confirmed'
                            ? 'bg-teal-50 text-teal-700'
                            : selectedReservationDetail.status === 'pending'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {selectedReservationDetail.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      {(
                        [
                          {
                            label: 'Created',
                            done: true,
                            at: selectedReservationDetail.created_at,
                          },
                          {
                            label: 'Pending lock',
                            done: ['pending', 'confirmed', 'fulfilled'].includes(
                              selectedReservationDetail.status
                            ),
                            at: selectedReservationDetail.created_at,
                          },
                          {
                            label: 'Confirmed',
                            done: Boolean(
                              selectedReservationDetail.confirmed_at ||
                                selectedReservationDetail.status === 'confirmed' ||
                                selectedReservationDetail.status === 'fulfilled'
                            ),
                            at: selectedReservationDetail.confirmed_at,
                          },
                          {
                            label: 'Fulfilled',
                            done: selectedReservationDetail.status === 'fulfilled',
                            at: selectedReservationDetail.fulfilled_at,
                          },
                        ] as const
                      ).map((step) => (
                        <div
                          key={step.label}
                          className={`rounded-lg border p-3 ${
                            step.done ? 'border-teal-200 bg-teal-50/40' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="font-semibold text-slate-800 inline-flex items-center gap-1">
                            {step.done ? <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" /> : null}
                            {step.label}
                          </div>
                          <div className="font-mono tabular-nums text-slate-500 mt-1">
                            {step.at ? formatRelativeTime(step.at) : '—'}
                          </div>
                        </div>
                      ))}
                    </div>

                    {(selectedReservationDetail.status === 'pending' ||
                      selectedReservationDetail.status === 'confirmed') && (
                      <div className="text-sm font-mono tabular-nums text-teal-700 font-semibold inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        {formatCountdown(selectedReservationDetail.expires_at).expired
                          ? 'Lock expired — releasing stock'
                          : `Stock lock expires in ${formatCountdown(selectedReservationDetail.expires_at).label}`}
                      </div>
                    )}

                    {selectedReservationDetail.notes && (
                      <div className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                        Notes: {selectedReservationDetail.notes}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPickupInfo(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                      >
                        <Package className="w-3.5 h-3.5" />
                        Pickup Information
                      </button>
                      {(selectedReservationDetail.status === 'pending' ||
                        selectedReservationDetail.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => void handleCancelReservation(selectedReservationDetail.id)}
                          className="px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                        >
                          Cancel &amp; Release
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInspectPharmacyId(selectedReservationDetail.pharmacy_id)}
                        className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Pharmacy Details
                      </button>
                    </div>
                  </div>

                  {showPickupInfo && (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">Pickup Information</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Bring your QR pass or reservation code to the pharmacy counter before the lock expires.
                        </p>
                      </div>
                      <div className="space-y-3 text-sm text-slate-700">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Pharmacy
                          </div>
                          <div className="font-semibold text-slate-900">
                            {selectedReservationDetail.parent_org_name} —{' '}
                            {selectedReservationDetail.branch_name}
                          </div>
                          <div className="text-slate-600">
                            {selectedReservationDetail.address}
                            {selectedReservationDetail.neighborhood
                              ? ` (${selectedReservationDetail.neighborhood})`
                              : ''}
                            {selectedReservationDetail.city ? `, ${selectedReservationDetail.city}` : ''}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="border border-slate-200 rounded-lg p-3">
                            <div className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" />
                              Phone
                            </div>
                            <div className="mt-1 font-medium">
                              {selectedReservationDetail.phone || 'Not listed'}
                            </div>
                          </div>
                          <div className="border border-slate-200 rounded-lg p-3">
                            <div className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              Hours
                            </div>
                            <div className="mt-1 font-medium">
                              {selectedReservationDetail.is_24_7
                                ? 'Open 24/7'
                                : selectedReservationDetail.hours || 'See pharmacy for hours'}
                            </div>
                          </div>
                        </div>
                        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-4">
                          <li>Arrive at the pharmacy before your stock lock expires.</li>
                          <li>Show the QR pickup pass or tell the pharmacist your code {selectedReservationDetail.code}.</li>
                          <li>Confirm medicine, quantity, and price at the counter.</li>
                          <li>Pharmacist scans/fulfills the reservation and releases your locked units.</li>
                        </ol>
                        {selectedReservationDetail.prescription_image && (
                          <div className="border border-slate-200 rounded-lg p-3 space-y-2 bg-slate-50">
                            <div className="text-xs font-semibold text-slate-600">
                              Uploaded Prescription
                            </div>
                            <img
                              src={selectedReservationDetail.prescription_image}
                              alt="Uploaded prescription"
                              className="w-full max-h-48 object-contain rounded border border-slate-200 bg-white"
                            />
                          </div>
                        )}
                        {isValidCoordinate(
                          selectedReservationDetail.lat ?? null,
                          selectedReservationDetail.lng ?? null
                        ) && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${selectedReservationDetail.lat}&mlon=${selectedReservationDetail.lng}#map=17/${selectedReservationDetail.lat}/${selectedReservationDetail.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            Open pharmacy location on map
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedReservationDetail.status === 'pending' ||
                selectedReservationDetail.status === 'confirmed' ? (
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
                    <h3 className="text-sm font-semibold text-slate-900">QR Pickup Verification Pass</h3>
                    <QrCodeView
                      value={selectedReservationDetail.qr_token}
                      size={172}
                      label={selectedReservationDetail.code}
                    />
                    <div className="text-sm font-semibold text-slate-900">
                      {selectedReservationDetail.brand_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedReservationDetail.parent_org_name} — {selectedReservationDetail.branch_name}
                    </div>
                    <div className="text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-700 break-all">
                      {selectedReservationDetail.qr_token}
                    </div>
                    <p className="text-xs text-slate-500">
                      Present this QR code or pickup code at the pharmacy counter to release and fulfill your locked stock.
                    </p>
                  </div>
                ) : (
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">Pickup Pass Unavailable</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedReservationDetail.status === 'fulfilled'
                        ? 'This reservation has already been picked up and fulfilled. The QR pass is no longer active.'
                        : selectedReservationDetail.status === 'cancelled'
                        ? 'This reservation was cancelled and its locked stock was released. The QR pass is no longer valid.'
                        : 'This reservation has expired and its QR pass is no longer valid.'}
                    </p>
                    <div className="text-xs font-mono text-slate-500 pt-1">
                      Pickup Code: {selectedReservationDetail.code}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-900">
                    My Reservations ({reservations.length})
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'active', label: `Active (${activeReservations.length})` },
                        { id: 'history', label: `History (${historyReservations.length})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setReservationListFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                          reservationListFilter === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredReservations.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                    {reservationListFilter === 'history'
                      ? 'No reservation history yet.'
                      : reservationListFilter === 'active'
                      ? 'No active reservations. Search a medicine and click Reserve & Lock.'
                      : 'No reservations yet. Search a medicine and click Reserve & Lock to lock pharmacy stock.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredReservations.map((r) => {
                      const isActive = r.status === 'pending' || r.status === 'confirmed';
                      const cd = formatCountdown(r.expires_at);
                      const statusColor =
                        r.status === 'fulfilled'
                          ? 'text-emerald-700'
                          : r.status === 'confirmed'
                          ? 'text-teal-700'
                          : r.status === 'pending'
                          ? 'text-amber-700'
                          : 'text-slate-500';

                      return (
                        <div
                          key={r.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold text-slate-900">{r.code}</span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold uppercase tracking-wide ${statusColor}`}>
                                {r.status}
                              </span>
                              {isActive && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-teal-700 font-semibold inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    {cd.expired ? 'Expired — releasing lock' : `Lock expires in ${cd.label}`}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="text-base font-semibold text-slate-900">
                              {r.brand_name}{' '}
                              <span className="text-sm font-normal text-slate-500">
                                ({r.quantity} unit{r.quantity > 1 ? 's' : ''})
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">
                              {r.parent_org_name} — {r.branch_name} · {r.address}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-slate-500">
                              Total ${r.total_price.toFixed(2)} · Created {formatRelativeTime(r.created_at)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openReservationDetail(r, false)}
                              className="px-3.5 py-2 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                            >
                              Reservation Details
                            </button>
                            <button
                              type="button"
                              onClick={() => openReservationDetail(r, true)}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                            >
                              Pickup Info
                            </button>
                            {isActive && (
                              <button
                                type="button"
                                onClick={() => void handleCancelReservation(r.id)}
                                className="px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {myDisputes.length > 0 && (
                  <div className="pt-4 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">Your Stock Dispute Reports</h3>
                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {myDisputes.map((d) => (
                        <div key={d.id} className="p-4 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">
                              {d.brand_name} at {d.parent_org_name} ({d.branch_name})
                            </span>
                            <span className="font-mono uppercase text-slate-600">{d.status}</span>
                          </div>
                          <div className="text-slate-600">
                            {d.reason} — {d.details}
                          </div>
                          {d.pharmacy_response && (
                            <div className="text-teal-800 bg-teal-50/60 px-2.5 py-1.5 rounded">
                              Pharmacy response: {d.pharmacy_response}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">How pickup works</h3>
                <ol className="text-xs text-slate-600 space-y-2 list-decimal list-inside">
                  <li>Reserve from Medicine Details or Pharmacy Details.</li>
                  <li>Open Reservation Details for status and lock timer.</li>
                  <li>Use Pickup Information for address, hours, phone, and QR pass.</li>
                  <li>Show the QR or code at the counter before expiry.</li>
                </ol>
                <button
                  type="button"
                  onClick={() => goToDashboardDestination('discover')}
                  className="w-full mt-2 px-3 py-2 text-xs font-semibold text-teal-700 border border-teal-200 rounded-lg hover:bg-teal-50"
                >
                  Search medicines to reserve
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CUSTOMER NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Customer Notifications</h2>
            {user && unreadNotifs > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/auth/notifications/read-all', { method: 'POST' });
                  void loadCustomerRecords();
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>
          {!user ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Sign in to receive reservation confirmation, lock expiry, and dispute resolution alerts.
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No notifications yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex items-start justify-between gap-4 ${
                    n.is_read ? 'bg-white' : 'bg-teal-50/30'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    <div className="text-[11px] font-mono text-slate-400">
                      {formatRelativeTime(n.created_at)}
                    </div>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/auth/notifications/${n.id}/read`, { method: 'PATCH' });
                        void loadCustomerRecords();
                      }}
                      className="text-xs text-teal-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: CUSTOMER PROFILE MANAGEMENT */}
      {activeTab === 'profile' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Customer Profile Management</h2>
          <p className="text-xs text-slate-500 mb-5">
            Keep your pickup contact details, confirmed neighborhood location, preferred pharmacy search radius, and medication sensitivity notes up to date.
          </p>
          {!user ? (
            <button
              type="button"
              onClick={() => onRequestAuth('customer')}
              className="px-4 py-2 text-sm font-medium bg-teal-600 text-white rounded-lg hover:bg-teal-700"
            >
              Sign In to Manage Profile
            </button>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={profileForm.full_name}
                    onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={10}
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    placeholder="9848012345"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <AddressLocationPicker
                roleContext="customer"
                addressFields={profileAddress}
                onAddressFieldsChange={setProfileAddress}
                location={profileLocation}
                onLocationChange={setProfileLocation}
                allowBrowserGeolocation
                required={false}
                title="Default Address & OpenStreetMap Location"
                subtitle="Enter your structured address and click Locate Address, or use your device GPS to verify your pin on the map."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Search Radius (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={profileForm.preferred_radius_km}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, preferred_radius_km: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Medication Allergies / Sensitivity Notes
                  </label>
                  <input
                    type="text"
                    value={profileForm.allergies}
                    onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Save Profile &amp; Location Changes
              </button>
            </form>
          )}
        </div>
      )}

      {/* MODAL: Smart Medicine Reservation */}
      {reserveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Smart Medicine Reservation</h3>
              <button type="button" onClick={() => setReserveTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateReservation} className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
                <div className="font-semibold text-slate-900 text-sm">{reserveTarget.brandName}</div>
                <div className="text-slate-600">{reserveTarget.pharmacyName}</div>
                <div className="font-mono tabular-nums text-teal-700">
                  ${reserveTarget.unitPrice.toFixed(2)} per pack · {reserveTarget.availableQty} available
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Quantity to Lock (1–{Math.min(20, reserveTarget.availableQty)})
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 5, 10]
                      .filter((n) => n <= Math.min(20, reserveTarget.availableQty))
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReserveQty(preset)}
                          className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                            reserveQty === preset
                              ? 'bg-teal-600 text-white border-teal-600 font-semibold'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReserveQty((q) => Math.max(1, q - 1))}
                    disabled={reserveQty <= 1}
                    aria-label="Decrease quantity"
                    className="w-10 h-10 flex items-center justify-center text-base font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={Math.min(20, reserveTarget.availableQty)}
                    value={reserveQty}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      const maxAllowed = Math.min(20, reserveTarget.availableQty);
                      if (Number.isNaN(raw)) {
                        setReserveQty(1);
                      } else {
                        setReserveQty(Math.max(1, Math.min(maxAllowed, raw)));
                      }
                    }}
                    className="flex-1 px-3 py-2 text-sm text-center font-mono border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setReserveQty((q) =>
                        Math.min(Math.min(20, reserveTarget.availableQty), q + 1)
                      )
                    }
                    disabled={reserveQty >= Math.min(20, reserveTarget.availableQty)}
                    aria-label="Increase quantity"
                    className="w-10 h-10 flex items-center justify-center text-base font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pickup Notes (Optional)</label>
                <input
                  type="text"
                  value={reserveNotes}
                  onChange={(e) => setReserveNotes(e.target.value)}
                  placeholder="e.g. Arriving in 25 minutes"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Prescription Image (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const compressed = await compressPrescriptionImage(file);
                      setReservePrescriptionImage(compressed);
                    } catch (err) {
                      showToast(
                        'error',
                        err instanceof Error ? err.message : 'Could not process prescription image.'
                      );
                    }
                  }}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                />
                {reservePrescriptionImage && (
                  <div className="mt-2 flex items-center gap-3 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={reservePrescriptionImage}
                      alt="Prescription preview"
                      className="w-14 h-14 object-cover rounded border border-slate-200"
                    />
                    <div className="flex-1 text-xs text-slate-600">Prescription image attached</div>
                    <button
                      type="button"
                      onClick={() => setReservePrescriptionImage('')}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm">
                <span className="text-slate-600">Total Due at Counter</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  ${(reserveTarget.unitPrice * reserveQty).toFixed(2)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Confirm &amp; Lock Stock via StockProof
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Stock Dispute Reporting */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Report StockProof Discrepancy</h3>
              <button type="button" onClick={() => setDisputeTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitDispute} className="p-6 space-y-4">
              <div className="text-xs text-slate-600">
                Reporting <span className="font-semibold text-slate-900">{disputeTarget.brandName}</span> at{' '}
                {disputeTarget.pharmacyName}. This immediately alerts the pharmacy and updates StockProof audit monitoring.
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Dispute Reason</label>
                <select
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option>Out of Stock at Counter</option>
                  <option>Price Mismatch / Over-MRP</option>
                  <option>Near-Expiry or Expired Batch</option>
                  <option>Wrong Dosage / Pack Size Listed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
                <textarea
                  rows={3}
                  required
                  value={disputeDetails}
                  onChange={(e) => setDisputeDetails(e.target.value)}
                  placeholder="Describe what happened at the counter..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Submit Stock Dispute
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Inspect Pharmacy Stock, Ratings & Reviews */}
      {inspectPharmacyId && pharmacyDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl shadow-xl my-8 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {pharmacyDetail.pharmacy.parent_org_name} — {pharmacyDetail.pharmacy.branch_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {pharmacyDetail.pharmacy.address} · Reliability {pharmacyDetail.pharmacy.reliability_score}/100 · ★ {pharmacyDetail.pharmacy.rating_avg}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPharmacyId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">Verified Medicine Inventory</h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {pharmacyDetail.inventory.map((inv: any) => (
                    <div key={inv.id} className="px-4 py-3 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{inv.brand_name} ({inv.strength})</div>
                        <div className="text-slate-500">
                          {inv.freshness.label} · Verified {formatRelativeTime(inv.verified_at)} · {inv.available_qty} unlocked
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-semibold text-slate-900">
                          ${Number(inv.price).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          disabled={inv.available_qty <= 0}
                          onClick={() => {
                            setInspectPharmacyId(null);
                            if (!user || user.role !== 'customer') {
                              onRequestAuth('customer');
                              return;
                            }
                            setReserveTarget({
                              inventoryId: inv.id,
                              brandName: inv.brand_name,
                              pharmacyName: `${pharmacyDetail.pharmacy.parent_org_name} (${pharmacyDetail.pharmacy.branch_name})`,
                              unitPrice: inv.price,
                              availableQty: inv.available_qty,
                            });
                          }}
                          className="px-3 py-1.5 bg-teal-600 text-white font-medium rounded-md hover:bg-teal-700 disabled:opacity-40"
                        >
                          Reserve
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ratings & Reviews */}
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <h4 className="text-sm font-semibold text-slate-900">
                  Verified Customer Reviews ({pharmacyDetail.reviews.length})
                </h4>

                <form onSubmit={handleSubmitReview} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Rate this pharmacy</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className={`p-1 ${star <= reviewRating ? 'text-amber-500' : 'text-slate-300'}`}
                          aria-label={`Rate ${star} stars`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share your pickup speed or stock accuracy experience..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
                    >
                      Post Review
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {pharmacyDetail.reviews.map((rev: any) => (
                    <div key={rev.id} className="border-b border-slate-100 pb-2.5 last:border-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{rev.customer_name}</span>
                        <span className="font-mono text-amber-600">
                          {'★'.repeat(rev.rating)} ({rev.rating}/5)
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Medicine Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(medId) => {
          setActiveTab('discover');
          setSelectedMedicineId(medId);
          showToast('success', 'Barcode matched in Medicine Master. Showing live StockProof prices.');
        }}
      />
    </div>
  );
}
