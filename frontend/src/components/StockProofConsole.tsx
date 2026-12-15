import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Lock, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatRelativeTime, formatCountdown } from '../lib/api';

export function StockProofConsole() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'Fresh' | 'Aging' | 'Stale' | 'disputed'>('all');
  const [, setTick] = useState(0);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/stockproof/live');
      setData(res);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading && !data) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
        Loading StockProof verification ledger...
      </div>
    );
  }

  if (!data) return null;

  const filteredInventory = (data.inventory || []).filter((item: any) => {
    if (filter === 'all') return true;
    if (filter === 'disputed') {
      return item.confirmation_status === 'disputed' || item.incorrect_flag_count > 0;
    }
    return item.freshness?.label === filter;
  });

  return (
    <div className="space-y-6 sm:space-y-8 min-w-0">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-4 sm:p-6 lg:p-8 flex flex-col justify-between space-y-5">
          <div>
            <div className="text-xs font-medium text-teal-700 mb-2">
              StockProof Verification Engine · Core Transparency Layer
            </div>
            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Real-time stock freshness, reservation locks, and pharmacy reliability
            </h1>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed max-w-2xl">
              Every listing on MediNear tracks physical pharmacy confirmation timestamps, freshness decay windows
              ({data.config.freshHours}h Fresh / {data.config.agingHours}h Aging), atomic reservation locking ({data.config.lockDurationMinutes}m hold),
              automatic expired-lock release, and automated incorrect-availability detection.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Fresh Confirmed</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                {data.breakdown.fresh}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Aging / Stale</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                {data.breakdown.aging + data.breakdown.stale}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Locked Units</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {data.breakdown.totalLockedUnits}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Flagged Anomalies</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-0.5">
                {data.breakdown.disputed}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-slate-100">
          <img
            src="/src/assets/images/pharmacy_stock_audit_1796625630628.jpg"
            alt="Licensed pharmacist inspecting sealed medicine stock during a StockProof verification audit"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-5">
            <div className="text-white">
              <div className="text-xs font-mono tabular-nums text-teal-200">
                Active Lock Window: {data.config.lockDurationMinutes} min · Auto-Release Enabled
              </div>
              <div className="text-sm font-medium mt-0.5">
                Pharmacist-confirmed counts audited against live pickup fulfillment
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Inventory StockProof Verification Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live StockProof Verification Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Verification timestamps, freshness decay scores, unlocked vs locked quantities, and dispute flags
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'Fresh', 'Aging', 'Stale', 'disputed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All SKUs' : tab === 'disputed' ? 'Flagged' : tab}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Sweep
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Medicine</th>
                <th className="py-3 px-4">Pharmacy Branch</th>
                <th className="py-3 px-4">Confirmation Status</th>
                <th className="py-3 px-4">Freshness &amp; Timestamp</th>
                <th className="py-3 px-4 text-right">Available / Locked</th>
                <th className="py-3 px-4 text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInventory.slice(0, 20).map((item: any) => {
                const freshColor =
                  item.freshness.label === 'Fresh'
                    ? 'text-emerald-700'
                    : item.freshness.label === 'Aging'
                    ? 'text-amber-700'
                    : 'text-red-700';
                const barColor =
                  item.freshness.label === 'Fresh'
                    ? 'bg-emerald-600'
                    : item.freshness.label === 'Aging'
                    ? 'bg-amber-500'
                    : 'bg-red-600';

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{item.brand_name}</div>
                      <div className="text-xs text-slate-500">{item.strength}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900">{item.parent_org_name}</div>
                      <div className="text-xs text-slate-500">
                        {item.branch_name} · Score {item.reliability_score}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {item.confirmation_status === 'disputed' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Disputed ({item.incorrect_flag_count} flag)
                        </span>
                      ) : item.confirmation_status === 'needs_reverification' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          Needs Re-Verification
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmed by {item.verified_by || 'Pharmacist'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-semibold ${freshColor}`}>
                          {item.freshness.label} ({item.freshness.score}%)
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatRelativeTime(item.verified_at)}
                        </span>
                      </div>
                      <div className="w-32 h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                        <div
                          className={`h-full ${barColor}`}
                          style={{ width: `${item.freshness.score}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span className="font-semibold text-slate-900">{item.available_qty}</span>
                      <span className="text-slate-400"> / </span>
                      <span className={item.locked_qty > 0 ? 'text-teal-700 font-medium' : 'text-slate-400'}>
                        {item.locked_qty} locked
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      ${Number(item.price).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 3-Column Section: Active Locks, Confirmation History, Reliability Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Reservation Stock Locks */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Active Reservation Locks</h3>
            <Lock className="w-4 h-4 text-teal-600" />
          </div>
          {data.activeLocks.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No active reservation locks right now. Locked stock automatically releases when timers hit 00:00.
            </p>
          ) : (
            <div className="space-y-3">
              {data.activeLocks.map((lock: any) => {
                const cd = formatCountdown(lock.expires_at);
                return (
                  <div key={lock.id} className="pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900">{lock.code}</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          cd.expired ? 'text-red-600' : 'text-teal-700'
                        }`}
                      >
                        {cd.expired ? 'Auto-releasing' : `Releases in ${cd.label}`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 mt-1">
                      {lock.quantity}x {lock.brand_name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {lock.parent_org_name} — {lock.branch_name} · {lock.status}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stock Confirmation History */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Confirmation History Log</h3>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {(data.confirmations || []).slice(0, 10).map((c: any) => (
              <div key={c.id} className="pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-900">{c.brand_name}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatRelativeTime(c.confirmed_at)}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Confirmed <span className="font-mono tabular-nums font-medium">{c.confirmed_qty}</span> units by {c.confirmed_by}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{c.parent_org_name} · {c.notes}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Pharmacy Reliability Leaderboard */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">Pharmacy Reliability Scores</h3>
            <ShieldCheck className="w-4 h-4 text-teal-600" />
          </div>
          <div className="space-y-3.5">
            {(data.pharmacies || []).map((p: any) => (
              <div key={p.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-medium text-slate-900">{p.parent_org_name}</span>
                    <span className="text-slate-500"> · {p.branch_name}</span>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {p.reliability_score}/100
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      p.reliability_score >= 90
                        ? 'bg-teal-600'
                        : p.reliability_score >= 80
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${p.reliability_score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
