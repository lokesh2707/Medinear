import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { StructuredAddressFields, UserProfile } from '../types';
import { MediNearIcon } from './MediNearIcon';
import {
  AddressLocationPicker,
  type ConfirmedLocationValue,
} from './AddressLocationPicker';

interface AuthPageProps {
  mode: 'login' | 'register';
  initialRole: 'customer' | 'pharmacy';
  onNavigate: (path: string) => void;
  onAuthenticated: (user: UserProfile) => void;
}

const EMPTY_ADDRESS: StructuredAddressFields = {
  country: '',
  state: '',
  city: '',
  area: '',
  street: '',
  pin_code: '',
};

const EMPTY_LOCATION: ConfirmedLocationValue = {
  lat: null,
  lng: null,
  resolved_address: '',
  confirmed: false,
};

export function AuthPage({
  mode,
  initialRole,
  onNavigate,
  onAuthenticated,
}: AuthPageProps) {
  const [role, setRole] = useState<'customer' | 'pharmacy'>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Shared & customer profile fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [allergies, setAllergies] = useState('');

  // Structured address + confirmed geocoded location
  const [addressFields, setAddressFields] = useState<StructuredAddressFields>(EMPTY_ADDRESS);
  const [location, setLocation] = useState<ConfirmedLocationValue>(EMPTY_LOCATION);

  // Pharmacy registration fields
  const [orgName, setOrgName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [hours, setHours] = useState('08:00 AM - 10:00 PM');
  const [is247, setIs247] = useState(false);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setRole(initialRole);
    setError('');
    setImgError(false);
  }, [initialRole, mode]);

  const switchRole = (nextRole: 'customer' | 'pharmacy') => {
    setRole(nextRole);
    setError('');
    const base = mode === 'register' ? '/register' : '/signin';
    onNavigate(nextRole === 'pharmacy' ? `${base}/pharmacy` : base);
  };

  const switchMode = (nextMode: 'login' | 'register') => {
    setError('');
    const base = nextMode === 'register' ? '/register' : '/signin';
    onNavigate(role === 'pharmacy' ? `${base}/pharmacy` : base);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register' && password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      return;
    }

    if (mode === 'register') {
      const hasTypedAddress = Object.values(addressFields).some((v) => v.trim().length > 0);
      if (role === 'pharmacy') {
        if (!location.confirmed || location.lat === null || location.lng === null) {
          setError(
            'Please click "Locate Address", verify your pharmacy marker on the map, and click "Confirm Location" before submitting.'
          );
          return;
        }
      } else if (hasTypedAddress && location.lat !== null && !location.confirmed) {
        setError('Please click "Confirm Location" on the map to verify your address coordinates.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (res.user?.role === 'admin') {
          setError('Please sign in using a Customer or Pharmacy account on this page.');
          return;
        }
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const composedAddress =
          addressFields.street.trim() ||
          [addressFields.area, addressFields.city].filter(Boolean).join(', ');
        const res = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
            full_name: fullName.trim(),
            role,
            phone: phone.trim(),
            address: composedAddress,
            area: addressFields.area.trim(),
            neighborhood: addressFields.area.trim() || addressFields.city.trim(),
            city: addressFields.city.trim(),
            state: addressFields.state.trim(),
            country: addressFields.country.trim(),
            pin_code: addressFields.pin_code.trim(),
            resolved_address: location.confirmed ? location.resolved_address : '',
            lat: location.confirmed ? location.lat : null,
            lng: location.confirmed ? location.lng : null,
            allergies: allergies.trim(),
            parent_org_name: orgName.trim(),
            branch_name: branchName.trim(),
            license_number: licenseNumber.trim(),
            hours: hours.trim(),
            is_24_7: is247,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isPharmacy = role === 'pharmacy';
  const sideImage = isPharmacy
    ? '/src/assets/images/pharmacy_stock_audit_1796625630628.jpg'
    : '/src/assets/images/landing_counter_pickup_1796627154072.jpg';

  const sideHighlights = isPharmacy
    ? [
        {
          icon: MapPin,
          title: 'Automatic address geocoding',
          desc: 'With interactive storefront pin adjustment',
        },
        {
          icon: ShieldCheck,
          title: 'One-click StockProof verification',
          desc: 'To raise branch reliability scores',
        },
        {
          icon: QrCode,
          title: 'Instant QR reservation verification',
          desc: 'Expiry alerts and multi-branch transfers',
        },
      ]
    : [
        {
          icon: Clock,
          title: 'Live StockProof timestamps',
          desc: 'See when nearby shelves were last verified',
        },
        {
          icon: MapPin,
          title: 'Automatic address lookup',
          desc: 'Find your location with OpenStreetMap',
        },
        {
          icon: QrCode,
          title: 'Lock medicines for 45 minutes',
          desc: 'With a scannable QR pickup pass',
        },
      ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back to MediNear Home</span>
          <span className="sm:hidden">Back</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {/* Left Editorial Brand & Proof Panel */}
        <div className="lg:col-span-4 bg-slate-900 text-white">
          <div className="lg:sticky lg:top-20 flex flex-col">
            <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
              <div className="flex items-center gap-3">
                <MediNearIcon className="w-9 h-9 shrink-0" />
                <span className="text-lg font-extrabold tracking-tight text-white">MediNear</span>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-teal-300 tracking-wide">
                  {isPharmacy ? 'Pharmacy Partner Portal' : 'Customer & Patient Access'}
                </div>
                <h1
                  className="text-2xl font-bold tracking-tight text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {mode === 'register'
                    ? isPharmacy
                      ? 'Register your pharmacy branch on StockProof.'
                      : 'Create your free MediNear customer account.'
                    : isPharmacy
                    ? 'Sign in to manage verified branch inventory.'
                    : 'Sign in to reserve verified medicines nearby.'}
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed tracking-[0.01em]">
                  {isPharmacy
                    ? 'Pin your verified pharmacy address on OpenStreetMap, confirm shelf counts, verify QR pickup passes, and serve patients nearby.'
                    : 'Verify your neighborhood location, check pharmacy-confirmed stock freshness, and lock your prescription before traveling.'}
                </p>
              </div>

              <ul className="space-y-3.5 pt-2 text-xs sm:text-sm text-slate-200">
                {sideHighlights.map((item) => {
                  const HighlightIcon = item.icon;
                  return (
                    <li key={item.title} className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                        <HighlightIcon className="w-4 h-4 text-teal-400" />
                      </span>
                      <div>
                        <div className="font-semibold text-white leading-snug">{item.title}</div>
                        <div className="text-xs text-slate-300 leading-snug">{item.desc}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="h-56 lg:h-64 relative border-t border-slate-800 bg-slate-800">
              {!imgError ? (
                <img
                  src={sideImage}
                  alt={
                    isPharmacy
                      ? 'Pharmacist auditing shelf inventory for StockProof verification'
                      : 'Customer picking up a reserved prescription at a neighborhood pharmacy'
                  }
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover opacity-90"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                  MediNear Verified Pharmacy Network
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-6 right-6 text-xs text-slate-200">
                {isPharmacy
                  ? 'Verified partners appear on the interactive OpenStreetMap discovery map as soon as approved.'
                  : 'Your reservations lock stock automatically for 45 minutes with zero booking fees.'}
              </div>
            </div>
          </div>
        </div>

        {/* Right Interactive Auth Form */}
        <div className="lg:col-span-8 p-4 sm:p-8 lg:p-10 space-y-5 sm:space-y-6 min-w-0">
          {/* Account Type Segmented Selector (Customer & Pharmacy ONLY) */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500">Account Type</div>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => switchRole('customer')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                  role === 'customer'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-4 h-4" />
                Customer
              </button>
              <button
                type="button"
                onClick={() => switchRole('pharmacy')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                  role === 'pharmacy'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Pharmacy Partner
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`pb-2 -mb-[13px] text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'border-teal-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`pb-2 -mb-[13px] text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'border-teal-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {isPharmacy ? 'Register Pharmacy' : 'Create Customer Account'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    {isPharmacy ? 'Lead Pharmacist / Manager Name' : 'Full Name'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isPharmacy ? 'Dr. Alex Rivera, PharmD' : 'Asha Reddy'}
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="auth-phone"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Phone Number {isPharmacy ? <span className="text-red-500">*</span> : null}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-phone"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={10}
                      required={isPharmacy}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9848012345"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {isPharmacy ? 'Work Email Address' : 'Email Address'}{' '}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isPharmacy ? 'pharmacist@harborpharmacy.com' : 'you@example.com'}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Confirm Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {mode === 'register' && !isPharmacy && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div>
                  <label
                    htmlFor="auth-allergies"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Medication Allergies / Safety Notes (Optional)
                  </label>
                  <input
                    id="auth-allergies"
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. Penicillin, Sulfa"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <AddressLocationPicker
                  roleContext="customer"
                  addressFields={addressFields}
                  onAddressFieldsChange={setAddressFields}
                  location={location}
                  onLocationChange={setLocation}
                  allowBrowserGeolocation
                  required={false}
                  title="Default Pickup Address & Location (Optional)"
                  subtitle="Enter your address and click Locate Address, or use your device location to calculate distances to nearby pharmacies."
                />
              </div>
            )}

            {mode === 'register' && isPharmacy && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  <span>Primary Pharmacy Branch Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auth-org"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Organization / Chain Name
                    </label>
                    <input
                      id="auth-org"
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Deccan Care Pharmacy Group"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-branch"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Branch Name
                    </label>
                    <input
                      id="auth-branch"
                      type="text"
                      required
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Kukatpally Main Branch"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auth-license"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      State Pharmacy License #
                    </label>
                    <div className="relative">
                      <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-license"
                        type="text"
                        required
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="TS-PHY-2026-4410"
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-hours"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Operating Hours
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-hours"
                        type="text"
                        value={hours}
                        onChange={(e) => setHours(e.target.value)}
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={is247}
                    onChange={(e) => setIs247(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  Open 24/7 Emergency Pickup
                </label>

                <AddressLocationPicker
                  roleContext="pharmacy"
                  addressFields={addressFields}
                  onAddressFieldsChange={setAddressFields}
                  location={location}
                  onLocationChange={setLocation}
                  allowBrowserGeolocation={false}
                  required
                  title="Verified Pharmacy Business Address & Map Pin"
                  subtitle="Enter your full business address, click Locate Address, verify or adjust the marker on OpenStreetMap, and click Confirm Location."
                />

                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                  New pharmacy registrations can configure inventory immediately in the Pharmacy
                  Portal and appear on customer discovery maps as soon as license verification is approved.
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg disabled:opacity-50 transition-colors"
            >
              {loading
                ? 'Please wait...'
                : mode === 'register'
                ? isPharmacy
                  ? 'Register Pharmacy & Open Portal'
                  : 'Create Customer Account'
                : isPharmacy
                ? 'Sign In to Pharmacy Portal'
                : 'Sign In to Customer Portal'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>
              {mode === 'login' ? 'New to MediNear?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                className="font-semibold text-teal-700 hover:text-teal-800 underline underline-offset-2"
              >
                {mode === 'login'
                  ? isPharmacy
                    ? 'Register your pharmacy'
                    : 'Create an account'
                  : 'Sign in instead'}
              </button>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/customer')}
              className="text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Continue browsing medicines
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
