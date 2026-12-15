import { Router } from 'express';
import { getConfigMap, setConfigValue, logAudit, createNotification } from '../db.ts';
import { hashPassword, requireAuth, verifyPassword, type AuthedRequest } from '../auth.ts';
import {
  computeFreshness,
  sweepExpiredReservations,
  recalculatePharmacyReliability,
  runAnomalyAndFraudSweep,
} from '../stockproof.ts';
import {
  AuditLog,
  Category,
  CategoryRequest,
  Dispute,
  FraudAlert,
  Generic,
  Inventory,
  Medicine,
  MedicineAlternative,
  MedicineRequest,
  Pharmacy,
  Reservation,
  Session,
  User,
} from '../models/index.ts';
import { loadMedicinesWithRelations } from '../queryHelpers.ts';
import { mapDoc, mapDocs, withDoc } from '../mapDoc.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth(['admin']));

adminRouter.get('/dashboard', async (_req, res) => {
  await sweepExpiredReservations();
  const config = await getConfigMap();
  const freshHours = Number(config.freshness_fresh_hours) || 2;
  const agingHours = Number(config.freshness_aging_hours) || 8;

  const userRows = await User.find({ role: { $ne: 'admin' } }).sort({ created_at: -1 }).lean();
  const users = await Promise.all(
    userRows.map(async (u) => {
      const id = String(u._id);
      const [reservation_count, dispute_count] = await Promise.all([
        Reservation.countDocuments({ customer_id: id }),
        Dispute.countDocuments({ customer_id: id }),
      ]);
      return {
        id,
        email: u.email,
        role: u.role,
        full_name: u.full_name,
        phone: u.phone,
        city: u.city,
        status: u.status,
        created_at: u.created_at,
        reservation_count,
        dispute_count,
      };
    })
  );

  const phmRows = await Pharmacy.find().lean();
  const owners = await User.find({ _id: { $in: phmRows.map((p) => p.owner_user_id) } }).lean();
  const ownerMap = new Map(owners.map((o) => [String(o._id), o]));
  const pharmacies = await Promise.all(
    phmRows.map(async (p) => {
      const pid = String(p._id);
      const owner = ownerMap.get(p.owner_user_id);
      const [sku_count, dispute_count] = await Promise.all([
        Inventory.countDocuments({ pharmacy_id: pid }),
        Dispute.countDocuments({ pharmacy_id: pid, status: { $in: ['open', 'upheld'] } }),
      ]);
      return withDoc(p as Record<string, unknown>, {
        owner_name: owner?.full_name,
        owner_email: owner?.email,
        sku_count,
        dispute_count,
      });
    })
  );
  pharmacies.sort((a, b) => {
    const pa = a.verification_status === 'pending' ? 0 : 1;
    const pb = b.verification_status === 'pending' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return b.reliability_score - a.reliability_score;
  });

  const catRows = await Category.find().sort({ name: 1 }).lean();
  const medCountByCat = await Medicine.aggregate([
    { $group: { _id: '$category_id', medicine_count: { $sum: 1 } } },
  ]);
  const catCountMap = new Map(medCountByCat.map((x) => [x._id, x.medicine_count]));
  const categories = mapDocs(catRows as Array<Record<string, unknown>>).map((c) => ({
    ...c,
    medicine_count: catCountMap.get(c.id) || 0,
  }));

  const genRows = await Generic.find().sort({ molecule_name: 1 }).lean();
  const medCountByGen = await Medicine.aggregate([
    { $group: { _id: '$generic_id', medicine_count: { $sum: 1 } } },
  ]);
  const genCountMap = new Map(medCountByGen.map((x) => [x._id, x.medicine_count]));
  const generics = mapDocs(genRows as Array<Record<string, unknown>>).map((g) => ({
    ...g,
    medicine_count: genCountMap.get(g.id) || 0,
  }));

  const medicinesBase = await loadMedicinesWithRelations();
  const stockAgg = await Inventory.aggregate([
    {
      $group: {
        _id: '$medicine_id',
        network_stock: { $sum: { $subtract: ['$total_qty', '$locked_qty'] } },
      },
    },
  ]);
  const stockMap = new Map(stockAgg.map((s) => [s._id, s.network_stock]));
  const medicines: Array<Record<string, any>> = medicinesBase
    .map((m): Record<string, any> => ({ ...m, network_stock: stockMap.get(m.id) || 0 }))
    .sort((a, b) => b.search_count - a.search_count || a.brand_name.localeCompare(b.brand_name));

  const altRows = await MedicineAlternative.find().lean();
  const medNames = await Medicine.find({
    _id: { $in: [...new Set(altRows.flatMap((a) => [a.medicine_id, a.alternative_medicine_id]))] },
  })
    .select('brand_name')
    .lean();
  const nameMap = new Map(medNames.map((m) => [String(m._id), m.brand_name]));
  const alternatives = mapDocs(altRows as Array<Record<string, unknown>>)
    .map((a) => ({
      ...a,
      primary_name: nameMap.get(a.medicine_id),
      alt_name: nameMap.get(a.alternative_medicine_id),
    }))
    .sort((a, b) => String(a.primary_name).localeCompare(String(b.primary_name)));

  const resRows = await Reservation.find().sort({ created_at: -1 }).limit(60).lean();
  const reservations: Array<Record<string, any>> = await Promise.all(
    mapDocs(resRows as Array<Record<string, unknown>>).map(async (r): Promise<Record<string, any>> => {
      const [m, p, u] = await Promise.all([
        Medicine.findById(r.medicine_id).select('brand_name').lean(),
        Pharmacy.findById(r.pharmacy_id).select('parent_org_name branch_name').lean(),
        User.findById(r.customer_id).select('full_name').lean(),
      ]);
      return {
        ...r,
        brand_name: m?.brand_name,
        parent_org_name: p?.parent_org_name,
        branch_name: p?.branch_name,
        customer_name: u?.full_name,
      };
    })
  );

  const dispRows = await Dispute.find().lean();
  const disputes = mapDocs(dispRows as Array<Record<string, unknown>>)
    .map((d) => d)
    .sort((a, b) => {
      const sa = a.status === 'open' ? 0 : 1;
      const sb = b.status === 'open' ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return String(b.created_at).localeCompare(String(a.created_at));
    });
  const dispMedIds = [...new Set(disputes.map((d) => d.medicine_id))];
  const dispPhmIds = [...new Set(disputes.map((d) => d.pharmacy_id))];
  const dispCustIds = [...new Set(disputes.map((d) => d.customer_id))];
  const [dMeds, dPhms, dUsers] = await Promise.all([
    Medicine.find({ _id: { $in: dispMedIds } }).select('brand_name').lean(),
    Pharmacy.find({ _id: { $in: dispPhmIds } }).select('parent_org_name branch_name').lean(),
    User.find({ _id: { $in: dispCustIds } }).select('full_name').lean(),
  ]);
  const dMedMap = new Map(dMeds.map((m) => [String(m._id), m.brand_name]));
  const dPhmMap = new Map(dPhms.map((p) => [String(p._id), p]));
  const dUserMap = new Map(dUsers.map((u) => [String(u._id), u.full_name]));
  const disputesEnriched: Array<Record<string, any>> = disputes.map((d): Record<string, any> => {
    const p = dPhmMap.get(d.pharmacy_id);
    return {
      ...d,
      brand_name: dMedMap.get(d.medicine_id),
      parent_org_name: p?.parent_org_name,
      branch_name: p?.branch_name,
      customer_name: dUserMap.get(d.customer_id),
    };
  });

  const fraudRows = await FraudAlert.find().lean();
  const fraudAlerts = mapDocs(fraudRows as Array<Record<string, unknown>>).sort((a, b) => {
    const sa = a.status === 'open' ? 0 : 1;
    const sb = b.status === 'open' ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return String(b.created_at).localeCompare(String(a.created_at));
  });

  const auditRows = await AuditLog.find().sort({ created_at: -1 }).limit(80).lean();
  const auditLogs = mapDocs(auditRows as Array<Record<string, unknown>>);

  const demandByMedicine = medicines.slice(0, 8).map((m) => ({
    name: m.brand_name.split(' ')[0],
    fullName: m.brand_name,
    searches: m.search_count,
    networkStock: m.network_stock,
    demandRatio:
      m.network_stock > 0 ? Number((m.search_count / m.network_stock).toFixed(2)) : m.search_count,
  }));

  const invAll = mapDocs((await Inventory.find().lean()) as Array<Record<string, unknown>>);
  const freshCount = invAll.filter(
    (i) => computeFreshness(i.verified_at as string, freshHours, agingHours).label === 'Fresh'
  ).length;

  const allMedsForDemand = await Medicine.find().lean();
  const invForStock = await Inventory.find().lean();
  const categoryDemand = catRows.map((c) => {
    const catId = String(c._id);
    const medsInCat = allMedsForDemand.filter((m) => m.category_id === catId);
    const searches = medsInCat.reduce((s, m) => s + (m.search_count || 0), 0);
    const medIds = new Set(medsInCat.map((m) => String(m._id)));
    const totalStock = invForStock
      .filter((i) => medIds.has(i.medicine_id))
      .reduce((s, i) => s + i.total_qty, 0);
    return { category: c.name, searches, totalStock };
  });

  const [catReqDocs, medReqDocs] = await Promise.all([
    CategoryRequest.find().sort({ updated_at: -1 }).lean(),
    MedicineRequest.find().sort({ updated_at: -1 }).lean(),
  ]);
  const categoryRequests = mapDocs(catReqDocs);
  const medicineRequests = mapDocs(medReqDocs);

  res.json({
    kpis: {
      totalCustomers: users.filter((u) => u.role === 'customer').length,
      verifiedPharmacies: pharmacies.filter((p) => p.verification_status === 'verified').length,
      pendingApprovals: pharmacies.filter((p) => p.verification_status === 'pending').length,
      pendingCatalogueRequests:
        categoryRequests.filter((r) => r.status === 'in_review').length +
        medicineRequests.filter((r) => r.status === 'in_review').length,
      totalMedicines: medicines.length,
      activeReservations: reservations.filter((r) => r.status === 'pending' || r.status === 'confirmed')
        .length,
      openDisputes: disputesEnriched.filter(
        (d) => d.status === 'open' || d.status === 'pharmacy_responded'
      ).length,
      openFraudAlerts: fraudAlerts.filter((f) => f.status === 'open' || f.status === 'investigating')
        .length,
      stockProofFreshnessPct: invAll.length > 0 ? Math.round((freshCount / invAll.length) * 100) : 100,
    },
    users,
    pharmacies,
    categories,
    generics,
    medicines,
    alternatives,
    reservations,
    disputes: disputesEnriched,
    fraudAlerts,
    auditLogs,
    config,
    categoryRequests,
    medicineRequests,
    analytics: { demandByMedicine, categoryDemand },
  });
});

