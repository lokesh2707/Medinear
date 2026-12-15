import { Router } from 'express';
import { getConfigNumber, logAudit, createNotification, withTransaction } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import {
  computeFreshness,
  sweepExpiredReservations,
  recalculatePharmacyReliability,
  runAnomalyAndFraudSweep,
} from '../stockproof.ts';
import { parseStrictCoordinates } from '../geocoding.ts';
import {
  AuditLog,
  Batch,
  Category,
  CategoryRequest,
  Dispute,
  Inventory,
  Medicine,
  MedicineRequest,
  Pharmacy,
  Reservation,
  StockConfirmation,
  User,
} from '../models/index.ts';
import { loadMedicinesWithRelations } from '../queryHelpers.ts';
import { mapDoc, mapDocs, withDoc } from '../mapDoc.ts';

export const pharmacyRouter = Router();

pharmacyRouter.use(requireAuth(['pharmacy']));

async function getOwnedInventoryItem(
  inventoryId: string,
  ownerId: string
): Promise<Record<string, any> | null> {
  const inv = await Inventory.findById(inventoryId).lean();
  if (!inv) return null;
  const phm = await Pharmacy.findById(inv.pharmacy_id).lean();
  if (!phm || phm.owner_user_id !== ownerId) return null;
  const med = await Medicine.findById(inv.medicine_id).select('brand_name').lean();
  return withDoc(inv as Record<string, unknown>, {
    owner_user_id: phm.owner_user_id,
    brand_name: med?.brand_name,
  });
}

async function getOwnedBranch(
  ownerId: string,
  branchId?: string
): Promise<Record<string, any> | null> {
  const query = branchId
    ? { _id: branchId, owner_user_id: ownerId }
    : { owner_user_id: ownerId };
  const row = branchId
    ? await Pharmacy.findOne(query).lean()
    : await Pharmacy.findOne(query).sort({ created_at: 1 }).lean();
  return row ? mapDoc(row as Record<string, unknown>) : null;
}

pharmacyRouter.get('/dashboard', async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const ownerId = req.user!.id;
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);
  const lowStockThreshold = await getConfigNumber('low_stock_threshold', 12);
  const expiryAlertDays = await getConfigNumber('expiry_alert_days', 45);

  const branches = mapDocs(
    (await Pharmacy.find({ owner_user_id: ownerId }).sort({ created_at: 1 }).lean()) as Array<
      Record<string, unknown>
    >
  );

  if (branches.length === 0) {
    res.json({ branches: [], activeBranch: null });
    return;
  }

  const requestedBranchId = String(req.query.branchId || '');
  const activeBranch =
    branches.find((b) => b.id === requestedBranchId) || branches[0];

  const invRows = await Inventory.find({ pharmacy_id: activeBranch.id }).lean();
  const medsCatalog = await loadMedicinesWithRelations();
  const medMap = new Map(medsCatalog.map((m) => [m.id, m]));
  const inventory = invRows
    .map((invRow): Record<string, any> | null => {
      const m = medMap.get(invRow.medicine_id);
      if (!m) return null;
      const inv = mapDoc(invRow as Record<string, unknown>);
      const available_qty = Math.max(0, inv.total_qty - inv.locked_qty);
      const freshness = computeFreshness(inv.verified_at, freshHours, agingHours);
      return {
        ...inv,
        brand_name: m.brand_name,
        strength: m.strength,
        dosage_form: m.dosage_form,
        mrp: m.mrp,
        barcode: m.barcode,
        rx_required: m.rx_required,
        molecule_name: m.molecule_name,
        category_name: m.category_name,
        available_qty,
        freshness,
        is_low_stock: available_qty <= lowStockThreshold,
        inventory_value: Number((inv.total_qty * inv.price).toFixed(2)),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a!.brand_name as string).localeCompare(b!.brand_name as string)) as Array<
    Record<string, any>
  >;

  const nowMs = Date.now();
  const batchRows = await Batch.find({ pharmacy_id: activeBranch.id }).sort({ expiry_date: 1 }).lean();
  const batches = batchRows.map((bRow): Record<string, any> => {
    const m = medMap.get(bRow.medicine_id);
    const b = mapDoc(bRow as Record<string, unknown>);
    const daysToExpiry = Math.ceil((new Date(b.expiry_date).getTime() - nowMs) / 86400000);
    let expiry_status: 'expired' | 'critical' | 'warning' | 'healthy' = 'healthy';
    if (daysToExpiry <= 0 || b.status === 'expired') expiry_status = 'expired';
    else if (daysToExpiry <= 30) expiry_status = 'critical';
    else if (daysToExpiry <= expiryAlertDays) expiry_status = 'warning';
    return {
      ...b,
      brand_name: m?.brand_name,
      strength: m?.strength,
      days_to_expiry: daysToExpiry,
      expiry_status,
    };
  });

  const resRows = await Reservation.find({ pharmacy_id: activeBranch.id }).sort({ created_at: -1 }).lean();
  const reservations = await Promise.all(
    mapDocs(resRows as Array<Record<string, unknown>>).map(async (r): Promise<Record<string, any>> => {
      const [m, u] = await Promise.all([
        Medicine.findById(r.medicine_id).select('brand_name strength').lean(),
        User.findById(r.customer_id).select('full_name phone').lean(),
      ]);
      return {
        ...r,
        brand_name: m?.brand_name,
        strength: m?.strength,
        customer_name: u?.full_name,
        customer_phone: u?.phone,
      };
    })
  );

  const dispRows = await Dispute.find({ pharmacy_id: activeBranch.id }).sort({ created_at: -1 }).lean();
  const disputes = await Promise.all(
    mapDocs(dispRows as Array<Record<string, unknown>>).map(async (d) => {
      const [m, u] = await Promise.all([
        Medicine.findById(d.medicine_id).select('brand_name').lean(),
        User.findById(d.customer_id).select('full_name').lean(),
      ]);
      return { ...d, brand_name: m?.brand_name, customer_name: u?.full_name };
    })
  );

  const confRows = await StockConfirmation.find({ pharmacy_id: activeBranch.id })
    .sort({ confirmed_at: -1 })
    .limit(25)
    .lean();
  const confirmations = mapDocs(confRows as Array<Record<string, unknown>>).map((sc) => ({
    ...sc,
    brand_name: medMap.get(sc.medicine_id)?.brand_name,
  }));

  const masterCatalog = medsCatalog.map((m) => ({
    id: m.id,
    brand_name: m.brand_name,
    strength: m.strength,
    mrp: m.mrp,
    barcode: m.barcode,
    category_name: m.category_name,
    molecule_name: m.molecule_name,
  }));

  // Analytics & Inventory Breakdown
  const categoryValuation: Record<string, { category: string; units: number; value: number }> = {};
  for (const inv of inventory) {
    const k = inv.category_name;
    if (!categoryValuation[k]) categoryValuation[k] = { category: k, units: 0, value: 0 };
    categoryValuation[k].units += inv.total_qty;
    categoryValuation[k].value = Number((categoryValuation[k].value + inv.inventory_value).toFixed(2));
  }

  const fulfilledRevenue = reservations
    .filter((r) => r.status === 'fulfilled')
    .reduce((sum, r) => sum + r.total_price, 0);
  const activeReservationsCount = reservations.filter(
    (r) => r.status === 'pending' || r.status === 'confirmed'
  ).length;
  const freshCount = inventory.filter(
    (i) => i.freshness.label === 'Fresh' && i.confirmation_status === 'confirmed'
  ).length;

  const lowStockAlerts = inventory.filter((i) => i.is_low_stock);
  const expiryAlerts = batches.filter(
    (b) => b.status !== 'quarantined' && (b.expiry_status === 'expired' || b.expiry_status === 'critical' || b.expiry_status === 'warning')
  );

  const [categoriesDocs, catReqDocs, medReqDocs] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    CategoryRequest.find({ owner_user_id: ownerId }).sort({ updated_at: -1 }).lean(),
    MedicineRequest.find({ owner_user_id: ownerId }).sort({ updated_at: -1 }).lean(),
  ]);

  res.json({
    branches,
    activeBranch,
    thresholds: { lowStockThreshold, expiryAlertDays, freshHours, agingHours },
    kpis: {
      totalSkus: inventory.length,
      totalUnits: inventory.reduce((s, x) => s + x.total_qty, 0),
      lockedUnits: inventory.reduce((s, x) => s + x.locked_qty, 0),
      inventoryValue: Number(inventory.reduce((s, x) => s + x.inventory_value, 0).toFixed(2)),
      fulfilledRevenue: Number(fulfilledRevenue.toFixed(2)),
      activeReservations: activeReservationsCount,
      freshCompliancePct: inventory.length > 0 ? Math.round((freshCount / inventory.length) * 100) : 100,
      lowStockCount: lowStockAlerts.length,
      expiryAlertCount: expiryAlerts.length,
    },
    inventory,
    batches,
    lowStockAlerts,
    expiryAlerts,
    reservations,
    disputes,
    confirmations,
    masterCatalog,
    categories: mapDocs(categoriesDocs),
    categoryRequests: mapDocs(catReqDocs),
    medicineRequests: mapDocs(medReqDocs),
    analytics: {
      categoryValuation: Object.values(categoryValuation),
      freshnessDistribution: [
        { name: 'Fresh', count: inventory.filter((i) => i.freshness.label === 'Fresh').length },
        { name: 'Aging', count: inventory.filter((i) => i.freshness.label === 'Aging').length },
        { name: 'Stale', count: inventory.filter((i) => i.freshness.label === 'Stale').length },
        { name: 'Disputed', count: inventory.filter((i) => i.confirmation_status === 'disputed').length },
      ],
    },
  });
});

