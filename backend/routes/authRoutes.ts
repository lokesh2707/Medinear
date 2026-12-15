import { Router } from 'express';
import { logAudit, createNotification, withTransaction } from '../db.ts';
import {
  hashPassword,
  verifyPassword,
  createSession,
  revokeSession,
  requireAuth,
  getAdminSetupState,
  verifyEnvPasscode,
  type AuthedRequest,
} from '../auth.ts';
import {
  buildOtpauthUri,
  consumeMfaChallenge,
  createMfaChallenge,
  generateMfaSecret,
  peekMfaChallenge,
  verifyTotp,
} from '../mfa.ts';
import { parseStrictCoordinates } from '../geocoding.ts';
import { Notification, Pharmacy, User } from '../models/index.ts';
import { loadPharmaciesForOwner, loadUserPublic } from '../queryHelpers.ts';
import { mapDoc, mapDocs } from '../mapDoc.ts';

function publicAdminUser(row: Record<string, unknown>) {
  const user = mapDoc(row);
  if (!user) return null;
  delete user.password_hash;
  delete user.password_salt;
  delete user.mfa_secret;
  user.mfa_enabled = Boolean(row.mfa_enabled);
  return user;
}

async function beginAdminMfa(res: import('express').Response, adminRow: Record<string, any>) {
  const userId = String(adminRow._id);
  const email = String(adminRow.email);

  if (adminRow.mfa_enabled && adminRow.mfa_secret) {
    const challengeToken = createMfaChallenge(userId, email);
    res.json({
      mfaRequired: true,
      challengeToken,
      email,
    });
    return;
  }

  const pendingSecret = generateMfaSecret();
  const challengeToken = createMfaChallenge(userId, email, pendingSecret);
  res.json({
    mfaSetupRequired: true,
    challengeToken,
    email,
    setup: {
      secret: pendingSecret,
      otpauthUri: buildOtpauthUri(pendingSecret, email),
    },
  });
}

export const authRouter = Router();

authRouter.get('/me', async (req: AuthedRequest, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  const pharmacies =
    req.user.role === 'pharmacy' ? await loadPharmaciesForOwner(req.user.id) : [];
  const unreadCount = await Notification.countDocuments({ user_id: req.user.id, is_read: 0 });
  res.json({ user: req.user, pharmacies, unreadCount });
});

authRouter.get('/admin-state', async (_req, res) => {
  res.json(await getAdminSetupState());
});

