import { useCallback, useEffect, useState } from 'react';
import { LogOut, UserCircle2 } from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api';
import type { UserProfile, UserRole } from './types';
import { MediNearIcon } from './components/MediNearIcon';
import { LandingPage } from './components/LandingPage';
import { CustomerPortal } from './components/CustomerPortal';
import { StockProofConsole } from './components/StockProofConsole';
import { PharmacyPortal } from './components/PharmacyPortal';
import { AuthPage } from './components/AuthPage';
import { SuperAdminPage } from './components/SuperAdminPage';

type RouteKey =
  | 'landing'
  | 'customer'
  | 'stockproof'
  | 'pharmacy'
  | 'signin-customer'
  | 'signin-pharmacy'
  | 'register-customer'
  | 'register-pharmacy'
  | 'admin';

function resolveRoute(pathname: string): RouteKey {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean.toLowerCase()) {
    case '/':
      return 'landing';
    case '/customer':
    case '/medicines':
      return 'customer';
    case '/stockproof':
      return 'stockproof';
    case '/pharmacy':
      return 'pharmacy';
    case '/signin':
    case '/login':
      return 'signin-customer';
    case '/signin/pharmacy':
    case '/login/pharmacy':
      return 'signin-pharmacy';
    case '/register':
    case '/signup':
      return 'register-customer';
    case '/register/pharmacy':
    case '/signup/pharmacy':
      return 'register-pharmacy';
    case '/admin':
    case '/super-admin':
      return 'admin';
    default:
      return 'landing';
  }
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [customerProfileNonce, setCustomerProfileNonce] = useState(0);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const navigate = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setPathname(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest('/api/auth/me');
        if (!cancelled && res.user) setUser(res.user);
        else if (!cancelled) setUser(null);
      } catch {
        if (!cancelled) {
          setAuthToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const route = resolveRoute(pathname);

  useEffect(() => {
    if (!authReady || !user) return;
    if (
      user.role === 'customer' &&
      (route === 'pharmacy' || route === 'signin-pharmacy' || route === 'register-pharmacy')
    ) {
      navigate('/customer');
    } else if (
      user.role === 'pharmacy' &&
      (route === 'customer' || route === 'signin-customer' || route === 'register-customer')
    ) {
      navigate('/pharmacy');
    }
  }, [authReady, user, route, navigate]);

  const handleRequestAuth = useCallback(
    (role: UserRole = 'customer') => {
      if (role === 'pharmacy') {
        navigate('/signin/pharmacy');
      } else if (role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/signin');
      }
    },
    [navigate]
  );

  const handleAuthenticated = useCallback(
    (authedUser: UserProfile) => {
      setLogoutNotice(null);
      setUser(authedUser);
      if (authedUser.role === 'pharmacy') navigate('/pharmacy');
      else if (authedUser.role === 'admin') navigate('/admin');
      else navigate('/customer');
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if session already expired
    }
    setAuthToken(null);
    setUser(null);
    setLogoutNotice('Logged out successfully');
    if (route === 'admin') {
      navigate('/admin');
    } else {
      navigate('/');
    }
  }, [navigate, route]);

  useEffect(() => {
    if (!logoutNotice) return;
    const timer = window.setTimeout(() => setLogoutNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [logoutNotice]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f7fa] text-sm text-[#6b7487]">
        Restoring session…
      </div>
    );
  }

  // Isolated hidden Super Admin route (/admin or /super-admin)
  if (route === 'admin') {
    return (
      <div className="min-h-screen flex flex-col bg-[#f5f7fa]">
        {logoutNotice ? (
          <div className="px-4 py-3 bg-[#dcfce7] text-[#166534] text-sm border-b border-[rgba(22,101,52,0.16)]">
            {logoutNotice}
          </div>
        ) : null}
        <SuperAdminPage
          user={user}
          onAuthenticated={handleAuthenticated}
          onLogout={handleLogout}
          onNavigateHome={() => navigate('/')}
        />
      </div>
    );
  }

  const isLanding = route === 'landing';

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7fa] text-[#111827]">
      <header
        className={`sticky top-0 z-40 border-b transition-colors ${
          isLanding
            ? 'bg-[#0b0d14]/70 backdrop-blur border-white/10 text-white'
            : 'bg-white/95 backdrop-blur border-[rgba(17,24,39,0.08)]'
        }`}
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
          <div className="h-14 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`inline-flex items-center gap-2 text-base font-medium tracking-tight whitespace-nowrap shrink-0 ${
                isLanding ? 'text-white hover:text-teal-100' : 'text-[#111827] hover:text-[#0f766e]'
              }`}
            >
              <MediNearIcon className="w-6 h-6 shrink-0" />
              <span>MediNear</span>
            </button>

            <nav
              className={`hidden md:flex items-center gap-5 text-sm ${
                isLanding ? 'text-white/70' : 'text-[#4b5565]'
              }`}
            >
              {(
                [
                  { key: 'landing', path: '/', label: 'Home' },
                  { key: 'customer', path: '/customer', label: 'Find medicines' },
                  { key: 'stockproof', path: '/stockproof', label: 'StockProof' },
                  { key: 'pharmacy', path: '/pharmacy', label: 'Pharmacy portal' },
                ] as const
              )
                .filter((item) => {
                  if (user?.role === 'customer' && item.key === 'pharmacy') return false;
                  if (user?.role === 'pharmacy' && item.key === 'customer') return false;
                  return true;
                })
                .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
                    route === item.key
                      ? isLanding
                        ? 'border-teal-300 text-white font-medium'
                        : 'border-[#0f766e] text-[#111827] font-medium'
                      : 'border-transparent hover:opacity-100 opacity-90'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {user && user.role !== 'admin' ? (
                <div className="flex items-center gap-2 sm:gap-3">
                  {user.role === 'customer' ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/customer');
                        setCustomerProfileNonce((n) => n + 1);
                      }}
                      title="View & update customer profile"
                      aria-label="Customer profile"
                      className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs rounded-[8px] border transition-colors whitespace-nowrap ${
                        isLanding
                          ? 'text-white border-white/25 hover:bg-white/10'
                          : 'text-[#111827] border-[rgba(17,24,39,0.12)] bg-[#f5f7fa] hover:bg-[#eceff4]'
                      }`}
                    >
                      <UserCircle2 className="w-4 h-4 text-[#0f766e] shrink-0" strokeWidth={1.75} />
                      <span className="hidden sm:inline font-medium max-w-[130px] truncate">
                        {user.full_name}
                      </span>
                      <span className="hidden md:inline opacity-50">·</span>
                      <span className="hidden md:inline text-[#0f766e] font-medium">Profile</span>
                    </button>
                  ) : (
                    <span
                      className={`hidden lg:inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${
                        isLanding ? 'text-white/80' : 'text-[#4b5565]'
                      }`}
                    >
                      <UserCircle2 className="w-4 h-4" strokeWidth={1.5} />
                      <span className="font-medium max-w-[120px] truncate">{user.full_name}</span>
                      <span className="opacity-50">·</span>
                      <span className="capitalize opacity-70">{user.role}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className={`inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-medium rounded-[8px] border whitespace-nowrap ${
                      isLanding
                        ? 'text-white border-white/25 hover:bg-white/10'
                        : 'text-[#4b5565] border-[rgba(17,24,39,0.12)] hover:bg-[#eceff4]'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    navigate(route === 'pharmacy' ? '/signin/pharmacy' : '/signin')
                  }
                  className={`h-9 px-3 sm:px-4 text-xs font-medium rounded-[8px] whitespace-nowrap ${
                    isLanding
                      ? 'text-[#111827] bg-white hover:bg-[#f5f7fa]'
                      : 'text-white bg-[#0f766e] hover:bg-[#0b5f59]'
                  }`}
                >
                  Sign in
                </button>
              )}
            </div>
          </div>

          <nav
            className={`md:hidden flex items-center gap-4 overflow-x-auto mn-scroll-hide pb-3 -mt-1 text-sm ${
              isLanding ? 'text-white/70' : 'text-[#4b5565]'
            }`}
          >
            {(
              [
                { key: 'landing', path: '/', label: 'Home' },
                { key: 'customer', path: '/customer', label: 'Medicines' },
                { key: 'stockproof', path: '/stockproof', label: 'StockProof' },
                { key: 'pharmacy', path: '/pharmacy', label: 'Pharmacy' },
              ] as const
            )
              .filter((item) => {
                if (user?.role === 'customer' && item.key === 'pharmacy') return false;
                if (user?.role === 'pharmacy' && item.key === 'customer') return false;
                return true;
              })
              .map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.path)}
                className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 ${
                  route === item.key
                    ? isLanding
                      ? 'border-teal-300 text-white font-medium'
                      : 'border-[#0f766e] text-[#111827] font-medium'
                    : 'border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {logoutNotice ? (
        <div
          role="status"
          className="border-b border-[rgba(22,101,52,0.16)] bg-[#dcfce7] text-[#166534] text-sm"
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <span>{logoutNotice}</span>
            <button
              type="button"
              onClick={() => setLogoutNotice(null)}
              className="text-xs font-medium text-[#166534] hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <main
        className={`flex-1 w-full mx-auto min-w-0 ${
          isLanding ? 'max-w-none px-0 py-0' : 'max-w-[1320px] px-3 sm:px-6 py-4 sm:py-8'
        }`}
      >
        {route === 'landing' && <LandingPage onNavigate={navigate} />}
        {route === 'customer' && (
          <CustomerPortal
            user={user}
            onRequestAuth={handleRequestAuth}
            onProfileUpdated={setUser}
            openProfileNonce={customerProfileNonce}
          />
        )}
        {route === 'stockproof' && <StockProofConsole />}
        {route === 'pharmacy' && (
          <PharmacyPortal user={user} onRequestAuth={handleRequestAuth} />
        )}
        {(route === 'signin-customer' || route === 'signin-pharmacy') && (
          <AuthPage
            mode="login"
            initialRole={route === 'signin-pharmacy' ? 'pharmacy' : 'customer'}
            onNavigate={navigate}
            onAuthenticated={handleAuthenticated}
          />
        )}
        {(route === 'register-customer' || route === 'register-pharmacy') && (
          <AuthPage
            mode="register"
            initialRole={route === 'register-pharmacy' ? 'pharmacy' : 'customer'}
            onNavigate={navigate}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </main>

      <footer
        className={`border-t mt-0 ${
          isLanding
            ? 'border-[rgba(17,24,39,0.08)] bg-white'
            : 'border-[rgba(17,24,39,0.08)] bg-white mt-12'
        }`}
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center justify-between gap-4 text-xs text-[#6b7487]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <MediNearIcon className="w-5 h-5 shrink-0" />
            <span className="font-medium text-[#111827]">MediNear</span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="w-full sm:w-auto">Verified nearby medicine stock and QR pickup</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('/customer')} className="hover:text-[#111827]">
              Find medicines
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('/register/pharmacy')}
              className="hover:text-[#111827]"
            >
              Partner with us
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate('/signin')} className="hover:text-[#111827]">
              Sign in
            </button>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#111827] underline underline-offset-2"
            >
              © OpenStreetMap Contributors
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
