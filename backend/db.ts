import mongoose, { type ClientSession } from 'mongoose';

import {
  AuditLog,
  Batch,
  Category,
  Dispute,
  FraudAlert,
  Generic,
  GeocodeCache,
  Inventory,
  Medicine,
  MedicineAlternative,
  Notification,
  Pharmacy,
  PlatformConfig,
  Reservation,
  Review,
  Session,
  StockConfirmation,
  User,
} from './models/index.ts';

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/medinear';

export async function connectMongo(): Promise<void> {
  const configuredUri = (process.env.MONGODB_URI || '').trim();
  if (process.env.NODE_ENV === 'production' && !configuredUri) {
    throw new Error('MONGODB_URI environment variable is required in production.');
  }
  const uri = configuredUri || DEFAULT_URI;
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log('Connected to MongoDB.');
}

export async function initializeIndexes(): Promise<void> {
  await Promise.all([
    PlatformConfig.init(),
    User.init(),
    Session.init(),
    Category.init(),
    Generic.init(),
    Medicine.init(),
    MedicineAlternative.init(),
    Pharmacy.init(),
    Inventory.init(),
    Batch.init(),
    StockConfirmation.init(),
    Reservation.init(),
    Review.init(),
    Dispute.init(),
    Notification.init(),
    FraudAlert.init(),
    AuditLog.init(),
    GeocodeCache.init(),
  ]);
}

export async function withTransaction<T>(fn: (session: ClientSession | null) => Promise<T>): Promise<T> {
  // Standalone local MongoDB (typical Compass + local service) does not support
  // multi-document transactions. Prefer real transactions when available, else
  // run the same logic without a session so local/dev still works.
  const session = await mongoose.startSession();
  try {
    let result!: T;
    try {
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const needsReplicaSet =
        /Transaction numbers are only allowed on a replica set member/i.test(message) ||
        /replica set/i.test(message) ||
        /IllegalOperation/i.test(message);
      if (!needsReplicaSet || process.env.NODE_ENV === 'production') throw err;
      return await fn(null);
    }
  } finally {
    await session.endSession();
  }
}

export async function getConfigMap(): Promise<Record<string, string>> {
  const rows = await PlatformConfig.find().lean();
  const result: Record<string, string> = {};
  for (const r of rows) {
    result[String(r._id)] = r.value;
  }
  return result;
}

export async function getConfigNumber(key: string, fallback: number): Promise<number> {
  const row = await PlatformConfig.findById(key).lean();
  if (!row) return fallback;
  const parsed = Number(row.value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sessionOpt(session?: ClientSession | null): { session: ClientSession } | Record<string, never> {
  return session ? { session } : {};
}

export async function setConfigValue(
  key: string,
  value: string,
  session?: ClientSession | null
): Promise<void> {
  await PlatformConfig.updateOne({ _id: key }, { _id: key, value }, { upsert: true, ...sessionOpt(session) });
}

export async function logAudit(
  actorId: string,
  actorName: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string,
  session?: ClientSession | null
): Promise<void> {
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await AuditLog.create(
    [
      {
        _id: id,
        actor_id: actorId,
        actor_name: actorName,
        actor_role: actorRole,
        action,
        target_type: targetType,
        target_id: targetId,
        details,
        created_at: new Date().toISOString(),
      },
    ],
    sessionOpt(session)
  );
}

export async function createNotification(
  userId: string,
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'alert' = 'info',
  session?: ClientSession | null
): Promise<void> {
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await Notification.create(
    [
      {
        _id: id,
        user_id: userId,
        title,
        message,
        type,
        is_read: 0,
        created_at: new Date().toISOString(),
      },
    ],
    sessionOpt(session)
  );
}