// Multi-Branch Management: Add a new branch under the same pharmacy organization
pharmacyRouter.post('/branches', async (req: AuthedRequest, res) => {
  const existing = await getOwnedBranch(req.user!.id);
  const {
    parent_org_name = existing?.parent_org_name || 'Partner Pharmacy',
    branch_name,
    license_number,
    address,
    neighborhood = '',
    area = '',
    city = '',
    state = '',
    country = '',
    pin_code = '',
    resolved_address = '',
    phone = req.user!.phone || '',
    hours = '08:00 AM - 09:00 PM',
    is_24_7 = false,
    lat,
    lng,
  } = req.body || {};

  const effectiveArea = String(area || neighborhood || '').trim().slice(0, 120);
  const effectiveCity = String(city || '').trim().slice(0, 80);

  if (!branch_name || !license_number || !address || (!effectiveArea && !effectiveCity)) {
    res.status(400).json({ error: 'Branch name, license number, street address, and area/city are required.' });
    return;
  }

  const coords = parseStrictCoordinates(lat, lng);
  if (!coords.provided || !coords.valid || coords.lat === null || coords.lng === null) {
    res.status(400).json({
      error: 'Please locate and confirm a valid branch address on the map (latitude -90..90, longitude -180..180).',
    });
    return;
  }

  const dup = await Pharmacy.findOne({ license_number: String(license_number).trim() }).select('_id').lean();
  if (dup) {
    res.status(409).json({ error: 'A pharmacy branch with this license number already exists.' });
    return;
  }

  const branchId = `phm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const effectiveNeighborhood = (effectiveArea || effectiveCity || 'General Area').slice(0, 80);

  await Pharmacy.create({
    _id: branchId,
    owner_user_id: req.user!.id,
    parent_org_name: String(parent_org_name).trim().slice(0, 120),
    branch_name: String(branch_name).trim().slice(0, 120),
    license_number: String(license_number).trim().slice(0, 60),
    verification_status: 'pending',
    address: String(address).trim().slice(0, 200),
    neighborhood: effectiveNeighborhood,
    area: effectiveArea,
    city: effectiveCity || effectiveNeighborhood,
    state: String(state).trim().slice(0, 80),
    country: String(country).trim().slice(0, 80),
    pin_code: String(pin_code).trim().slice(0, 24),
    resolved_address: String(resolved_address).trim().slice(0, 300),
    lat: coords.lat,
    lng: coords.lng,
    phone: String(phone).slice(0, 40),
    hours: String(hours).slice(0, 80),
    is_24_7: is_24_7 ? 1 : 0,
    reliability_score: 92,
    rating_avg: 4.8,
    review_count: 0,
    created_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'BRANCH_ADDED',
    'pharmacy',
    branchId,
    `Added new branch ${branch_name} (${license_number}) pending verification`
  );

  res.status(201).json({ ok: true, branchId });
});

// Multi-Branch Inventory Transfer
pharmacyRouter.post('/branches/transfer', async (req: AuthedRequest, res) => {
  const { from_branch_id, to_branch_id, medicine_id, quantity } = req.body || {};
  const qty = Number(quantity);

  if (!from_branch_id || !to_branch_id || !medicine_id || from_branch_id === to_branch_id) {
    res.status(400).json({ error: 'Select two distinct branches and a medicine to transfer.' });
    return;
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
    res.status(400).json({ error: 'Transfer quantity must be an integer between 1 and 500.' });
    return;
  }

  const fromBranch = await getOwnedBranch(req.user!.id, from_branch_id);
  const toBranch = await getOwnedBranch(req.user!.id, to_branch_id);
  if (!fromBranch || !toBranch) {
    res.status(403).json({ error: 'You can only transfer inventory between branches you own.' });
    return;
  }

  const sourceInvRow = await Inventory.findOne({
    pharmacy_id: from_branch_id,
    medicine_id,
  }).lean();
  const sourceInv = sourceInvRow ? mapDoc(sourceInvRow as Record<string, unknown>) : null;

  if (!sourceInv || sourceInv.total_qty - sourceInv.locked_qty < qty) {
    res.status(409).json({ error: 'Insufficient unlocked stock in the source branch.' });
    return;
  }

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    const srcDoc = await Inventory.findById(sourceInv.id).session(session);
    if (!srcDoc) throw new Error('SOURCE_MISSING');
    srcDoc.total_qty -= qty;
    srcDoc.verified_at = nowIso;
    srcDoc.updated_at = nowIso;
    await srcDoc.save({ session });

    const destInvRow = await Inventory.findOne({
      pharmacy_id: to_branch_id,
      medicine_id,
    })
      .session(session)
      .lean();

    if (destInvRow) {
      await Inventory.updateOne(
        { _id: destInvRow._id },
        {
          $inc: { total_qty: qty },
          confirmation_status: 'confirmed',
          verified_at: nowIso,
          verified_by: req.user!.full_name,
          updated_at: nowIso,
        },
        { session }
      );
    } else {
      const newInvId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await Inventory.create(
        [
          {
            _id: newInvId,
            pharmacy_id: to_branch_id,
            medicine_id,
            price: sourceInv.price,
            total_qty: qty,
            locked_qty: 0,
            confirmation_status: 'confirmed',
            verified_at: nowIso,
            verified_by: req.user!.full_name,
            incorrect_flag_count: 0,
            updated_at: nowIso,
          },
        ],
        { session }
      );
    }

    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'pharmacy',
      'MULTI_BRANCH_TRANSFER',
      'inventory',
      medicine_id,
      `Transferred ${qty} unit(s) from ${fromBranch.branch_name} to ${toBranch.branch_name}`,
      session
    );
  });

  res.json({ ok: true });
});

// Update Pharmacy Profile
pharmacyRouter.patch('/profile/:pharmacyId', async (req: AuthedRequest, res) => {
  const branch = await getOwnedBranch(req.user!.id, req.params.pharmacyId);
  if (!branch) {
    res.status(403).json({ error: 'Branch not found or access denied.' });
    return;
  }
  const {
    branch_name,
    address,
    neighborhood,
    area,
    city,
    state,
    country,
    pin_code,
    resolved_address,
    lat,
    lng,
    phone,
    hours,
    is_24_7,
  } = req.body || {};

  const coords = parseStrictCoordinates(lat, lng);
  if (!coords.valid) {
    res.status(400).json({
      error: 'Invalid coordinates: latitude must be between -90 and 90 and longitude between -180 and 180.',
    });
    return;
  }

  const nextArea = typeof area === 'string' && area.trim() ? area.trim().slice(0, 120) : null;
  const nextNeighborhood =
    typeof neighborhood === 'string' && neighborhood.trim()
      ? neighborhood.trim().slice(0, 80)
      : nextArea
      ? nextArea.slice(0, 80)
      : null;

  const phmDoc = await Pharmacy.findById(branch.id);
  if (!phmDoc) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }
  if (typeof branch_name === 'string' && branch_name.trim()) phmDoc.branch_name = branch_name.trim().slice(0, 120);
  if (typeof address === 'string' && address.trim()) phmDoc.address = address.trim().slice(0, 200);
  if (nextNeighborhood) phmDoc.neighborhood = nextNeighborhood;
  if (nextArea) phmDoc.area = nextArea;
  if (typeof city === 'string' && city.trim()) phmDoc.city = city.trim().slice(0, 80);
  if (typeof state === 'string') phmDoc.state = state.trim().slice(0, 80);
  if (typeof country === 'string') phmDoc.country = country.trim().slice(0, 80);
  if (typeof pin_code === 'string') phmDoc.pin_code = pin_code.trim().slice(0, 24);
  if (typeof resolved_address === 'string') phmDoc.resolved_address = resolved_address.trim().slice(0, 300);
  if (coords.provided) {
    phmDoc.lat = coords.lat!;
    phmDoc.lng = coords.lng!;
  }
  if (typeof phone === 'string' && phone.trim()) phmDoc.phone = phone.trim().slice(0, 40);
  if (typeof hours === 'string' && hours.trim()) phmDoc.hours = hours.trim().slice(0, 80);
  if (typeof is_24_7 === 'boolean') phmDoc.is_24_7 = is_24_7 ? 1 : 0;
  await phmDoc.save();
  const updated = mapDoc((await Pharmacy.findById(branch.id).lean()) as Record<string, unknown>);
  res.json({ ok: true, branch: updated });
});

// Add Medicine to Branch Inventory + Initial Batch
pharmacyRouter.post('/inventory', async (req: AuthedRequest, res) => {
  const {
    pharmacy_id,
    medicine_id,
    price,
    quantity,
    batch_number,
    manufacture_date,
    expiry_date,
  } = req.body || {};

  const branch = await getOwnedBranch(req.user!.id, pharmacy_id);
  if (!branch) {
    res.status(403).json({ error: 'Invalid branch ownership.' });
    return;
  }

  const numPrice = Number(price);
  const numQty = Number(quantity);
  if (!medicine_id || !Number.isFinite(numPrice) || numPrice <= 0 || !Number.isInteger(numQty) || numQty < 0) {
    res.status(400).json({ error: 'Medicine, positive selling price, and non-negative quantity are required.' });
    return;
  }

  const med = await Medicine.findById(medicine_id).select('brand_name').lean();
  if (!med) {
    res.status(404).json({ error: 'Medicine not found in master catalog.' });
    return;
  }

  const existingInv = await Inventory.findOne({ pharmacy_id: branch.id, medicine_id }).select('_id').lean();
  if (existingInv) {
    res.status(409).json({
      error: 'This medicine is already in this branch inventory. Update its stock or add a batch instead.',
    });
    return;
  }

  const invId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();

  await withTransaction(async (session) => {
    await Inventory.create(
      [
        {
          _id: invId,
          pharmacy_id: branch.id,
          medicine_id,
          price: Number(numPrice.toFixed(2)),
          total_qty: numQty,
          locked_qty: 0,
          confirmation_status: 'confirmed',
          verified_at: nowIso,
          verified_by: req.user!.full_name,
          incorrect_flag_count: 0,
          updated_at: nowIso,
        },
      ],
      { session }
    );

    if (batch_number && expiry_date) {
      const batId = `bat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await Batch.create(
        [
          {
            _id: batId,
            inventory_id: invId,
            pharmacy_id: branch.id,
            medicine_id,
            batch_number: String(batch_number).trim().slice(0, 60),
            manufacture_date: String(manufacture_date || nowIso.slice(0, 10)),
            expiry_date: String(expiry_date),
            quantity: numQty,
            status: 'active',
          },
        ],
        { session }
      );
    }

    await StockConfirmation.create(
      [
        {
          _id: `conf_${Date.now()}`,
          inventory_id: invId,
          pharmacy_id: branch.id,
          medicine_id,
          confirmed_qty: numQty,
          confirmed_by: req.user!.full_name,
          notes: 'Initial inventory onboarding verification',
          confirmed_at: nowIso,
        },
      ],
      { session }
    );
  });

  await runAnomalyAndFraudSweep();
  await recalculatePharmacyReliability(branch.id);
  res.status(201).json({ ok: true, id: invId });
});