authRouter.post('/register', async (req, res) => {
  const {
    email,
    password,
    full_name,
    role,
    phone = '',
    address = '',
    area = '',
    city = '',
    state = '',
    country = '',
    pin_code = '',
    resolved_address = '',
    lat,
    lng,
    allergies = '',
    parent_org_name,
    branch_name,
    license_number,
    neighborhood = '',
    hours = '08:00 AM - 10:00 PM',
    is_24_7 = false,
  } = req.body || {};

  if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (typeof full_name !== 'string' || full_name.trim().length < 2 || full_name.length > 120) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (role !== 'customer' && role !== 'pharmacy') {
    res.status(400).json({ error: 'Registration role must be customer or pharmacy.' });
    return;
  }

  const coords = parseStrictCoordinates(lat, lng);
  if (!coords.valid) {
    res.status(400).json({
      error:
        'Coordinates must be valid numbers with latitude between -90 and 90 and longitude between -180 and 180.',
    });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const exists = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const effectiveArea = String(area || neighborhood || '').trim().slice(0, 120);
  const effectiveCity = String(city || '').trim().slice(0, 80);

  if (role === 'pharmacy') {
    if (!parent_org_name || !branch_name || !license_number || !address) {
      res.status(400).json({
        error:
          'Pharmacy registration requires organization name, branch name, license number, and street address.',
      });
      return;
    }
    if (!coords.provided || coords.lat === null || coords.lng === null) {
      res.status(400).json({
        error: 'Please locate and confirm your pharmacy address on the map before submitting registration.',
      });
      return;
    }
    const licExists = await Pharmacy.findOne({ license_number: String(license_number).trim() })
      .select('_id')
      .lean();
    if (licExists) {
      res.status(409).json({ error: 'A pharmacy with this license number is already registered.' });
      return;
    }
  }

  const { hash, salt } = hashPassword(password);
  const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  let phmId = '';
  await withTransaction(async (session) => {
    await User.create(
      [
        {
          _id: userId,
          email: normalizedEmail,
          password_hash: hash,
          password_salt: salt,
          role,
          full_name: full_name.trim(),
          phone: String(phone).slice(0, 40),
          address: String(address).trim().slice(0, 200),
          area: effectiveArea,
          city: effectiveCity,
          state: String(state).trim().slice(0, 80),
          country: String(country).trim().slice(0, 80),
          pin_code: String(pin_code).trim().slice(0, 24),
          resolved_address: String(resolved_address).trim().slice(0, 300),
          lat: coords.lat,
          lng: coords.lng,
          preferred_radius_km: 10,
          allergies: String(allergies).slice(0, 240),
          status: 'active',
          created_at: nowIso,
        },
      ],
      { session }
    );

    if (role === 'pharmacy') {
      phmId = `phm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const phmNeighborhood = effectiveArea || effectiveCity || 'General Area';
      await Pharmacy.create(
        [
          {
            _id: phmId,
            owner_user_id: userId,
            parent_org_name: String(parent_org_name).trim().slice(0, 120),
            branch_name: String(branch_name).trim().slice(0, 120),
            license_number: String(license_number).trim().slice(0, 60),
            verification_status: 'pending',
            address: String(address).trim().slice(0, 200),
            neighborhood: phmNeighborhood.slice(0, 80),
            area: effectiveArea,
            city: effectiveCity || phmNeighborhood.slice(0, 80),
            state: String(state).trim().slice(0, 80),
            country: String(country).trim().slice(0, 80),
            pin_code: String(pin_code).trim().slice(0, 24),
            resolved_address: String(resolved_address).trim().slice(0, 300),
            lat: coords.lat!,
            lng: coords.lng!,
            phone: String(phone || '').slice(0, 40),
            hours: String(hours).slice(0, 80),
            is_24_7: is_24_7 ? 1 : 0,
            reliability_score: 90,
            rating_avg: 5.0,
            review_count: 0,
            created_at: nowIso,
          },
        ],
        { session }
      );

      await logAudit(
        userId,
        full_name.trim(),
        'pharmacy',
        'PHARMACY_REGISTERED',
        'pharmacy',
        phmId,
        `Registered ${parent_org_name} — ${branch_name} (${license_number}) pending Super Admin approval`,
        session
      );
      await createNotification(
        userId,
        'Pharmacy Registration Submitted',
        `Your pharmacy ${parent_org_name} (${branch_name}) is pending Super Admin verification. You can prepare your inventory in the meantime.`,
        'info',
        session
      );
    } else {
      await createNotification(
        userId,
        'Welcome to MediNear',
        'Search verified nearby pharmacies, compare prices, and reserve medicines with StockProof locking.',
        'success',
        session
      );
    }
  });

  const token = await createSession(userId, role);
  const user = await loadUserPublic(userId);
  const pharmacies = role === 'pharmacy' ? await loadPharmaciesForOwner(userId) : [];
  res.status(201).json({ token, user, pharmacies });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = await User.findOne({
    email: email.trim().toLowerCase(),
    role: { $in: ['customer', 'pharmacy'] },
  }).lean();
  if (!row || !verifyPassword(password, row.password_hash, row.password_salt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (row.status !== 'active') {
    res.status(403).json({ error: 'This account has been suspended by a platform administrator.' });
    return;
  }

  const token = await createSession(String(row._id), row.role);
  const user = mapDoc(row as Record<string, unknown>);
  delete (user as Record<string, unknown>).password_hash;
  delete (user as Record<string, unknown>).password_salt;
  const pharmacies =
    row.role === 'pharmacy' ? await loadPharmaciesForOwner(String(row._id)) : [];
  res.json({ token, user, pharmacies });
});

authRouter.post('/demo', async (_req, res) => {
  res.status(410).json({
    error: 'Seeded demo accounts have been removed. Please register or sign in with your account.',
  });
});

authRouter.post('/admin/setup', async (req, res) => {
  const state = await getAdminSetupState();
  if (state.hasEnvPasscode) {
    res.status(403).json({
      error: 'Super Admin authentication is managed by the server ADMIN_PASSCODE environment secret.',
    });
    return;
  }
  if (state.isClaimed) {
    res.status(409).json({ error: 'Super Admin password has already been claimed. Please sign in.' });
    return;
  }

  const { email, password, full_name = 'MediNear Super Admin' } = req.body || {};
  if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
    res.status(400).json({ error: 'Valid admin email is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    res.status(400).json({ error: 'Admin password must be at least 10 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { hash, salt } = hashPassword(password);
  const adminId = 'usr_super_admin';
  const nowIso = new Date().toISOString();

  try {
    await withTransaction(async (session) => {
      const check = await User.findOne({ role: 'admin' }).session(session).select('_id').lean();
      if (check) throw new Error('ALREADY_CLAIMED');
      await User.create(
        [
          {
            _id: adminId,
            email: normalizedEmail,
            password_hash: hash,
            password_salt: salt,
            role: 'admin',
            full_name: String(full_name).trim().slice(0, 100),
            phone: '',
            address: 'MediNear Operations HQ',
            city: 'San Francisco',
            lat: 37.7749,
            lng: -122.4194,
            preferred_radius_km: 25,
            allergies: '',
            status: 'active',
            created_at: nowIso,
          },
        ],
        { session }
      );
      await logAudit(
        adminId,
        String(full_name).trim(),
        'admin',
        'ADMIN_CLAIMED',
        'system',
        adminId,
        'First-run Super Admin account claimed and locked',
        session
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Super Admin account has already been claimed.' });
      return;
    }
    res.status(409).json({ error: 'Could not claim Super Admin account (email may already be in use).' });
    return;
  }

  const claimed = await User.findById(adminId).lean();
  if (!claimed) {
    res.status(500).json({ error: 'Super Admin claim succeeded but account could not be loaded.' });
    return;
  }
  await beginAdminMfa(res, claimed as Record<string, any>);
});

authRouter.post('/admin/login', async (req, res) => {
  const { passcode, password, email } = req.body || {};
  const secretInput = typeof passcode === 'string' && passcode.length > 0 ? passcode : password;
  if (typeof secretInput !== 'string' || !secretInput) {
    res.status(400).json({ error: 'Admin password or passcode is required.' });
    return;
  }

  const state = await getAdminSetupState();

  if (state.hasEnvPasscode) {
    if (!verifyEnvPasscode(secretInput)) {
      res.status(401).json({ error: 'Invalid Super Admin passcode.' });
      return;
    }
    let adminUser = await User.findOne({ role: 'admin' }).lean();

    if (!adminUser) {
      const { hash, salt } = hashPassword(secretInput);
      const nowIso = new Date().toISOString();
      await User.create({
        _id: 'usr_super_admin',
        email: 'admin@medinear.app',
        password_hash: hash,
        password_salt: salt,
        role: 'admin',
        full_name: 'MediNear Super Admin',
        phone: '',
        address: 'Operations HQ',
        city: 'San Francisco',
        lat: 37.7749,
        lng: -122.4194,
        preferred_radius_km: 25,
        allergies: '',
        status: 'active',
        created_at: nowIso,
      });
      adminUser = await User.findById('usr_super_admin').lean();
    }

    if (!adminUser) {
      res.status(500).json({ error: 'Could not initialize Super Admin account.' });
      return;
    }

    await beginAdminMfa(res, adminUser as Record<string, any>);
    return;
  }

  if (!state.isClaimed) {
    res.status(400).json({ error: 'Super Admin password has not been configured yet. Complete first-run setup.' });
    return;
  }

  if (typeof email !== 'string' || !email.trim()) {
    res.status(400).json({ error: 'Admin email is required.' });
    return;
  }

  const adminRow = await User.findOne({
    role: 'admin',
    email: email.trim().toLowerCase(),
  }).lean();

  if (!adminRow || !verifyPassword(secretInput, adminRow.password_hash, adminRow.password_salt)) {
    res.status(401).json({ error: 'Invalid Super Admin credentials.' });
    return;
  }

  await beginAdminMfa(res, adminRow as Record<string, any>);
});

authRouter.post('/admin/mfa/verify', async (req, res) => {
  const { challengeToken, code } = req.body || {};
  if (typeof challengeToken !== 'string' || typeof code !== 'string') {
    res.status(400).json({ error: 'Authenticator challenge and 6-digit code are required.' });
    return;
  }

  const challenge = consumeMfaChallenge(challengeToken);
  if (!challenge || challenge.pendingSecret) {
    res.status(401).json({ error: 'Authenticator challenge expired. Sign in again.' });
    return;
  }

  const adminRow = await User.findById(challenge.userId).lean();
  if (!adminRow || adminRow.role !== 'admin' || !adminRow.mfa_enabled || !adminRow.mfa_secret) {
    res.status(401).json({ error: 'Authenticator is not configured for this admin.' });
    return;
  }
  if (!verifyTotp(adminRow.mfa_secret, code)) {
    res.status(401).json({ error: 'Invalid authenticator code.' });
    return;
  }

  const token = await createSession(String(adminRow._id), 'admin');
  const user = publicAdminUser(adminRow as Record<string, unknown>);
  res.json({ token, user, pharmacies: [] });
});

authRouter.post('/admin/mfa/confirm-setup', async (req, res) => {
  const { challengeToken, code } = req.body || {};
  if (typeof challengeToken !== 'string' || typeof code !== 'string') {
    res.status(400).json({ error: 'Authenticator challenge and 6-digit code are required.' });
    return;
  }

  const challenge = peekMfaChallenge(challengeToken);
  if (!challenge?.pendingSecret) {
    res.status(401).json({ error: 'Authenticator setup challenge expired. Sign in again.' });
    return;
  }
  if (!verifyTotp(challenge.pendingSecret, code)) {
    res.status(401).json({ error: 'Invalid authenticator code. Check the app and try again.' });
    return;
  }

  consumeMfaChallenge(challengeToken);
  await User.updateOne(
    { _id: challenge.userId, role: 'admin' },
    { mfa_enabled: true, mfa_secret: challenge.pendingSecret }
  );

  const token = await createSession(challenge.userId, 'admin');
  const user = await loadUserPublic(challenge.userId);
  await logAudit(
    challenge.userId,
    String(user?.full_name || 'Admin'),
    'admin',
    'ADMIN_MFA_ENABLED',
    'admin',
    challenge.userId,
    'Authenticator MFA enrolled on Super Admin sign-in'
  );
  res.json({ token, user, pharmacies: [] });
});

authRouter.post('/logout', requireAuth(), async (req: AuthedRequest, res) => {
  if (req.tokenHash) await revokeSession(req.tokenHash);
  res.json({ ok: true });
});

authRouter.patch('/profile', requireAuth(), async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const {
    full_name,
    phone,
    address,
    area,
    city,
    state,
    country,
    pin_code,
    resolved_address,
    lat,
    lng,
    preferred_radius_km,
    allergies,
  } = req.body || {};

  if (typeof full_name === 'string' && full_name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }

  const coords = parseStrictCoordinates(lat, lng);
  if (!coords.valid) {
    res.status(400).json({
      error: 'Invalid coordinates: latitude must be between -90 and 90 and longitude between -180 and 180.',
    });
    return;
  }

  const user = await User.findById(userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (typeof full_name === 'string') user.full_name = full_name.trim().slice(0, 120);
  if (typeof phone === 'string') user.phone = phone.trim().slice(0, 40);
  if (typeof address === 'string') user.address = address.trim().slice(0, 200);
  if (typeof area === 'string') user.area = area.trim().slice(0, 120);
  if (typeof city === 'string') user.city = city.trim().slice(0, 80);
  if (typeof state === 'string') user.state = state.trim().slice(0, 80);
  if (typeof country === 'string') user.country = country.trim().slice(0, 80);
  if (typeof pin_code === 'string') user.pin_code = pin_code.trim().slice(0, 24);
  if (typeof resolved_address === 'string') user.resolved_address = resolved_address.trim().slice(0, 300);
  if (coords.provided) {
    user.lat = coords.lat!;
    user.lng = coords.lng!;
  }
  if (typeof preferred_radius_km === 'number' && preferred_radius_km > 0) {
    user.preferred_radius_km = Math.min(100, preferred_radius_km);
  }
  if (typeof allergies === 'string') user.allergies = allergies.trim().slice(0, 300);
  await user.save();

  const updated = await loadUserPublic(userId);
  res.json({ user: updated });
});

authRouter.get('/notifications', requireAuth(), async (req: AuthedRequest, res) => {
  const rows = await Notification.find({ user_id: req.user!.id })
    .sort({ created_at: -1 })
    .limit(40)
    .lean();
  res.json({ notifications: mapDocs(rows as Array<Record<string, unknown>>) });
});

authRouter.patch('/notifications/:id/read', requireAuth(), async (req: AuthedRequest, res) => {
  await Notification.updateOne(
    { _id: req.params.id, user_id: req.user!.id },
    { is_read: 1 }
  );
  res.json({ ok: true });
});

authRouter.post('/notifications/read-all', requireAuth(), async (req: AuthedRequest, res) => {
  await Notification.updateMany({ user_id: req.user!.id }, { is_read: 1 });
  res.json({ ok: true });
});