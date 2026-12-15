import {
  createNotification,
  getConfigMap,
  getConfigNumber,
  logAudit,
  withTransaction,
} from './db.ts';
import {
  Dispute,
  FraudAlert,
  Inventory,
  Medicine,
  Pharmacy,
  Reservation,
  User,
} from './models/index.ts';

export interface FreshnessResult {
  score: number;
  label: 'Fresh' | 'Aging' | 'Stale' | 'Unverified';
  ageMinutes: number | null;
}

export function computeFreshness(
  verifiedAt: string | null | undefined,
  freshHours = 2,
  agingHours = 8
): FreshnessResult {
  if (!verifiedAt) {
    return { score: 0, label: 'Unverified', ageMinutes: null };
  }
  const diffMs = Math.max(0, Date.now() - new Date(verifiedAt).getTime());
  const ageMinutes = Math.floor(diffMs / 60000);
  const ageHours = ageMinutes / 60;

  if (ageHours <= freshHours) {
    const score = Math.round(100 - (ageHours / Math.max(freshHours, 0.5)) * 18);
    return { score: Math.max(82, Math.min(100, score)), label: 'Fresh', ageMinutes };
  }
  if (ageHours <= agingHours) {
    const progress = (ageHours - freshHours) / Math.max(agingHours - freshHours, 1);
    const score = Math.round(81 - progress * 36);
    return { score: Math.max(45, Math.min(81, score)), label: 'Aging', ageMinutes };
  }
  const staleDecay = Math.min(44, Math.floor((ageHours - agingHours) * 2.5));
  return { score: Math.max(5, 44 - staleDecay), label: 'Stale', ageMinutes };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export async function sweepExpiredReservations(): Promise<number> {
  const cfg = await getConfigMap();
  if (cfg.auto_release_enabled === 'false') return 0;

  const nowIso = new Date().toISOString();
  const expiredRows = await Reservation.find({
    status: { $in: ['pending', 'confirmed'] },
    expires_at: { $lte: nowIso },
  }).lean();

  if (expiredRows.length === 0) return 0;

  const medIds = [...new Set(expiredRows.map((r) => r.medicine_id))];
  const meds = await Medicine.find({ _id: { $in: medIds } })
    .select('brand_name')
    .lean();
  const brandMap = new Map(meds.map((m) => [String(m._id), m.brand_name]));

  await withTransaction(async (session) => {
    for (const row of expiredRows) {
      await Reservation.updateOne({ _id: row._id }, { status: 'expired' }, { session });
      const inv = await Inventory.findById(row.inventory_id).session(session);
      if (inv) {
        inv.locked_qty = Math.max(0, inv.locked_qty - row.quantity);
        inv.updated_at = nowIso;
        await inv.save({ session });
      }

      await createNotification(
        row.customer_id,
        'Reservation Expired & Stock Released',
        `Reservation ${row.code} for ${brandMap.get(row.medicine_id) || 'medicine'} (Qty ${row.quantity}) expired. Locked stock was automatically released back to StockProof inventory.`,
        'warning',
        session
      );

      await logAudit(
        'system_stockproof',
        'StockProof Engine',
        'admin',
        'AUTO_STOCK_RELEASE',
        'reservation',
        String(row._id),
        `Auto-released ${row.quantity} unit(s) for expired reservation ${row.code}`,
        session
      );
    }
  });

  return expiredRows.length;
}

export async function recalculatePharmacyReliability(pharmacyId: string): Promise<number> {
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const invRows = await Inventory.find({ pharmacy_id: pharmacyId })
    .select('verified_at confirmation_status incorrect_flag_count')
    .lean();

  let freshnessAvg = 90;
  let totalFlags = 0;
  if (invRows.length > 0) {
    let sum = 0;
    for (const inv of invRows) {
      sum += computeFreshness(inv.verified_at, freshHours, agingHours).score;
      totalFlags += inv.incorrect_flag_count || 0;
    }
    freshnessAvg = sum / invRows.length;
  }

  const resAgg = await Reservation.aggregate([
    { $match: { pharmacy_id: pharmacyId } },
    {
      $group: {
        _id: null,
        fulfilled: { $sum: { $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
      },
    },
  ]);
  const fulfilled = resAgg[0]?.fulfilled || 0;
  const cancelled = resAgg[0]?.cancelled || 0;
  const totalDecided = fulfilled + cancelled;
  const fulfillmentScore = totalDecided > 0 ? (fulfilled / totalDecided) * 100 : 94;

  const dispAgg = await Dispute.aggregate([
    { $match: { pharmacy_id: pharmacyId } },
    {
      $group: {
        _id: null,
        upheld: { $sum: { $cond: [{ $eq: ['$status', 'upheld'] }, 1, 0] } },
        open_cnt: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
      },
    },
  ]);
  const upheldDisputes = dispAgg[0]?.upheld || 0;
  const openDisputes = dispAgg[0]?.open_cnt || 0;

  const weighted =
    freshnessAvg * 0.45 +
    fulfillmentScore * 0.55 -
    upheldDisputes * 8 -
    openDisputes * 2.5 -
    totalFlags * 3;

  const finalScore = Math.max(25, Math.min(100, Number(weighted.toFixed(1))));
  await Pharmacy.updateOne({ _id: pharmacyId }, { reliability_score: finalScore });
  return finalScore;
}

export async function runAnomalyAndFraudSweep(): Promise<{
  newAlerts: number;
  flaggedInventory: number;
}> {
  const burstLimit = await getConfigNumber('fraud_reservation_burst_limit', 5);
  let newAlerts = 0;
  let flaggedInventory = 0;
  const nowIso = new Date().toISOString();

  const insertAlertIfNew = async (
    alertType: string,
    severity: 'low' | 'medium' | 'high',
    entityType: string,
    entityId: string,
    entityName: string,
    summary: string
  ) => {
    const existing = await FraudAlert.findOne({
      alert_type: alertType,
      entity_id: entityId,
      status: { $in: ['open', 'investigating'] },
    }).lean();
    if (!existing) {
      const id = `frd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await FraudAlert.create({
        _id: id,
        alert_type: alertType,
        severity,
        entity_type: entityType,
        entity_id: entityId,
        entity_name: entityName,
        summary,
        status: 'open',
        created_at: nowIso,
      });
      newAlerts++;
    }
  };

  const invAll = await Inventory.find().lean();
  const medIds = [...new Set(invAll.map((i) => i.medicine_id))];
  const phmIds = [...new Set(invAll.map((i) => i.pharmacy_id))];
  const [meds, phms] = await Promise.all([
    Medicine.find({ _id: { $in: medIds } }).lean(),
    Pharmacy.find({ _id: { $in: phmIds } }).lean(),
  ]);
  const medMap = new Map(meds.map((m) => [String(m._id), m]));
  const phmMap = new Map(phms.map((p) => [String(p._id), p]));

  for (const inv of invAll) {
    const med = medMap.get(inv.medicine_id);
    const phm = phmMap.get(inv.pharmacy_id);
    if (!med || !phm || inv.price <= med.mrp * 1.35) continue;
    const pct = Math.round(((inv.price - med.mrp) / med.mrp) * 100);
    await insertAlertIfNew(
      'Price Gouging Anomaly',
      'high',
      'inventory',
      String(inv._id),
      `${phm.parent_org_name} — ${phm.branch_name}`,
      `${med.brand_name} listed at $${inv.price.toFixed(2)} (${pct}% above MRP $${med.mrp.toFixed(2)}).`
    );
  }

  const disputedItems = await Dispute.aggregate([
    { $match: { status: { $in: ['open', 'upheld'] } } },
    { $group: { _id: '$inventory_id', cnt: { $sum: 1 } } },
    { $match: { cnt: { $gte: 2 } } },
  ]);

  for (const row of disputedItems) {
    const inv = invAll.find((i) => String(i._id) === row._id);
    if (!inv) continue;
    const med = medMap.get(inv.medicine_id);
    const phm = phmMap.get(inv.pharmacy_id);
    await Inventory.updateOne(
      { _id: row._id },
      {
        confirmation_status: 'disputed',
        incorrect_flag_count: Math.max(inv.incorrect_flag_count || 0, row.cnt),
        updated_at: nowIso,
      }
    );
    flaggedInventory++;

    await insertAlertIfNew(
      'Incorrect Availability Cluster',
      'medium',
      'inventory',
      row._id,
      phm ? `${phm.parent_org_name} — ${phm.branch_name}` : row._id,
      `${row.cnt} active/upheld customer stock disputes on ${med?.brand_name || 'medicine'}. StockProof flagged item for audit.`
    );
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const hoarders = await Reservation.aggregate([
    {
      $match: {
        created_at: { $gte: since24h },
        status: { $in: ['pending', 'confirmed', 'expired', 'cancelled'] },
      },
    },
    { $group: { _id: '$customer_id', cnt: { $sum: 1 } } },
    { $match: { cnt: { $gte: burstLimit } } },
  ]);

  for (const row of hoarders) {
    const user = await User.findById(row._id).select('full_name').lean();
    await insertAlertIfNew(
      'Reservation Hoarding Burst',
      'high',
      'customer',
      row._id,
      user?.full_name || row._id,
      `Customer placed ${row.cnt} unfulfilled reservations within 24 hours (threshold: ${burstLimit}).`
    );
  }

  const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const staleRows = await Inventory.find({
    total_qty: { $gt: 0 },
    confirmation_status: 'confirmed',
    $or: [{ verified_at: null }, { verified_at: { $lt: staleThreshold } }],
  }).select('_id');

  for (const r of staleRows) {
    await Inventory.updateOne({ _id: r._id }, { confirmation_status: 'needs_reverification' });
    flaggedInventory++;
  }

  return { newAlerts, flaggedInventory };
}