// Update Selling Price or Stock Quantity
pharmacyRouter.patch('/inventory/:inventoryId', async (req: AuthedRequest, res) => {
  const inv = await getOwnedInventoryItem(req.params.inventoryId, req.user!.id);

  if (!inv) {
    res.status(403).json({ error: 'Inventory item not found or access denied.' });
    return;
  }

  const { price, total_qty, notes = 'Manual stock adjustment' } = req.body || {};
  const nextPrice = price !== undefined ? Number(price) : inv.price;
  const nextQty = total_qty !== undefined ? Number(total_qty) : inv.total_qty;

  if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
    res.status(400).json({ error: 'Price must be positive.' });
    return;
  }
  if (!Number.isInteger(nextQty) || nextQty < inv.locked_qty) {
    res.status(400).json({
      error: `Total stock cannot be lower than currently locked reservation quantity (${inv.locked_qty}).`,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  await Inventory.updateOne(
    { _id: inv.id },
    {
      price: Number(nextPrice.toFixed(2)),
      total_qty: nextQty,
      confirmation_status: 'confirmed',
      verified_at: nowIso,
      verified_by: req.user!.full_name,
      updated_at: nowIso,
    }
  );
  await StockConfirmation.create({
    _id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    inventory_id: inv.id,
    pharmacy_id: inv.pharmacy_id,
    medicine_id: inv.medicine_id,
    confirmed_qty: nextQty,
    confirmed_by: req.user!.full_name,
    notes: String(notes).slice(0, 200),
    confirmed_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'INVENTORY_STOCK_ADJUSTED',
    'inventory',
    inv.id,
    `${inv.brand_name}: qty ${inv.total_qty}→${nextQty}, price $${Number(inv.price).toFixed(2)}→$${Number(nextPrice).toFixed(2)}. ${String(notes).slice(0, 120)}`
  );

  await runAnomalyAndFraudSweep();
  await recalculatePharmacyReliability(inv.pharmacy_id);
  res.json({ ok: true });
});

pharmacyRouter.delete('/inventory/:inventoryId', async (req: AuthedRequest, res) => {
  const inv = await getOwnedInventoryItem(req.params.inventoryId, req.user!.id);
  if (!inv) {
    res.status(403).json({ error: 'Inventory item not found or access denied.' });
    return;
  }
  if (inv.locked_qty > 0) {
    res.status(400).json({
      error: `Cannot remove SKU while ${inv.locked_qty} unit(s) are locked by active reservations.`,
    });
    return;
  }

  await Batch.deleteMany({ inventory_id: inv.id });
  await StockConfirmation.deleteMany({ inventory_id: inv.id });
  await Inventory.deleteOne({ _id: inv.id });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'INVENTORY_SKU_REMOVED',
    'inventory',
    inv.id,
    `Removed ${inv.brand_name} from branch catalogue`
  );
  await recalculatePharmacyReliability(inv.pharmacy_id);
  res.json({ ok: true });
});

pharmacyRouter.get('/reservations/:id', async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const row = await Reservation.findById(req.params.id).lean();
  if (!row) {
    res.status(404).json({ error: 'Reservation not found.' });
    return;
  }
  const branch = await getOwnedBranch(req.user!.id, row.pharmacy_id);
  if (!branch) {
    res.status(403).json({ error: 'Reservation not found or access denied.' });
    return;
  }

  const [m, u] = await Promise.all([
    Medicine.findById(row.medicine_id).select('brand_name strength dosage_form barcode').lean(),
    User.findById(row.customer_id).select('full_name phone email').lean(),
  ]);
  const reservation = withDoc(row as Record<string, unknown>, {
    brand_name: m?.brand_name,
    strength: m?.strength,
    dosage_form: m?.dosage_form,
    barcode: m?.barcode,
    customer_name: u?.full_name,
    customer_phone: u?.phone,
    customer_email: u?.email,
    branch_name: branch.branch_name,
    parent_org_name: branch.parent_org_name,
  });

  res.json({ reservation });
});

pharmacyRouter.get('/movements', async (req: AuthedRequest, res) => {
  const branch = await getOwnedBranch(req.user!.id, String(req.query.branchId || ''));
  if (!branch) {
    res.status(403).json({ error: 'Branch not found.' });
    return;
  }

  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));
  const meds = await loadMedicinesWithRelations();
  const medMap = new Map(meds.map((m) => [m.id, m]));

  const [confirmations, audits, reservations] = await Promise.all([
    StockConfirmation.find({ pharmacy_id: branch.id }).sort({ confirmed_at: -1 }).limit(limit).lean(),
    AuditLog.find({ actor_id: req.user!.id }).sort({ created_at: -1 }).limit(limit).lean(),
    Reservation.find({
      pharmacy_id: branch.id,
      status: { $in: ['fulfilled', 'cancelled', 'expired'] },
    })
      .sort({ created_at: -1 })
      .limit(limit)
      .lean(),
  ]);

  const movements: Array<Record<string, any>> = [];

  for (const c of confirmations) {
    movements.push({
      id: String(c._id),
      type: 'stock_verification',
      label: 'Stock Verification',
      medicine_name: medMap.get(c.medicine_id)?.brand_name || c.medicine_id,
      quantity: c.confirmed_qty,
      actor: c.confirmed_by,
      notes: c.notes,
      created_at: c.confirmed_at,
    });
  }

  for (const a of audits) {
    const action = String(a.action || '');
    if (
      !/INVENTORY|BATCH|RESERVATION|TRANSFER|STOCK|SKU/i.test(action) &&
      a.target_type !== 'inventory' &&
      a.target_type !== 'batch' &&
      a.target_type !== 'reservation'
    ) {
      continue;
    }
    movements.push({
      id: String(a._id),
      type: 'audit',
      label: action.replace(/_/g, ' '),
      medicine_name: '',
      quantity: null,
      actor: a.actor_name,
      notes: a.details,
      created_at: a.created_at,
      target_type: a.target_type,
      target_id: a.target_id,
    });
  }

  for (const r of reservations) {
    const m = medMap.get(r.medicine_id);
    movements.push({
      id: `res_move_${r._id}`,
      type: `reservation_${r.status}`,
      label:
        r.status === 'fulfilled'
          ? 'Reservation Fulfilled (Pickup)'
          : r.status === 'cancelled'
          ? 'Reservation Cancelled'
          : 'Reservation Expired',
      medicine_name: m?.brand_name || r.medicine_id,
      quantity: r.quantity,
      actor: 'System / Counter',
      notes: `${r.code} · $${Number(r.total_price).toFixed(2)}`,
      created_at: r.fulfilled_at || r.created_at,
    });
  }

  movements.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  res.json({ movements: movements.slice(0, limit), branchId: branch.id });
});

