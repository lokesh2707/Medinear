import { useEffect, useState } from 'react';
import { ArrowRight, Building2, Check, MapPin, QrCode, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface NetworkMetrics {
  verifiedPharmacies: number;
  medicinesTracked: number;
  freshListings: number;
  lockedUnits: number;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [metrics, setMetrics] = useState<NetworkMetrics>({
    verifiedPharmacies: 5,
    medicinesTracked: 14,
    freshListings: 33,
    lockedUnits: 3,
  });
  const [heroImgError, setHeroImgError] = useState(false);
  const [auditImgError, setAuditImgError] = useState(false);
  const [counterImgError, setCounterImgError] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest('/api/overview').catch(() => null),
      apiRequest('/api/stockproof/live').catch(() => null),
    ]).then(([overview, stockproof]) => {
      if (!overview && !stockproof) return;
      setMetrics((prev) => ({
        verifiedPharmacies: overview?.stats?.approvedPharmacies ?? prev.verifiedPharmacies,
        medicinesTracked: overview?.stats?.totalMedicines ?? prev.medicinesTracked,
        freshListings: stockproof?.breakdown?.fresh ?? prev.freshListings,
        lockedUnits: stockproof?.breakdown?.totalLockedUnits ?? prev.lockedUnits,
      }));
    });
  }, []);

  return (
    <div className="pb-8">
      {/* Hero: brand + one line + CTAs over full-bleed pharmacy scene */}
      <section className="relative min-h-[min(88vh,760px)] overflow-hidden bg-[#111827]">
        {!heroImgError ? (
          <img
            src="/src/assets/images/hero_modern_pharmacy_1796625629163.jpg"
            alt="Neighborhood pharmacy shelves and prescription counter"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-[#111827]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0d14]/88 via-[#0b0d14]/55 to-[#0b0d14]/20" />

        <div className="relative z-10 flex min-h-[min(88vh,760px)] max-w-[1320px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-xl flex flex-col justify-center space-y-8 text-white">
            <div className="space-y-4">
              <p className="text-sm font-medium tracking-[0.02em] text-teal-200/90">MediNear</p>
              <h1
                className="font-display text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.05] tracking-[-0.02em] font-medium"
                style={{ textWrap: 'balance' }}
              >
                Check nearby medicine stock before you leave home
              </h1>
              <p className="text-base sm:text-lg text-white/75 leading-relaxed max-w-md font-sans font-normal">
                Compare verified shelf counts and prices at neighborhood pharmacies, then lock a QR
                pickup pass so the box is waiting at the counter
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/customer')}
                className="inline-flex items-center gap-2 h-12 px-5 text-sm font-medium text-[#111827] bg-white hover:bg-[#f5f7fa] rounded-[10px] transition-colors"
              >
                Find medicines
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/register/pharmacy')}
                className="inline-flex items-center h-12 px-5 text-sm font-medium text-white/90 border border-white/25 hover:bg-white/10 rounded-[10px] transition-colors"
              >
                Register pharmacy
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-16 sm:space-y-24 pt-12 sm:pt-20">
      {/* Network proof — below first viewport */}
      <section className="space-y-8">
        <div className="max-w-xl space-y-2">
          <h2 className="text-3xl font-medium tracking-tight text-[#111827]">Live network snapshot</h2>
          <p className="text-sm text-[#4b5565] leading-relaxed">
            Counts refresh from StockProof confirmations across verified branches
          </p>
        </div>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-px bg-[rgba(17,24,39,0.08)] rounded-2xl overflow-hidden border border-[rgba(17,24,39,0.08)]">
          {[
            {
              value: metrics.verifiedPharmacies,
              label: 'Verified pharmacies',
              detail: 'License-checked branches',
            },
            {
              value: metrics.medicinesTracked,
              label: 'Catalog medicines',
              detail: 'Brand and generic indexed',
            },
            {
              value: metrics.freshListings,
              label: 'Fresh confirmations',
              detail: 'Inside active freshness window',
            },
            {
              value: metrics.lockedUnits,
              label: 'Active stock locks',
              detail: '45-minute holds',
            },
          ].map((stat) => (
            <div key={stat.label} className="bg-white p-6 space-y-2">
              <div className="text-3xl font-medium font-mono tabular-nums text-[#111827]">
                {stat.value}
              </div>
              <div className="text-sm font-medium text-[#111827]">{stat.label}</div>
              <div className="text-xs text-[#6b7487]">{stat.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-10">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-medium tracking-tight text-[#111827]">
            Built to stop wasted pharmacy trips
          </h2>
          <p className="text-base text-[#4b5565] leading-relaxed">
            StockProof timestamps keep shelf counts honest. Reservations lock units until pickup or
            auto-release
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[rgba(17,24,39,0.08)] rounded-2xl overflow-hidden flex flex-col">
            <div className="p-5 sm:p-8 space-y-4 flex-1">
              <div className="mn-verified-mark">StockProof</div>
              <h3 className="text-2xl font-medium text-[#111827]">Real-time stock verification</h3>
              <p className="text-sm text-[#4b5565] leading-relaxed max-w-lg">
                Pharmacies confirm shelf quantities. Each check gets a timestamp, freshness decay
                from Fresh to Aging and Stale, and a public Reliability Score for the branch
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/stockproof')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#0f766e] hover:text-[#0b5f59]"
              >
                Open StockProof
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="h-56 border-t border-[rgba(17,24,39,0.08)] bg-[#eceff4]">
              {!auditImgError ? (
                <img
                  src="/src/assets/images/pharmacy_stock_audit_1796625630628.jpg"
                  alt="Pharmacist verifying medicine inventory shelves"
                  referrerPolicy="no-referrer"
                  onError={() => setAuditImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#6b7487] text-sm gap-2">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                  Shelf verification
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[rgba(17,24,39,0.08)] rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <QrCode className="w-5 h-5 text-[#6b7487]" strokeWidth={1.5} />
              <h3 className="text-2xl font-medium text-[#111827]">Reservations with QR pickup</h3>
              <p className="text-sm text-[#4b5565] leading-relaxed">
                Reserving locks units for 45 minutes. Show the QR pass at the counter, or let expired
                holds release back to inventory
              </p>
            </div>
            <dl className="space-y-3 text-sm border-t border-[rgba(17,24,39,0.08)] pt-5">
              <div className="flex justify-between gap-4">
                <dt className="text-[#6b7487]">Hold window</dt>
                <dd className="font-mono tabular-nums text-[#111827]">45 min</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6b7487]">Auto-release sweep</dt>
                <dd className="font-mono tabular-nums text-[#111827]">30 sec</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6b7487]">Pickup check</dt>
                <dd className="text-[#111827]">QR or pickup code</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-5 bg-white border border-[rgba(17,24,39,0.08)] rounded-2xl p-5 sm:p-8 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <MapPin className="w-5 h-5 text-[#6b7487]" strokeWidth={1.5} />
              <h3 className="text-2xl font-medium text-[#111827]">Map, barcode, alternatives</h3>
              <p className="text-sm text-[#4b5565] leading-relaxed">
                Find pharmacies on OpenStreetMap, scan EAN-13 barcodes, compare basket prices, and
                see molecule-matched generics
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/customer')}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#0f766e] hover:text-[#0b5f59] self-start"
            >
              Open medicine finder
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="lg:col-span-7 bg-white border border-[rgba(17,24,39,0.08)] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <Building2 className="w-5 h-5 text-[#6b7487]" strokeWidth={1.5} />
                <h3 className="text-2xl font-medium text-[#111827]">
                  Multi-branch inventory for pharmacies
                </h3>
                <p className="text-sm text-[#4b5565] leading-relaxed">
                  Track lots and expiry, transfer stock between branches, resolve disputes, and
                  export inventory reports
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/pharmacy')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#0f766e] hover:text-[#0b5f59] self-start"
              >
                Pharmacy portal
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="md:col-span-5 bg-[#eceff4] border-t md:border-t-0 md:border-l border-[rgba(17,24,39,0.08)] min-h-[220px]">
              {!counterImgError ? (
                <img
                  src="/src/assets/images/landing_counter_pickup_1796627154072.jpg"
                  alt="Pharmacist handing a reserved medicine bag at the counter"
                  referrerPolicy="no-referrer"
                  onError={() => setCounterImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#6b7487] text-sm">
                  Counter pickup
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Two audiences */}
      <section className="border-t border-[rgba(17,24,39,0.08)] pt-16 space-y-10">
        <div className="max-w-2xl space-y-3">
          <h2 className="text-3xl font-medium tracking-tight text-[#111827]">
            For patients and for pharmacy counters
          </h2>
          <p className="text-base text-[#4b5565] leading-relaxed">
            One product, two quiet workflows that meet at verified pickup
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div className="space-y-5">
            <div className="pb-4 border-b border-[rgba(17,24,39,0.08)] flex items-end justify-between gap-4">
              <div>
                <h3 className="text-xl font-medium text-[#111827]">Customers</h3>
                <p className="text-xs text-[#6b7487] mt-1">Search, compare, reserve, pick up</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/register')}
                className="text-xs font-medium text-[#0f766e] hover:text-[#0b5f59]"
              >
                Create account
              </button>
            </div>
            <ul className="space-y-3 text-sm text-[#4b5565]">
              {[
                'Search by brand, molecule, category, or barcode',
                'Compare prices, distance, and verification freshness',
                'Lock units for 45 minutes with a QR pickup pass',
                'Report stock mismatches at the counter',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <Check className="w-4 h-4 text-[#0f766e] mt-0.5 shrink-0" strokeWidth={1.5} />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-5">
            <div className="pb-4 border-b border-[rgba(17,24,39,0.08)] flex items-end justify-between gap-4">
              <div>
                <h3 className="text-xl font-medium text-[#111827]">Pharmacy partners</h3>
                <p className="text-xs text-[#6b7487] mt-1">Verify stock and fulfill reservations</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/register/pharmacy')}
                className="text-xs font-medium text-[#0f766e] hover:text-[#0b5f59]"
              >
                Register pharmacy
              </button>
            </div>
            <ul className="space-y-3 text-sm text-[#4b5565]">
              {[
                'Manage branches and inter-store transfers',
                'Refresh StockProof confirmations one SKU or in bulk',
                'Scan customer QR codes to fulfill locked stock',
                'Watch expiry alerts, disputes, and export reports',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <Building2 className="w-4 h-4 text-[#6b7487] mt-0.5 shrink-0" strokeWidth={1.5} />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Quiet closing band */}
      <section className="bg-[#111827] text-white rounded-2xl px-5 py-10 sm:px-12 sm:py-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
        <div className="space-y-3 max-w-xl">
          <h2 className="text-2xl sm:text-3xl font-medium tracking-tight">
            Start with a nearby medicine search
          </h2>
          <p className="text-sm text-white/65 leading-relaxed">
            Create a customer account to reserve at verified pharmacies, or onboard a licensed branch
            onto StockProof
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="h-12 px-5 text-sm font-medium text-[#111827] bg-white hover:bg-[#f5f7fa] rounded-[10px] transition-colors"
          >
            Create customer account
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/register/pharmacy')}
            className="h-12 px-5 text-sm font-medium text-white border border-white/20 hover:bg-white/10 rounded-[10px] transition-colors"
          >
            Partner sign up
          </button>
        </div>
      </section>
      </div>
    </div>
  );
}