adminRouter.patch('/users/:id/status', async (req: AuthedRequest, res) => {
  const { status } = req.body || {};
  if (status !== 'active' && status !== 'suspended') {
    res.status(400).json({ error: 'Status must be active or suspended.' });
    return;
  }
  const target = await User.findOne({ _id: req.params.id, role: { $ne: 'admin' } })
    .select('full_name')
    .lean();
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  await User.updateOne({ _id: req.params.id }, { status });
  if (status === 'suspended') await Session.deleteMany({ user_id: req.params.id });
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'USER_STATUS_CHANGED',
    'user',
    req.params.id,
    `Set ${target.full_name} to ${status}`
  );
  res.json({ ok: true });
});

adminRouter.patch('/pharmacies/:id/status', async (req: AuthedRequest, res) => {
  const { verification_status } = req.body || {};
  if (!['verified', 'pending', 'rejected', 'suspended'].includes(verification_status)) {
    res.status(400).json({ error: 'Invalid pharmacy status.' });
    return;
  }
  const phm = await Pharmacy.findById(req.params.id).lean();
  if (!phm) {
    res.status(404).json({ error: 'Pharmacy not found.' });
    return;
  }
  await Pharmacy.updateOne({ _id: phm._id }, { verification_status });
  await createNotification(
    phm.owner_user_id,
    `Pharmacy Verification Update — ${phm.branch_name}`,
    `Your pharmacy status is now "${verification_status}".`,
    verification_status === 'verified' ? 'success' : 'warning'
  );
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'PHARMACY_APPROVAL_UPDATED',
    'pharmacy',
    String(phm._id),
    `Updated ${phm.parent_org_name} (${phm.branch_name}) to ${verification_status}`
  );
  res.json({ ok: true });
});