pharmacyRouter.post('/inventory/:inventoryId/confirm', async (req: AuthedRequest, res) => {
  const inv = await getOwnedInventoryItem(req.params.inventoryId, req.user!.id);

  if (!inv) {
    res.status(403).json({ error: 'Inventory item not found or access denied.' });
    return;
  }

  const confirmedQty =
    req.body?.confirmed_qty !== undefined ? Number(req.body.confirmed_qty) : inv.total_qty;
  if (!Number.isInteger(confirmedQty) || confirmedQty < inv.locked_qty) {
    res.status(400).json({ error: `Confirmed count must be at least ${inv.locked_qty} (locked units).` });
    return;
  }

  const notes = String(req.body?.notes || 'Physical shelf count confirmed via StockProof').slice(0, 240);
  const nowIso = new Date().toISOString();

  await Inventory.updateOne(
    { _id: inv.id },
    {
      total_qty: confirmedQty,
      confirmation_status: 'confirmed',
      verified_at: nowIso,
      verified_by: req.user!.full_name,
      updated_at: nowIso,
    }
  );
  await StockConfirmation.create({
    _id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    inventory_id: inv.id,
    pharmacy_id: inv.pharmacy_id,
    medicine_id: inv.medicine_id,
    confirmed_qty: confirmedQty,
    confirmed_by: req.user!.full_name,
    notes,
    confirmed_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'STOCKPROOF_CONFIRM',
    'inventory',
    inv.id,
    `Confirmed ${confirmedQty}x ${inv.brand_name}: ${notes}`
  );

  const score = await recalculatePharmacyReliability(inv.pharmacy_id);
  res.json({ ok: true, verified_at: nowIso, reliability_score: score });
});

pharmacyRouter.post('/inventory/bulk-confirm', async (req: AuthedRequest, res) => {
  const branch = await getOwnedBranch(req.user!.id, req.body?.pharmacy_id);
  if (!branch) {
    res.status(403).json({ error: 'Branch not found or access denied.' });
    return;
  }

  const itemRows = await Inventory.find({ pharmacy_id: branch.id })
    .select('_id medicine_id total_qty')
    .lean();
  const items = itemRows.map((i) => ({
    id: String(i._id),
    medicine_id: i.medicine_id,
    total_qty: i.total_qty,
  }));

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    for (const item of items) {
      await Inventory.updateOne(
        { _id: item.id },
        {
          confirmation_status: 'confirmed',
          verified_at: nowIso,
          verified_by: req.user!.full_name,
          updated_at: nowIso,
        },
        { session }
      );
      await StockConfirmation.create(
        [
          {
            _id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            inventory_id: item.id,
            pharmacy_id: branch.id,
            medicine_id: item.medicine_id,
            confirmed_qty: item.total_qty,
            confirmed_by: req.user!.full_name,
            notes: 'Bulk branch StockProof audit confirmation',
            confirmed_at: nowIso,
          },
        ],
        { session }
      );
    }
    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'pharmacy',
      'STOCKPROOF_BULK_CONFIRM',
      'pharmacy',
      branch.id,
      `Bulk verified ${items.length} SKUs at ${branch.branch_name}`,
      session
    );
  });

  const score = await recalculatePharmacyReliability(branch.id);
  res.json({ ok: true, confirmedCount: items.length, reliability_score: score });
});

