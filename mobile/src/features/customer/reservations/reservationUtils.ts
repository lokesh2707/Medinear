import type { ReservationStatus } from '../../../types/customer.types';

export interface CountdownInfo {
  label: string;
  expired: boolean;
  secondsLeft: number;
}

export function formatServerCountdown(expiresIso: string, nowMs = Date.now()): CountdownInfo {
  const targetMs = new Date(expiresIso).getTime();
  if (!Number.isFinite(targetMs)) {
    return { label: 'Expired', expired: true, secondsLeft: 0 };
  }
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return { label: 'Expired', expired: true, secondsLeft: 0 };
  }
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return {
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    expired: false,
    secondsLeft: diffSec,
  };
}

export function canDisplayReservationQr(
  status: ReservationStatus,
  expiresIso: string,
  qrToken?: string | null,
  nowMs = Date.now()
): boolean {
  if (!qrToken) return false;
  if (status !== 'pending' && status !== 'confirmed') return false;
  return !formatServerCountdown(expiresIso, nowMs).expired;
}