adminRouter.post('/pharmacies/:id/recalculate-reliability', async (req: AuthedRequest, res) => {
  const score = await recalculatePharmacyReliability(req.params.id);
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'RELIABILITY_RECALCULATED',
    'pharmacy',
    req.params.id,
    `Recalculated StockProof reliability score: ${score}`
  );
  res.json({ ok: true, reliability_score: score });
});

adminRouter.post('/medicines', async (req: AuthedRequest, res) => {
  const {
    brand_name,
    generic_id,
    category_id,
    strength,
    dosage_form,
    pack_size,
    mrp,
    barcode,
    rx_required = false,
    manufacturer,
    description = '',
  } = req.body || {};

  if (!brand_name || !generic_id || !category_id || !strength || !dosage_form || !barcode || !Number(mrp)) {
    res.status(400).json({
      error:
        'All core medicine master fields (brand, generic, category, strength, form, MRP, barcode) are required.',
    });
    return;
  }

  const dup = await Medicine.findOne({ barcode: String(barcode).trim() }).select('_id').lean();
  if (dup) {
    res.status(409).json({ error: 'A medicine with this barcode already exists.' });
    return;
  }

  const id = `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await Medicine.create({
    _id: id,
    brand_name: String(brand_name).trim().slice(0, 120),
    generic_id,
    category_id,
    strength: String(strength).trim().slice(0, 60),
    dosage_form: String(dosage_form).trim().slice(0, 60),
    pack_size: String(pack_size || '10 Tablets').trim().slice(0, 60),
    mrp: Number(Number(mrp).toFixed(2)),
    barcode: String(barcode).trim().slice(0, 40),
    rx_required: rx_required ? 1 : 0,
    manufacturer: String(manufacturer || 'Certified Pharma').trim().slice(0, 100),
    description: String(description).trim().slice(0, 300),
    search_count: 1,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'MEDICINE_CREATED',
    'medicine',
    id,
    `Added ${brand_name} (${barcode}) to Medicine Master`
  );
  res.status(201).json({ ok: true, id });
});

adminRouter.patch('/medicines/:id', async (req: AuthedRequest, res) => {
  const med = await Medicine.findById(req.params.id).lean();
  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const {
    brand_name,
    generic_id,
    category_id,
    strength,
    dosage_form,
    pack_size,
    mrp,
    barcode,
    rx_required,
    manufacturer,
    description,
  } = req.body || {};

  const updates: Record<string, unknown> = {};
  if (brand_name !== undefined) updates.brand_name = String(brand_name).trim().slice(0, 120);
  if (generic_id !== undefined) updates.generic_id = String(generic_id);
  if (category_id !== undefined) updates.category_id = String(category_id);
  if (strength !== undefined) updates.strength = String(strength).trim().slice(0, 60);
  if (dosage_form !== undefined) updates.dosage_form = String(dosage_form).trim().slice(0, 60);
  if (pack_size !== undefined) updates.pack_size = String(pack_size).trim().slice(0, 60);
  if (mrp !== undefined) updates.mrp = Number(Number(mrp).toFixed(2));
  if (barcode !== undefined) {
    const nextBarcode = String(barcode).trim().slice(0, 40);
    const dup = await Medicine.findOne({ barcode: nextBarcode, _id: { $ne: req.params.id } })
      .select('_id')
      .lean();
    if (dup) {
      res.status(409).json({ error: 'A medicine with this barcode already exists.' });
      return;
    }
    updates.barcode = nextBarcode;
  }
  if (rx_required !== undefined) updates.rx_required = rx_required ? 1 : 0;
  if (manufacturer !== undefined) {
    updates.manufacturer = String(manufacturer || 'Certified Pharma').trim().slice(0, 100);
  }
  if (description !== undefined) updates.description = String(description).trim().slice(0, 300);

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: 'No medicine fields to update.' });
    return;
  }

  await Medicine.updateOne({ _id: req.params.id }, updates);
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'MEDICINE_UPDATED',
    'medicine',
    req.params.id,
    `Updated ${String(updates.brand_name || med.brand_name)}`
  );
  res.json({ ok: true });
});

adminRouter.delete('/medicines/:id', async (req: AuthedRequest, res) => {
  const med = await Medicine.findById(req.params.id).select('brand_name').lean();
  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }
  await Medicine.deleteOne({ _id: req.params.id });
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'MEDICINE_DELETED',
    'medicine',
    req.params.id,
    `Removed ${med.brand_name}`
  );
  res.json({ ok: true });
});

adminRouter.post('/categories', async (req: AuthedRequest, res) => {
  const { name, description = '' } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  try {
    await Category.create({
      _id: id,
      name: name.trim().slice(0, 80),
      slug,
      description: String(description).trim().slice(0, 240),
    });
  } catch {
    res.status(409).json({ error: 'Category already exists.' });
    return;
  }
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'CATEGORY_CREATED',
    'category',
    id,
    `Created category ${name.trim()}`
  );
  res.status(201).json({ ok: true, id });
});

adminRouter.patch('/categories/:id', async (req: AuthedRequest, res) => {
  const cat = await Category.findById(req.params.id).lean();
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const { name, description } = req.body || {};
  const updates: Record<string, unknown> = {};
  if (typeof name === 'string' && name.trim().length >= 2) {
    updates.name = name.trim().slice(0, 80);
    updates.slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }
  if (description !== undefined) updates.description = String(description).trim().slice(0, 240);
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: 'No category fields to update.' });
    return;
  }
  try {
    await Category.updateOne({ _id: req.params.id }, updates);
  } catch {
    res.status(409).json({ error: 'Category name already exists.' });
    return;
  }
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'CATEGORY_UPDATED',
    'category',
    req.params.id,
    `Updated category ${String(updates.name || cat.name)}`
  );
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', async (req: AuthedRequest, res) => {
  const cat = await Category.findById(req.params.id).lean();
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const inUse = await Medicine.countDocuments({ category_id: req.params.id });
  if (inUse > 0) {
    res.status(409).json({
      error: `Cannot delete category while ${inUse} medicine(s) still use it.`,
    });
    return;
  }
  await Category.deleteOne({ _id: req.params.id });
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'CATEGORY_DELETED',
    'category',
    req.params.id,
    `Deleted category ${cat.name}`
  );
  res.json({ ok: true });
});

adminRouter.patch('/category-requests/:id/review', async (req: AuthedRequest, res) => {
  const { action, review_notes = '' } = req.body || {};
  if (action !== 'approve' && action !== 'request_changes' && action !== 'reject') {
    res.status(400).json({ error: 'Action must be approve, request_changes, or reject.' });
    return;
  }

  const reqDoc = await CategoryRequest.findById(req.params.id).lean();
  if (!reqDoc) {
    res.status(404).json({ error: 'Category submission not found.' });
    return;
  }

  if ((action === 'request_changes' || action === 'reject') && !String(review_notes).trim()) {
    res.status(400).json({ error: 'Please provide review notes or a reason.' });
    return;
  }

  const nowIso = new Date().toISOString();
  let approvedCategoryId = reqDoc.approved_category_id || null;
  let nextStatus: 'approved' | 'changes_requested' | 'rejected' = 'approved';

  if (action === 'approve') {
    const slug = String(reqDoc.name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const existing = await Category.findOne({ slug }).lean();
    if (existing) {
      approvedCategoryId = String(existing._id);
    } else {
      approvedCategoryId = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await Category.create({
        _id: approvedCategoryId,
        name: reqDoc.name,
        slug,
        description: reqDoc.description || '',
      });
    }
    nextStatus = 'approved';
  } else if (action === 'request_changes') {
    nextStatus = 'changes_requested';
  } else {
    nextStatus = 'rejected';
  }

  await CategoryRequest.updateOne(
    { _id: req.params.id },
    {
      $set: {
        status: nextStatus,
        review_notes: String(review_notes || '').trim().slice(0, 300),
        reviewed_by: req.user!.id,
        reviewed_at: nowIso,
        approved_category_id: approvedCategoryId,
        updated_at: nowIso,
      },
    }
  );

  await createNotification(
    reqDoc.owner_user_id,
    nextStatus === 'approved'
      ? `Category "${reqDoc.name}" approved`
      : nextStatus === 'changes_requested'
      ? `Changes requested for category "${reqDoc.name}"`
      : `Category "${reqDoc.name}" rejected`,
    nextStatus === 'approved'
      ? `Your submitted category "${reqDoc.name}" is now live in the MediNear Master Catalog.`
      : String(review_notes).trim(),
    nextStatus === 'approved' ? 'success' : 'warning'
  );

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    `CATEGORY_REQUEST_${nextStatus.toUpperCase()}`,
    'category_request',
    req.params.id,
    `${reqDoc.name}: ${nextStatus}`
  );

  res.json({ ok: true, status: nextStatus, approved_category_id: approvedCategoryId });
});

adminRouter.patch('/medicine-requests/:id/review', async (req: AuthedRequest, res) => {
  const { action, review_notes = '' } = req.body || {};
  if (action !== 'approve' && action !== 'request_changes' && action !== 'reject') {
    res.status(400).json({ error: 'Action must be approve, request_changes, or reject.' });
    return;
  }

  const reqDoc = await MedicineRequest.findById(req.params.id).lean();
  if (!reqDoc) {
    res.status(404).json({ error: 'Medicine submission not found.' });
    return;
  }

  if ((action === 'request_changes' || action === 'reject') && !String(review_notes).trim()) {
    res.status(400).json({ error: 'Please provide review notes or a reason.' });
    return;
  }

  const nowIso = new Date().toISOString();
  let approvedMedicineId = reqDoc.approved_medicine_id || null;
  let nextStatus: 'approved' | 'changes_requested' | 'rejected' = 'approved';

  if (action === 'approve') {
    const dupBarcode = await Medicine.findOne({ barcode: reqDoc.barcode }).select('_id').lean();
    if (dupBarcode) {
      res.status(409).json({
        error: `Cannot approve: barcode "${reqDoc.barcode}" already exists in Medicine Master.`,
      });
      return;
    }

    let finalCategoryId = reqDoc.category_id;
    if (!finalCategoryId && reqDoc.category_request_id) {
      const catReq = await CategoryRequest.findById(reqDoc.category_request_id).lean();
      if (catReq?.approved_category_id) {
        finalCategoryId = catReq.approved_category_id;
      } else if (catReq) {
        const slug = String(catReq.name)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const existingCat = await Category.findOne({ slug }).lean();
        if (existingCat) {
          finalCategoryId = String(existingCat._id);
        } else {
          finalCategoryId = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await Category.create({
            _id: finalCategoryId,
            name: catReq.name,
            slug,
            description: catReq.description || '',
          });
        }
        await CategoryRequest.updateOne(
          { _id: catReq._id },
          {
            $set: {
              status: 'approved',
              approved_category_id: finalCategoryId,
              reviewed_by: req.user!.id,
              reviewed_at: nowIso,
              updated_at: nowIso,
            },
          }
        );
      }
    }

    if (!finalCategoryId) {
      res.status(400).json({ error: 'Medicine submission has no valid category.' });
      return;
    }

    let genericDoc = await Generic.findOne({
      molecule_name: { $regex: new RegExp(`^${reqDoc.molecule_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    }).lean();
    let genericId = genericDoc ? String(genericDoc._id) : '';
    if (!genericId) {
      genericId = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await Generic.create({
        _id: genericId,
        molecule_name: reqDoc.molecule_name,
        therapeutic_class: reqDoc.category_name || 'General Medicine',
        description: reqDoc.description || `${reqDoc.molecule_name} formulation`,
      });
    }

    approvedMedicineId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await Medicine.create({
      _id: approvedMedicineId,
      brand_name: reqDoc.brand_name,
      generic_id: genericId,
      category_id: finalCategoryId,
      strength: reqDoc.strength,
      dosage_form: reqDoc.dosage_form,
      pack_size: reqDoc.pack_size || '10 Tablets',
      mrp: reqDoc.mrp,
      barcode: reqDoc.barcode,
      rx_required: reqDoc.rx_required ? 1 : 0,
      manufacturer: reqDoc.manufacturer || 'Certified Pharma',
      description: reqDoc.description || '',
      search_count: 1,
    });

    nextStatus = 'approved';
  } else if (action === 'request_changes') {
    nextStatus = 'changes_requested';
  } else {
    nextStatus = 'rejected';
  }

  await MedicineRequest.updateOne(
    { _id: req.params.id },
    {
      $set: {
        status: nextStatus,
        review_notes: String(review_notes || '').trim().slice(0, 300),
        reviewed_by: req.user!.id,
        reviewed_at: nowIso,
        approved_medicine_id: approvedMedicineId,
        updated_at: nowIso,
      },
    }
  );

  await createNotification(
    reqDoc.owner_user_id,
    nextStatus === 'approved'
      ? `Medicine "${reqDoc.brand_name}" approved`
      : nextStatus === 'changes_requested'
      ? `Changes requested for "${reqDoc.brand_name}"`
      : `Medicine "${reqDoc.brand_name}" rejected`,
    nextStatus === 'approved'
      ? `Your submitted medicine "${reqDoc.brand_name} (${reqDoc.strength})" is now live in the Master Catalog and ready to add to your branch.`
      : String(review_notes).trim(),
    nextStatus === 'approved' ? 'success' : 'warning'
  );

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    `MEDICINE_REQUEST_${nextStatus.toUpperCase()}`,
    'medicine_request',
    req.params.id,
    `${reqDoc.brand_name}: ${nextStatus}`
  );

  res.json({ ok: true, status: nextStatus, approved_medicine_id: approvedMedicineId });
});