// Batch Management: Add Batch
pharmacyRouter.post('/batches', async (req: AuthedRequest, res) => {
  const { inventory_id, batch_number, manufacture_date, expiry_date, quantity } = req.body || {};
  const qty = Number(quantity);

  const inv = await getOwnedInventoryItem(inventory_id, req.user!.id);

  if (!inv) {
    res.status(403).json({ error: 'Inventory item not found or access denied.' });
    return;
  }
  if (!batch_number || !expiry_date || !Number.isInteger(qty) || qty < 1) {
    res.status(400).json({ error: 'Batch number, expiry date, and positive quantity are required.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const batchId = `bat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const isAlreadyExpired = new Date(expiry_date).getTime() <= Date.now();

  await withTransaction(async (session) => {
    await Batch.create(
      [
        {
          _id: batchId,
          inventory_id: inv.id,
          pharmacy_id: inv.pharmacy_id,
          medicine_id: inv.medicine_id,
          batch_number: String(batch_number).trim().slice(0, 60),
          manufacture_date: String(manufacture_date || nowIso.slice(0, 10)),
          expiry_date: String(expiry_date),
          quantity: qty,
          status: isAlreadyExpired ? 'expired' : 'active',
        },
      ],
      { session }
    );
    if (!isAlreadyExpired) {
      await Inventory.updateOne(
        { _id: inv.id },
        {
          $inc: { total_qty: qty },
          verified_at: nowIso,
          verified_by: req.user!.full_name,
          updated_at: nowIso,
        },
        { session }
      );
    }
  });

  res.status(201).json({ ok: true, id: batchId });
});

pharmacyRouter.patch('/batches/:batchId/quarantine', async (req: AuthedRequest, res) => {
  const batchRow = await Batch.findById(req.params.batchId).lean();
  if (!batchRow) {
    res.status(403).json({ error: 'Batch not found or access denied.' });
    return;
  }
  const [phm, invDoc] = await Promise.all([
    Pharmacy.findById(batchRow.pharmacy_id).lean(),
    Inventory.findById(batchRow.inventory_id).lean(),
  ]);
  const batch = withDoc(batchRow as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    total_qty: invDoc?.total_qty,
    locked_qty: invDoc?.locked_qty,
  });

  if (!batch.owner_user_id || batch.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'Batch not found or access denied.' });
    return;
  }
  if (batch.status === 'quarantined') {
    res.json({ ok: true });
    return;
  }

  const nowIso = new Date().toISOString();
  const reducible = Math.min(batch.quantity, Math.max(0, (batch.total_qty || 0) - (batch.locked_qty || 0)));
  await Batch.updateOne({ _id: batch.id }, { status: 'quarantined' });
  await Inventory.updateOne(
    { _id: batch.inventory_id },
    { $inc: { total_qty: -reducible }, updated_at: nowIso }
  );
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'BATCH_QUARANTINED',
    'batch',
    batch.id,
    `Quarantined batch ${batch.batch_number} (deducted ${reducible} active unit(s))`
  );

  res.json({ ok: true });
});

