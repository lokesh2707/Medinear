import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateMfaSecret(bytes = 20): string {
  return base32Encode(crypto.randomBytes(bytes));
}

export function buildOtpauthUri(secret: string, email: string, issuer = 'MediNear'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
}

export function verifyTotp(secret: string, code: string, window = 1): boolean {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (let w = -window; w <= window; w += 1) {
    if (generateTotp(secret, counter + w) === normalized) return true;
  }
  return false;
}

function generateTotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  let c = counter;
  for (let i = 7; i >= 0; i -= 1) {
    buf[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.replace(/=+$/g, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

type MfaChallenge = {
  userId: string;
  email: string;
  expiresAt: number;
  pendingSecret?: string;
};

const challenges = new Map<string, MfaChallenge>();

export function createMfaChallenge(
  userId: string,
  email: string,
  pendingSecret?: string
): string {
  const token = crypto.randomBytes(24).toString('hex');
  challenges.set(token, {
    userId,
    email,
    pendingSecret,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });
  return token;
}

export function consumeMfaChallenge(token: string): MfaChallenge | null {
  const challenge = challenges.get(token);
  if (!challenge) return null;
  if (challenge.expiresAt <= Date.now()) {
    challenges.delete(token);
    return null;
  }
  challenges.delete(token);
  return challenge;
}

export function peekMfaChallenge(token: string): MfaChallenge | null {
  const challenge = challenges.get(token);
  if (!challenge) return null;
  if (challenge.expiresAt <= Date.now()) {
    challenges.delete(token);
    return null;
  }
  return challenge;
}