adminRouter.get('/inventory', async (req: AuthedRequest, res) => {
  const config = await getConfigMap();
  const freshHours = Number(config.freshness_fresh_hours) || 2;
  const agingHours = Number(config.freshness_aging_hours) || 8;
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const freshnessFilter = typeof req.query.freshness === 'string' ? req.query.freshness : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const invRows = mapDocs((await Inventory.find().lean()) as Array<Record<string, unknown>>);
  const pharmacyIds = [...new Set(invRows.map((i) => i.pharmacy_id))];
  const medicineIds = [...new Set(invRows.map((i) => i.medicine_id))];
  const [pharmacies, medicines] = await Promise.all([
    Pharmacy.find({ _id: { $in: pharmacyIds } })
      .select('parent_org_name branch_name verification_status neighborhood')
      .lean(),
    Medicine.find({ _id: { $in: medicineIds } })
      .select('brand_name strength barcode category_id')
      .lean(),
  ]);
  const pharmMap = new Map(pharmacies.map((p) => [String(p._id), p]));
  const medMap = new Map(medicines.map((m) => [String(m._id), m]));

  let inventory: Array<Record<string, any>> = invRows.map((row) => {
    const freshness = computeFreshness(row.verified_at as string, freshHours, agingHours);
    const pharmacy = pharmMap.get(row.pharmacy_id);
    const medicine = medMap.get(row.medicine_id);
    return {
      ...row,
      available_qty: Math.max(0, Number(row.total_qty || 0) - Number(row.locked_qty || 0)),
      freshness,
      parent_org_name: pharmacy?.parent_org_name || '—',
      branch_name: pharmacy?.branch_name || '—',
      pharmacy_status: pharmacy?.verification_status || '—',
      neighborhood: pharmacy?.neighborhood || '',
      brand_name: medicine?.brand_name || 'Unknown',
      strength: medicine?.strength || '',
      barcode: medicine?.barcode || '',
      category_id: medicine?.category_id || '',
    };
  });

  if (statusFilter) {
    inventory = inventory.filter((i) => i.confirmation_status === statusFilter);
  }
  if (freshnessFilter) {
    inventory = inventory.filter((i) => i.freshness.label === freshnessFilter);
  }
  if (q) {
    inventory = inventory.filter((i) =>
      `${i.brand_name} ${i.barcode} ${i.parent_org_name} ${i.branch_name} ${i.neighborhood}`
        .toLowerCase()
        .includes(q)
    );
  }

  inventory.sort((a, b) => {
    if (a.confirmation_status === 'disputed' && b.confirmation_status !== 'disputed') return -1;
    if (b.confirmation_status === 'disputed' && a.confirmation_status !== 'disputed') return 1;
    return String(a.brand_name).localeCompare(String(b.brand_name));
  });

  const summary = {
    totalSkus: inventory.length,
    disputed: inventory.filter((i) => i.confirmation_status === 'disputed').length,
    needsReverification: inventory.filter((i) => i.confirmation_status === 'needs_reverification')
      .length,
    lowStock: inventory.filter((i) => i.available_qty <= Number(config.low_stock_threshold || 5))
      .length,
    freshPct:
      inventory.length > 0
        ? Math.round(
            (inventory.filter((i) => i.freshness.label === 'Fresh').length / inventory.length) * 100
          )
        : 100,
  };

  res.json({ summary, inventory });
});