pharmacyRouter.post('/reservations/:id/confirm', async (req: AuthedRequest, res) => {
  const resRow = await Reservation.findById(req.params.id).lean();
  if (!resRow) {
    res.status(403).json({ error: 'Reservation not found or access denied.' });
    return;
  }
  const [phm, med] = await Promise.all([
    Pharmacy.findById(resRow.pharmacy_id).lean(),
    Medicine.findById(resRow.medicine_id).select('brand_name').lean(),
  ]);
  const row = withDoc(resRow as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    parent_org_name: phm?.parent_org_name,
    branch_name: phm?.branch_name,
    brand_name: med?.brand_name,
  });

  if (!row.owner_user_id || row.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'Reservation not found or access denied.' });
    return;
  }
  if (row.status !== 'pending') {
    res.status(400).json({ error: `Reservation is already ${row.status}.` });
    return;
  }

  const nowIso = new Date().toISOString();
  await Reservation.updateOne({ _id: row.id }, { status: 'confirmed', confirmed_at: nowIso });

  await createNotification(
    row.customer_id,
    `Ready for Pickup — ${row.code}`,
    `${row.parent_org_name} (${row.branch_name}) packed your ${row.quantity}x ${row.brand_name}. Present your QR code at pickup.`,
    'success'
  );
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    'RESERVATION_CONFIRMED',
    'reservation',
    row.id,
    `Confirmed pickup readiness for ${row.code}`
  );

  res.json({ ok: true });
});

pharmacyRouter.post('/reservations/verify-qr', async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const tokenOrCode = String(req.body?.code || '').trim();
  if (!tokenOrCode) {
    res.status(400).json({ error: 'Enter or scan a reservation QR token or pickup code.' });
    return;
  }

  const resRow = await Reservation.findOne({
    $or: [{ qr_token: tokenOrCode }, { code: tokenOrCode.toUpperCase() }],
  }).lean();
  if (!resRow) {
    res.status(404).json({ error: 'No matching reservation found for your pharmacy branches.' });
    return;
  }
  const [phm, med, customer] = await Promise.all([
    Pharmacy.findById(resRow.pharmacy_id).lean(),
    Medicine.findById(resRow.medicine_id).select('brand_name').lean(),
    User.findById(resRow.customer_id).select('full_name').lean(),
  ]);
  const row: Record<string, any> | null =
    phm?.owner_user_id === req.user!.id
      ? withDoc(resRow as Record<string, unknown>, {
          owner_user_id: phm.owner_user_id,
          parent_org_name: phm.parent_org_name,
          branch_name: phm.branch_name,
          brand_name: med?.brand_name,
          customer_name: customer?.full_name,
        })
      : null;

  if (!row) {
    res.status(404).json({ error: 'No matching reservation found for your pharmacy branches.' });
    return;
  }
  if (row.status === 'fulfilled') {
    res.status(409).json({ error: `Reservation ${row.code} was already fulfilled.` });
    return;
  }
  if (row.status !== 'pending' && row.status !== 'confirmed') {
    res.status(400).json({ error: `Cannot verify reservation in "${row.status}" state.` });
    return;
  }

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    const existing = await Reservation.findById(row.id).session(session);
    const confirmedAt = existing?.confirmed_at || nowIso;
    await Reservation.updateOne(
      { _id: row.id },
      { status: 'fulfilled', confirmed_at: confirmedAt, fulfilled_at: nowIso },
      { session }
    );
    const invDoc = await Inventory.findById(row.inventory_id).session(session);
    if (invDoc) {
      invDoc.total_qty = Math.max(0, invDoc.total_qty - row.quantity);
      invDoc.locked_qty = Math.max(0, invDoc.locked_qty - row.quantity);
      invDoc.verified_at = nowIso;
      invDoc.verified_by = req.user!.full_name;
      invDoc.updated_at = nowIso;
      await invDoc.save({ session });
    }
    await createNotification(
      row.customer_id,
      `Pickup Completed — ${row.code}`,
      `Thank you! ${row.quantity}x ${row.brand_name} was verified via QR and fulfilled at ${row.parent_org_name}.`,
      'success',
      session
    );
    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'pharmacy',
      'QR_RESERVATION_FULFILLED',
      'reservation',
      row.id,
      `Verified QR pickup ${row.code} for ${row.customer_name} (${row.quantity}x ${row.brand_name})`,
      session
    );
  });

  await recalculatePharmacyReliability(row.pharmacy_id);
  res.json({
    ok: true,
    reservation: {
      code: row.code,
      brand_name: row.brand_name,
      quantity: row.quantity,
      total_price: row.total_price,
      customer_name: row.customer_name,
      branch_name: row.branch_name,
    },
  });
});

// Pharmacy Cancel Reservation & Release Stock
pharmacyRouter.post('/reservations/:id/cancel', async (req: AuthedRequest, res) => {
  const resRow = await Reservation.findById(req.params.id).lean();
  if (!resRow) {
    res.status(403).json({ error: 'Reservation not found or access denied.' });
    return;
  }
  const [phm, med] = await Promise.all([
    Pharmacy.findById(resRow.pharmacy_id).lean(),
    Medicine.findById(resRow.medicine_id).select('brand_name').lean(),
  ]);
  const row = withDoc(resRow as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    parent_org_name: phm?.parent_org_name,
    brand_name: med?.brand_name,
  });

  if (!row.owner_user_id || row.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'Reservation not found or access denied.' });
    return;
  }
  if (row.status !== 'pending' && row.status !== 'confirmed') {
    res.status(400).json({ error: `Cannot cancel reservation in "${row.status}" state.` });
    return;
  }

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    await Reservation.updateOne({ _id: row.id }, { status: 'cancelled' }, { session });
    const invDoc = await Inventory.findById(row.inventory_id).session(session);
    if (invDoc) {
      invDoc.locked_qty = Math.max(0, invDoc.locked_qty - row.quantity);
      invDoc.updated_at = nowIso;
      await invDoc.save({ session });
    }
    await createNotification(
      row.customer_id,
      `Reservation Cancelled — ${row.code}`,
      `${row.parent_org_name} could not fulfill ${row.brand_name} and released the hold. Check alternative pharmacies on MediNear.`,
      'warning',
      session
    );
    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'pharmacy',
      'PHARMACY_CANCELLED_RESERVATION',
      'reservation',
      row.id,
      `Cancelled ${row.code} and released ${row.quantity} unit(s)`,
      session
    );
  });

  await recalculatePharmacyReliability(row.pharmacy_id);
  res.json({ ok: true });
});

