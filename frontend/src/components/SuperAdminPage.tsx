import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types';
import { MediNearIcon } from './MediNearIcon';
import { SuperAdminPortal } from './SuperAdminPortal';

interface SuperAdminPageProps {
  user: UserProfile | null;
  onAuthenticated: (user: UserProfile) => void;
  onLogout: () => Promise<void>;
  onNavigateHome: () => void;
}

type MfaPending =
  | {
      mode: 'verify';
      challengeToken: string;
      email: string;
    }
  | {
      mode: 'setup';
      challengeToken: string;
      email: string;
      secret: string;
      otpauthUri: string;
    };

export function SuperAdminPage({
  user,
  onAuthenticated,
  onLogout,
  onNavigateHome,
}: SuperAdminPageProps) {
  const [adminState, setAdminState] = useState<{
    hasEnvPasscode: boolean;
    isClaimed: boolean;
    requiresSetup: boolean;
  } | null>(null);
  const [fullName, setFullName] = useState('MediNear Super Admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forcedPassword, setForcedPassword] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showForcedPassword, setShowForcedPassword] = useState(false);
  const [mfaPending, setMfaPending] = useState<MfaPending | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  useEffect(() => {
    apiRequest('/api/auth/admin-state')
      .then(setAdminState)
      .catch(() => setAdminState(null));
  }, [user]);

  const completeAuth = (res: { token?: string; user?: UserProfile }) => {
    if (!res.token || !res.user) {
      throw new Error('Authentication response incomplete');
    }
    setAuthToken(res.token);
    onAuthenticated(res.user);
    setMfaPending(null);
    setMfaCode('');
  };

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (forcedPassword.new_password !== forcedPassword.confirm_password) {
      setError('New password and confirmation do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: forcedPassword.current_password,
          new_password: forcedPassword.new_password,
        }),
      });
      setForcedPassword({
        current_password: '',
        new_password: '',
        confirm_password: '',
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaPending) return;
    setError('');
    setLoading(true);
    try {
      const endpoint =
        mfaPending.mode === 'setup'
          ? '/api/auth/admin/mfa/confirm-setup'
          : '/api/auth/admin/mfa/verify';
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: mfaPending.challengeToken,
          code: mfaCode.trim(),
        }),
      });
      completeAuth(res);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authenticator verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (adminState?.requiresSetup && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const res = adminState?.requiresSetup
        ? await apiRequest('/api/auth/admin/setup', {
            method: 'POST',
            body: JSON.stringify({
              email: email.trim(),
              password,
              full_name: fullName.trim() || 'MediNear Super Admin',
            }),
          })
        : await apiRequest('/api/auth/admin/login', {
            method: 'POST',
            body: JSON.stringify({
              email: email.trim() || undefined,
              password,
              passcode: password,
            }),
          });

      if (res.mfaSetupRequired && res.challengeToken && res.setup) {
        setMfaPending({
          mode: 'setup',
          challengeToken: res.challengeToken,
          email: res.email || email.trim(),
          secret: res.setup.secret,
          otpauthUri: res.setup.otpauthUri,
        });
        setMfaCode('');
        setPassword('');
        setConfirmPassword('');
        return;
      }

      if (res.mfaRequired && res.challengeToken) {
        setMfaPending({
          mode: 'verify',
          challengeToken: res.challengeToken,
          email: res.email || email.trim(),
        });
        setMfaCode('');
        setPassword('');
        setConfirmPassword('');
        return;
      }

      completeAuth(res);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Super Admin authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7fa] text-[#111827]">
      <header className="sticky top-0 z-40 bg-[#111827] text-white border-b border-white/10">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0 min-w-0">
            <MediNearIcon className="w-6 h-6 shrink-0" />
            <span className="text-sm font-medium tracking-tight truncate">
              <span className="sm:hidden">Super Admin</span>
              <span className="hidden sm:inline">MediNear · Super Admin</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-medium text-white/70 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Public site</span>
              <span className="sm:hidden">Site</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 text-xs font-medium text-white border border-white/20 hover:bg-white/10 rounded-[8px]"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 min-w-0">
        {mfaPending ? (
          <div className="max-w-md mx-auto mn-panel p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-[10px] bg-[#111827] text-teal-300 flex items-center justify-center">
                <Smartphone className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <h1 className="text-xl font-medium text-[#111827]">
                {mfaPending.mode === 'setup' ? 'Set up authenticator MFA' : 'Authenticator MFA'}
              </h1>
              <p className="text-sm text-[#4b5565] leading-relaxed">
                {mfaPending.mode === 'setup'
                  ? `Scan the QR code in Google Authenticator / Authy for ${mfaPending.email}, then enter the 6-digit code.`
                  : `Enter the 6-digit code from your authenticator app for ${mfaPending.email}.`}
              </p>
            </div>

            {mfaPending.mode === 'setup' && (
              <div className="space-y-3">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(mfaPending.otpauthUri)}`}
                  alt="Authenticator QR code"
                  className="mx-auto w-[180px] h-[180px] rounded-[12px] border border-[rgba(17,24,39,0.08)] bg-white"
                />
                <div className="text-center space-y-1">
                  <div className="text-[11px] text-[#6b7487]">Or enter this key manually</div>
                  <div className="font-mono text-xs tracking-wider text-[#111827] break-all px-2">
                    {mfaPending.secret}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div>
                <label htmlFor="mfa-code" className="block text-xs font-medium text-[#4b5565] mb-1.5">
                  6-digit code
                </label>
                <input
                  id="mfa-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full h-11 px-3.5 text-center text-lg tracking-[0.35em] font-mono border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                />
              </div>
              {error && (
                <div className="text-xs text-[#dc2626] bg-red-50 border border-red-100 rounded-[10px] px-3 py-2">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading || mfaCode.length !== 6}
                className="w-full h-11 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] disabled:opacity-60 rounded-[10px]"
              >
                {loading
                  ? 'Verifying…'
                  : mfaPending.mode === 'setup'
                  ? 'Confirm & continue'
                  : 'Verify & continue'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaPending(null);
                  setMfaCode('');
                  setError('');
                }}
                className="w-full h-9 text-xs font-medium text-[#4b5565] hover:text-[#111827]"
              >
                Back to sign in
              </button>
            </form>
          </div>
        ) : isAdmin && user?.must_change_password ? (
          <div className="max-w-md mx-auto mn-panel p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-[10px] bg-[#111827] text-teal-300 flex items-center justify-center">
                <KeyRound className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <h1 className="text-xl font-medium text-[#111827]">Set a new password</h1>
              <p className="text-sm text-[#4b5565] leading-relaxed">
                You signed in with a temporary password. Choose a new password of at least 10
                characters before opening the Super Admin console.
              </p>
            </div>
            <form onSubmit={handleForcedPasswordChange} className="space-y-4">
              <div>
                <label
                  htmlFor="forced-current"
                  className="block text-xs font-medium text-[#4b5565] mb-1.5"
                >
                  Temporary password
                </label>
                <input
                  id="forced-current"
                  type={showForcedPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={forcedPassword.current_password}
                  onChange={(e) =>
                    setForcedPassword({ ...forcedPassword, current_password: e.target.value })
                  }
                  className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                />
              </div>
              <div>
                <label
                  htmlFor="forced-new"
                  className="block text-xs font-medium text-[#4b5565] mb-1.5"
                >
                  New password
                </label>
                <div className="relative">
                  <input
                    id="forced-new"
                    type={showForcedPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={forcedPassword.new_password}
                    onChange={(e) =>
                      setForcedPassword({ ...forcedPassword, new_password: e.target.value })
                    }
                    className="w-full h-10 px-3.5 pr-10 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowForcedPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6b7487] hover:text-[#111827]"
                    aria-label={showForcedPassword ? 'Hide password' : 'Show password'}
                  >
                    {showForcedPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label
                  htmlFor="forced-confirm"
                  className="block text-xs font-medium text-[#4b5565] mb-1.5"
                >
                  Confirm new password
                </label>
                <input
                  id="forced-confirm"
                  type={showForcedPassword ? 'text' : 'password'}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={forcedPassword.confirm_password}
                  onChange={(e) =>
                    setForcedPassword({ ...forcedPassword, confirm_password: e.target.value })
                  }
                  className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                />
              </div>
              {error && (
                <div className="text-xs text-[#dc2626] bg-red-50 border border-red-100 rounded-[10px] px-3 py-2">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] disabled:opacity-60 rounded-[10px]"
              >
                {loading ? 'Updating…' : 'Save new password & continue'}
              </button>
            </form>
          </div>
        ) : isAdmin ? (
          <SuperAdminPortal user={user} onRequestAuth={() => {}} />
        ) : (
          <div className="max-w-md mx-auto mn-panel p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-[10px] bg-[#111827] text-teal-300 flex items-center justify-center">
                {adminState?.requiresSetup ? (
                  <KeyRound className="w-5 h-5" strokeWidth={1.5} />
                ) : (
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />
                )}
              </div>
              <h1 className="text-xl font-medium text-[#111827]">
                {adminState?.requiresSetup ? 'Claim Super Admin' : 'Super Admin sign in'}
              </h1>
              <p className="text-sm text-[#4b5565] leading-relaxed">
                {adminState?.requiresSetup
                  ? 'Set an administrator email and a password of at least 10 characters to claim this console'
                  : adminState?.hasEnvPasscode
                  ? 'Enter the server ADMIN_PASSCODE from backend/.env, then complete authenticator MFA'
                  : 'Sign in with email and password, then complete authenticator MFA'}
              </p>
            </div>

            {user && user.role !== 'admin' && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-[10px] px-3.5 py-2.5">
                Signed in as {user.email} ({user.role}). Continuing switches to Super Admin
              </div>
            )}

            <form onSubmit={handleAdminSubmit} className="space-y-4">
              {adminState?.requiresSetup && (
                <div>
                  <label htmlFor="admin-name" className="block text-xs font-medium text-[#4b5565] mb-1.5">
                    Name
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                </div>
              )}

              {!adminState?.hasEnvPasscode && (
                <div>
                  <label htmlFor="admin-email" className="block text-xs font-medium text-[#4b5565] mb-1.5">
                    Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@medinear.app"
                    className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                </div>
              )}

              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-[#4b5565] mb-1.5">
                  {adminState?.hasEnvPasscode ? 'Passcode' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={adminState?.requiresSetup ? 10 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 px-3.5 pr-10 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6b7487] hover:text-[#111827]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>

              {adminState?.requiresSetup && (
                <div>
                  <label
                    htmlFor="admin-confirm"
                    className="block text-xs font-medium text-[#4b5565] mb-1.5"
                  >
                    Confirm password
                  </label>
                  <input
                    id="admin-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 px-3.5 text-sm border border-[rgba(17,24,39,0.12)] rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30"
                  />
                </div>
              )}

              {error && (
                <div className="text-xs text-[#dc2626] bg-red-50 border border-red-100 rounded-[10px] px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !adminState}
                className="w-full h-11 text-sm font-medium text-white bg-[#0f766e] hover:bg-[#0b5f59] disabled:opacity-60 rounded-[10px]"
              >
                {loading
                  ? 'Working…'
                  : adminState?.requiresSetup
                  ? 'Claim Super Admin'
                  : 'Continue to MFA'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