adminRouter.patch('/inventory/:id/flag', async (req: AuthedRequest, res) => {
  const inv = await Inventory.findById(req.params.id).lean();
  if (!inv) {
    res.status(404).json({ error: 'Inventory row not found.' });
    return;
  }
  await Inventory.updateOne(
    { _id: req.params.id },
    {
      confirmation_status: 'needs_reverification',
      updated_at: new Date().toISOString(),
    }
  );
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'INVENTORY_FLAGGED',
    'inventory',
    req.params.id,
    'Marked inventory for StockProof reverification'
  );
  res.json({ ok: true });
});

adminRouter.post('/generics', async (req: AuthedRequest, res) => {
  const { molecule_name, therapeutic_class, description = '' } = req.body || {};
  if (!molecule_name || !therapeutic_class) {
    res.status(400).json({ error: 'Molecule name and therapeutic class are required.' });
    return;
  }
  const id = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  try {
    await Generic.create({
      _id: id,
      molecule_name: String(molecule_name).trim().slice(0, 120),
      therapeutic_class: String(therapeutic_class).trim().slice(0, 120),
      description: String(description).trim().slice(0, 240),
    });
  } catch {
    res.status(409).json({ error: 'Generic molecule already exists.' });
    return;
  }
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'GENERIC_CREATED',
    'generic',
    id,
    `Added generic ${molecule_name}`
  );
  res.status(201).json({ ok: true, id });
});