pharmacyRouter.post('/disputes/:id/respond', async (req: AuthedRequest, res) => {
  const disp = await Dispute.findById(req.params.id).lean();
  if (!disp) {
    res.status(403).json({ error: 'Dispute not found or access denied.' });
    return;
  }
  const [phm, med] = await Promise.all([
    Pharmacy.findById(disp.pharmacy_id).lean(),
    Medicine.findById(disp.medicine_id).select('brand_name').lean(),
  ]);
  const dispute = withDoc(disp as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    brand_name: med?.brand_name,
  });

  if (!dispute.owner_user_id || dispute.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'Dispute not found or access denied.' });
    return;
  }

  const responseText = String(req.body?.response || '').trim();
  const correctedQty =
    req.body?.corrected_qty !== undefined && req.body.corrected_qty !== ''
      ? Number(req.body.corrected_qty)
      : null;

  if (responseText.length < 4) {
    res.status(400).json({ error: 'Please provide a clear resolution response.' });
    return;
  }

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    await Dispute.updateOne(
      { _id: dispute.id },
      { status: 'pharmacy_responded', pharmacy_response: responseText.slice(0, 500) },
      { session }
    );
    if (correctedQty !== null && Number.isInteger(correctedQty) && correctedQty >= 0) {
      const invDoc = await Inventory.findById(dispute.inventory_id).session(session);
      if (invDoc) {
        invDoc.total_qty = Math.max(invDoc.locked_qty, correctedQty);
        invDoc.confirmation_status = 'confirmed';
        invDoc.verified_at = nowIso;
        invDoc.verified_by = req.user!.full_name;
        invDoc.updated_at = nowIso;
        await invDoc.save({ session });
      }
    }
    await createNotification(
      dispute.customer_id,
      `Pharmacy Responded — ${dispute.brand_name}`,
      `Response to your stock report: "${responseText.slice(0, 160)}"`,
      'info',
      session
    );
  });

  await recalculatePharmacyReliability(dispute.pharmacy_id);
  res.json({ ok: true });
});

pharmacyRouter.get('/reports/export', async (req: AuthedRequest, res) => {
  const branch = await getOwnedBranch(req.user!.id, String(req.query.branchId || ''));
  if (!branch) {
    res.status(403).json({ error: 'Branch not found.' });
    return;
  }

  const type = String(req.query.type || 'inventory');
  const format = String(req.query.format || 'csv');

  let rows: Array<Record<string, any>> = [];
  if (type === 'reservations') {
    const resRows = await Reservation.find({ pharmacy_id: branch.id }).sort({ created_at: -1 }).lean();
    rows = await Promise.all(
      mapDocs(resRows as Array<Record<string, unknown>>).map(async (r) => {
        const [m, u] = await Promise.all([
          Medicine.findById(r.medicine_id).select('brand_name').lean(),
          User.findById(r.customer_id).select('full_name').lean(),
        ]);
        return {
          code: r.code,
          status: r.status,
          brand_name: m?.brand_name,
          quantity: r.quantity,
          unit_price: r.unit_price,
          total_price: r.total_price,
          customer: u?.full_name,
          created_at: r.created_at,
          expires_at: r.expires_at,
          fulfilled_at: r.fulfilled_at,
        };
      })
    );
  } else if (type === 'expiry') {
    const bRows = await Batch.find({ pharmacy_id: branch.id }).sort({ expiry_date: 1 }).lean();
    rows = await Promise.all(
      mapDocs(bRows as Array<Record<string, unknown>>).map(async (b) => {
        const m = await Medicine.findById(b.medicine_id).select('brand_name').lean();
        return {
          batch_number: b.batch_number,
          brand_name: m?.brand_name,
          manufacture_date: b.manufacture_date,
          expiry_date: b.expiry_date,
          quantity: b.quantity,
          status: b.status,
        };
      })
    );
  } else {
    const invRows = await Inventory.find({ pharmacy_id: branch.id }).lean();
    const meds = await loadMedicinesWithRelations();
    const medMap = new Map(meds.map((m) => [m.id, m]));
    rows = invRows
      .map((i) => {
        const m = medMap.get(i.medicine_id);
        if (!m) return null;
        return {
          brand_name: m.brand_name,
          barcode: m.barcode,
          mrp: m.mrp,
          price: i.price,
          total_qty: i.total_qty,
          locked_qty: i.locked_qty,
          available_qty: i.total_qty - i.locked_qty,
          confirmation_status: i.confirmation_status,
          verified_at: i.verified_at,
          verified_by: i.verified_by,
        };
      })
      .filter(Boolean)
      .sort((a, b) => (a!.brand_name as string).localeCompare(b!.brand_name as string)) as Array<
      Record<string, any>
    >;
  }

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="medinear-${type}-${branch.id}.json"`);
    res.send(JSON.stringify({ branch: branch.branch_name, generatedAt: new Date().toISOString(), rows }, null, 2));
    return;
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['message'];
  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h] === null || r[h] === undefined ? '' : String(r[h]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="medinear-${type}-${branch.id}.csv"`);
  res.send(csvLines.join('\n'));
});