adminRouter.post('/alternatives', async (req: AuthedRequest, res) => {
  const { medicine_id, alternative_medicine_id, equivalence_type, notes = '' } = req.body || {};
  if (!medicine_id || !alternative_medicine_id || medicine_id === alternative_medicine_id) {
    res.status(400).json({ error: 'Choose two distinct medicines.' });
    return;
  }
  if (!['Exact Generic', 'Therapeutic Equivalent', 'Strength Variant'].includes(equivalence_type)) {
    res.status(400).json({ error: 'Invalid equivalence type.' });
    return;
  }
  const id = `alt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  await MedicineAlternative.create({
    _id: id,
    medicine_id,
    alternative_medicine_id,
    equivalence_type,
    notes: String(notes).trim().slice(0, 240),
  });
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'ALTERNATIVE_MAPPED',
    'alternative',
    id,
    `Mapped ${medicine_id} -> ${alternative_medicine_id}`
  );
  res.status(201).json({ ok: true, id });
});

adminRouter.delete('/alternatives/:id', async (req: AuthedRequest, res) => {
  await MedicineAlternative.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

adminRouter.post('/reservations/sweep-expired', async (req: AuthedRequest, res) => {
  const released = await sweepExpiredReservations();
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'MANUAL_LOCK_SWEEP',
    'system',
    'stockproof',
    `Released ${released} expired reservation lock(s)`
  );
  res.json({ ok: true, released });
});

adminRouter.patch('/disputes/:id/resolve', async (req: AuthedRequest, res) => {
  const { status, admin_notes = '' } = req.body || {};
  if (status !== 'upheld' && status !== 'dismissed') {
    res.status(400).json({ error: 'Resolution must be upheld or dismissed.' });
    return;
  }
  const disp = await Dispute.findById(req.params.id).lean();
  if (!disp) {
    res.status(404).json({ error: 'Dispute not found.' });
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

  const nowIso = new Date().toISOString();
  await Dispute.updateOne(
    { _id: dispute.id },
    { status, admin_notes: String(admin_notes).trim().slice(0, 400), resolved_at: nowIso }
  );
  await Inventory.updateOne(
    { _id: dispute.inventory_id },
    {
      confirmation_status: status === 'dismissed' ? 'confirmed' : 'needs_reverification',
    }
  );

  const newScore = await recalculatePharmacyReliability(dispute.pharmacy_id);
  await createNotification(
    dispute.customer_id,
    `Stock Dispute ${status === 'upheld' ? 'Upheld' : 'Reviewed'}`,
    `Super Admin marked your report on ${dispute.brand_name} as ${status}. ${admin_notes ? `Note: ${admin_notes}` : ''}`,
    'info'
  );
  await createNotification(
    dispute.owner_user_id!,
    `Dispute Resolution — ${dispute.brand_name}`,
    `Admin resolved customer dispute as "${status}". Updated StockProof reliability: ${newScore}/100.`,
    status === 'upheld' ? 'alert' : 'info'
  );
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'DISPUTE_RESOLVED',
    'dispute',
    dispute.id,
    `Resolved as ${status}; pharmacy reliability updated to ${newScore}`
  );
  res.json({ ok: true, reliability_score: newScore });
});

adminRouter.post('/fraud/scan', async (req: AuthedRequest, res) => {
  const result = await runAnomalyAndFraudSweep();
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'FRAUD_SCAN_EXECUTED',
    'system',
    'fraud_engine',
    `Detected ${result.newAlerts} new fraud alert(s) and flagged ${result.flaggedInventory} inventory record(s)`
  );
  res.json({ ok: true, ...result });
});

adminRouter.patch('/fraud/:id', async (req: AuthedRequest, res) => {
  const { status } = req.body || {};
  if (!['open', 'investigating', 'resolved', 'dismissed'].includes(status)) {
    res.status(400).json({ error: 'Invalid fraud alert status.' });
    return;
  }
  await FraudAlert.updateOne({ _id: req.params.id }, { status });
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'FRAUD_ALERT_UPDATED',
    'fraud_alert',
    req.params.id,
    `Status set to ${status}`
  );
  res.json({ ok: true });
});

adminRouter.patch('/config', async (req: AuthedRequest, res) => {
  const allowedKeys = [
    'lock_duration_minutes',
    'freshness_fresh_hours',
    'freshness_aging_hours',
    'low_stock_threshold',
    'expiry_alert_days',
    'auto_release_enabled',
    'fraud_reservation_burst_limit',
  ];
  const updates = req.body || {};
  for (const key of allowedKeys) {
    if (updates[key] !== undefined) await setConfigValue(key, String(updates[key]));
  }
  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'PLATFORM_CONFIG_UPDATED',
    'config',
    'platform_config',
    `Updated platform thresholds: ${Object.keys(updates).filter((k) => allowedKeys.includes(k)).join(', ')}`
  );
  res.json({ ok: true, config: await getConfigMap() });
});

adminRouter.get('/admins', async (_req, res) => {
  const admins = mapDocs(
    (await User.find({ role: 'admin' })
      .select('email full_name status must_change_password created_at')
      .sort({ created_at: 1 })
      .lean()) as Array<Record<string, unknown>>
  );
  res.json({ admins });
});

adminRouter.post('/change-password', async (req: AuthedRequest, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof current_password !== 'string' || !current_password) {
    res.status(400).json({ error: 'Current password is required.' });
    return;
  }
  if (typeof new_password !== 'string' || new_password.length < 10 || new_password.length > 128) {
    res.status(400).json({ error: 'New password must be between 10 and 128 characters.' });
    return;
  }
  if (current_password === new_password) {
    res.status(400).json({ error: 'New password must be different from the current password.' });
    return;
  }

  const row = await User.findById(req.user!.id).lean();
  if (!row || row.role !== 'admin') {
    res.status(404).json({ error: 'Admin account not found.' });
    return;
  }
  if (!verifyPassword(current_password, row.password_hash, row.password_salt)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const { hash, salt } = hashPassword(new_password);
  await User.updateOne(
    { _id: req.user!.id },
    { password_hash: hash, password_salt: salt, must_change_password: false }
  );
  // Drop other sessions so stolen tokens cannot outlive a password change
  await Session.deleteMany({ user_id: req.user!.id, _id: { $ne: req.tokenHash || '' } });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'ADMIN_PASSWORD_CHANGED',
    'admin',
    req.user!.id,
    row.must_change_password
      ? 'Temporary admin password replaced on first sign-in'
      : 'Super Admin password updated'
  );

  const updated = mapDoc(
    (await User.findById(req.user!.id)
      .select(
        'email role full_name phone address area city state country pin_code resolved_address lat lng preferred_radius_km allergies status must_change_password mfa_enabled created_at'
      )
      .lean()) as Record<string, unknown>
  );
  res.json({ ok: true, user: updated });
});

adminRouter.post('/admins', async (req: AuthedRequest, res) => {
  const { email, password, full_name = 'MediNear Admin' } = req.body || {};
  if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
    res.status(400).json({ error: 'Valid admin email is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    res.status(400).json({ error: 'Admin password must be at least 10 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const adminId = `usr_admin_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const { hash, salt } = hashPassword(password);
  const nowIso = new Date().toISOString();
  const name = String(full_name).trim().slice(0, 100) || 'MediNear Admin';

  await User.create({
    _id: adminId,
    email: normalizedEmail,
    password_hash: hash,
    password_salt: salt,
    role: 'admin',
    full_name: name,
    phone: '',
    address: 'MediNear Operations HQ',
    city: 'San Francisco',
    lat: 37.7749,
    lng: -122.4194,
    preferred_radius_km: 25,
    allergies: '',
    status: 'active',
    must_change_password: true,
    created_at: nowIso,
  });

  await logAudit(
    req.user!.id,
    req.user!.full_name,
    'admin',
    'ADMIN_CREATED',
    'admin',
    adminId,
    `Created admin account for ${normalizedEmail} with temporary password`
  );

  res.status(201).json({
    ok: true,
    admin: {
      id: adminId,
      email: normalizedEmail,
      full_name: name,
      status: 'active',
      must_change_password: true,
      created_at: nowIso,
    },
  });
});