pharmacyRouter.post('/category-requests', async (req: AuthedRequest, res) => {
  const { pharmacy_id, name, description = '', status = 'in_review' } = req.body || {};
  const trimmedName = String(name || '').trim();
  if (!trimmedName || trimmedName.length < 2) {
    res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    return;
  }

  const branch = await Pharmacy.findOne({
    ...(pharmacy_id ? { _id: String(pharmacy_id) } : {}),
    owner_user_id: req.user!.id,
  }).lean();
  if (!branch) {
    res.status(403).json({ error: 'You do not have an authorized branch to submit this category.' });
    return;
  }

  const nextStatus = status === 'draft' ? 'draft' : 'in_review';
  const nowIso = new Date().toISOString();
  const id = `creq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  await CategoryRequest.create({
    _id: id,
    pharmacy_id: String(branch._id),
    owner_user_id: req.user!.id,
    pharmacy_name: `${branch.parent_org_name} (${branch.branch_name})`,
    name: trimmedName.slice(0, 80),
    description: String(description || '').trim().slice(0, 240),
    status: nextStatus,
    created_at: nowIso,
    updated_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    nextStatus === 'draft' ? 'CATEGORY_REQUEST_DRAFTED' : 'CATEGORY_REQUEST_SUBMITTED',
    'category_request',
    id,
    `Category "${trimmedName}" (${nextStatus})`
  );

  res.status(201).json({ ok: true, id, status: nextStatus });
});

pharmacyRouter.patch('/category-requests/:id', async (req: AuthedRequest, res) => {
  const existing = await CategoryRequest.findOne({
    _id: req.params.id,
    owner_user_id: req.user!.id,
  }).lean();
  if (!existing) {
    res.status(404).json({ error: 'Category submission not found.' });
    return;
  }
  if (existing.status !== 'draft' && existing.status !== 'changes_requested') {
    res.status(409).json({
      error: `Cannot edit a category submission with status "${existing.status}".`,
    });
    return;
  }

  const { name, description, status = 'in_review' } = req.body || {};
  const trimmedName = typeof name === 'string' ? name.trim() : existing.name;
  if (!trimmedName || trimmedName.length < 2) {
    res.status(400).json({ error: 'Category name must be at least 2 characters.' });
    return;
  }
  const nextStatus = status === 'draft' ? 'draft' : 'in_review';
  const nowIso = new Date().toISOString();

  await CategoryRequest.updateOne(
    { _id: req.params.id },
    {
      $set: {
        name: trimmedName.slice(0, 80),
        description:
          typeof description === 'string' ? description.trim().slice(0, 240) : existing.description,
        status: nextStatus,
        updated_at: nowIso,
      },
    }
  );

  res.json({ ok: true, status: nextStatus });
});

pharmacyRouter.post('/medicine-requests', async (req: AuthedRequest, res) => {
  const {
    pharmacy_id,
    brand_name,
    molecule_name,
    category_id = '',
    category_request_id = '',
    strength,
    dosage_form,
    pack_size = '10 Tablets',
    mrp,
    barcode,
    manufacturer = 'Certified Pharma',
    rx_required = false,
    description = '',
    status = 'in_review',
  } = req.body || {};

  if (
    !brand_name ||
    !molecule_name ||
    (!category_id && !category_request_id) ||
    !strength ||
    !dosage_form ||
    !barcode ||
    !Number(mrp) ||
    Number(mrp) <= 0
  ) {
    res.status(400).json({
      error:
        'Brand name, generic molecule, category, strength, dosage form, valid MRP, and barcode are required.',
    });
    return;
  }

  const branch = await Pharmacy.findOne({
    ...(pharmacy_id ? { _id: String(pharmacy_id) } : {}),
    owner_user_id: req.user!.id,
  }).lean();
  if (!branch) {
    res.status(403).json({ error: 'You do not have an authorized branch to submit this medicine.' });
    return;
  }

  let resolvedCategoryName = '';
  if (category_id) {
    const liveCat = await Category.findById(String(category_id)).select('name').lean();
    if (!liveCat) {
      res.status(404).json({ error: 'Selected category was not found.' });
      return;
    }
    resolvedCategoryName = liveCat.name;
  } else if (category_request_id) {
    const reqCat = await CategoryRequest.findOne({
      _id: String(category_request_id),
      owner_user_id: req.user!.id,
    }).lean();
    if (!reqCat) {
      res.status(404).json({ error: 'Selected pending category submission was not found.' });
      return;
    }
    resolvedCategoryName = reqCat.name;
  }

  const nextStatus = status === 'draft' ? 'draft' : 'in_review';
  const nowIso = new Date().toISOString();
  const id = `mreq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  await MedicineRequest.create({
    _id: id,
    pharmacy_id: String(branch._id),
    owner_user_id: req.user!.id,
    pharmacy_name: `${branch.parent_org_name} (${branch.branch_name})`,
    brand_name: String(brand_name).trim().slice(0, 120),
    molecule_name: String(molecule_name).trim().slice(0, 120),
    category_id: category_id ? String(category_id) : '',
    category_request_id: category_request_id ? String(category_request_id) : '',
    category_name: resolvedCategoryName,
    strength: String(strength).trim().slice(0, 60),
    dosage_form: String(dosage_form).trim().slice(0, 60),
    pack_size: String(pack_size || '10 Tablets').trim().slice(0, 60),
    mrp: Number(Number(mrp).toFixed(2)),
    barcode: String(barcode).trim().slice(0, 40),
    manufacturer: String(manufacturer || 'Certified Pharma').trim().slice(0, 100),
    rx_required: rx_required ? 1 : 0,
    description: String(description || '').trim().slice(0, 300),
    status: nextStatus,
    created_at: nowIso,
    updated_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'pharmacy',
    nextStatus === 'draft' ? 'MEDICINE_REQUEST_DRAFTED' : 'MEDICINE_REQUEST_SUBMITTED',
    'medicine_request',
    id,
    `Medicine "${brand_name}" (${strength}) submitted (${nextStatus})`
  );

  res.status(201).json({ ok: true, id, status: nextStatus });
});

pharmacyRouter.patch('/medicine-requests/:id', async (req: AuthedRequest, res) => {
  const existing = await MedicineRequest.findOne({
    _id: req.params.id,
    owner_user_id: req.user!.id,
  }).lean();
  if (!existing) {
    res.status(404).json({ error: 'Medicine submission not found.' });
    return;
  }
  if (existing.status !== 'draft' && existing.status !== 'changes_requested') {
    res.status(409).json({
      error: `Cannot edit a medicine submission with status "${existing.status}".`,
    });
    return;
  }

  const body = req.body || {};
  const nextStatus = body.status === 'draft' ? 'draft' : 'in_review';
  const nowIso = new Date().toISOString();

  await MedicineRequest.updateOne(
    { _id: req.params.id },
    {
      $set: {
        brand_name:
          typeof body.brand_name === 'string' && body.brand_name.trim()
            ? body.brand_name.trim().slice(0, 120)
            : existing.brand_name,
        molecule_name:
          typeof body.molecule_name === 'string' && body.molecule_name.trim()
            ? body.molecule_name.trim().slice(0, 120)
            : existing.molecule_name,
        strength:
          typeof body.strength === 'string' && body.strength.trim()
            ? body.strength.trim().slice(0, 60)
            : existing.strength,
        dosage_form:
          typeof body.dosage_form === 'string' && body.dosage_form.trim()
            ? body.dosage_form.trim().slice(0, 60)
            : existing.dosage_form,
        pack_size:
          typeof body.pack_size === 'string' && body.pack_size.trim()
            ? body.pack_size.trim().slice(0, 60)
            : existing.pack_size,
        mrp: Number(body.mrp) > 0 ? Number(Number(body.mrp).toFixed(2)) : existing.mrp,
        barcode:
          typeof body.barcode === 'string' && body.barcode.trim()
            ? body.barcode.trim().slice(0, 40)
            : existing.barcode,
        manufacturer:
          typeof body.manufacturer === 'string' && body.manufacturer.trim()
            ? body.manufacturer.trim().slice(0, 100)
            : existing.manufacturer,
        rx_required:
          body.rx_required !== undefined ? (body.rx_required ? 1 : 0) : existing.rx_required,
        description:
          typeof body.description === 'string'
            ? body.description.trim().slice(0, 300)
            : existing.description,
        status: nextStatus,
        updated_at: nowIso,
      },
    }
  );

  res.json({ ok: true, status: nextStatus });
});