adminRouter.get('/reports/export', async (req: AuthedRequest, res) => {
  const type = String(req.query.type || 'pharmacies');
  const format = String(req.query.format || 'csv');
  let rows: Array<Record<string, any>> = [];

  if (type === 'audit') {
    rows = mapDocs(
      (await AuditLog.find().sort({ created_at: -1 }).limit(200).lean()) as Array<
        Record<string, unknown>
      >
    );
  } else if (type === 'demand') {
    const meds = await loadMedicinesWithRelations();
    const stockAgg = await Inventory.aggregate([
      {
        $group: {
          _id: '$medicine_id',
          available_network_stock: { $sum: { $subtract: ['$total_qty', '$locked_qty'] } },
        },
      },
    ]);
    const stockMap = new Map(stockAgg.map((s) => [s._id, s.available_network_stock]));
    rows = meds
      .map((m) => ({
        brand_name: m.brand_name,
        molecule_name: m.molecule_name,
        category: m.category_name,
        mrp: m.mrp,
        search_count: m.search_count,
        available_network_stock: stockMap.get(m.id) || 0,
      }))
      .sort((a, b) => b.search_count - a.search_count);
  } else if (type === 'reservations') {
    const resRows = await Reservation.find().sort({ created_at: -1 }).lean();
    rows = await Promise.all(
      mapDocs(resRows as Array<Record<string, unknown>>).map(async (r) => {
        const [m, p] = await Promise.all([
          Medicine.findById(r.medicine_id).select('brand_name').lean(),
          Pharmacy.findById(r.pharmacy_id).select('parent_org_name branch_name').lean(),
        ]);
        return {
          code: r.code,
          status: r.status,
          brand_name: m?.brand_name,
          parent_org_name: p?.parent_org_name,
          branch_name: p?.branch_name,
          quantity: r.quantity,
          total_price: r.total_price,
          created_at: r.created_at,
          fulfilled_at: r.fulfilled_at,
        };
      })
    );
  } else {
    rows = mapDocs(
      (await Pharmacy.find()
        .select(
          'parent_org_name branch_name license_number verification_status neighborhood reliability_score rating_avg review_count'
        )
        .sort({ reliability_score: -1 })
        .lean()) as Array<Record<string, unknown>>
    );
  }

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="medinear-platform-${type}.json"`);
    res.send(JSON.stringify({ reportType: type, generatedAt: new Date().toISOString(), rows }, null, 2));
    return;
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['message'];
  const csv = [
    headers.join(','),
    ...rows.map((r) =>
      headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="medinear-platform-${type}.csv"`);
  res.send(csv);
});