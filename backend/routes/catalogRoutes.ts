import crypto from 'crypto';
import { Router } from 'express';
import { getConfigNumber, logAudit, createNotification, withTransaction } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import {
  computeFreshness,
  haversineKm,
  sweepExpiredReservations,
  recalculatePharmacyReliability,
  runAnomalyAndFraudSweep,
} from '../stockproof.ts';
import { isValidLatLng } from '../geocoding.ts';
import {
  Category,
  Dispute,
  Inventory,
  Medicine,
  MedicineAlternative,
  Pharmacy,
  Reservation,
  Review,
  StockConfirmation,
  User,
} from '../models/index.ts';
import { mapDoc, mapDocs, withDoc } from '../mapDoc.ts';
import {
  enrichReservationRows,
  loadMedicinesWithRelations,
  loadMedicineById,
  loadReservationsForCustomer,
  loadVerifiedInventoryWithPharmacy,
} from '../queryHelpers.ts';

export const catalogRouter = Router();

catalogRouter.get('/overview', async (_req, res) => {
  await sweepExpiredReservations();
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const [catRows, medCountAgg, pharmacies, invRows, activeReservations] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Medicine.aggregate([{ $group: { _id: '$category_id', medicine_count: { $sum: 1 } } }]),
    Pharmacy.find({ verification_status: 'verified' }).sort({ reliability_score: -1 }).lean(),
    loadVerifiedInventoryWithPharmacy(),
    Reservation.countDocuments({ status: { $in: ['pending', 'confirmed'] } }),
  ]);
  const countMap = new Map(medCountAgg.map((x) => [x._id, x.medicine_count]));
  const categories = mapDocs(catRows as Array<Record<string, unknown>>).map((c) => ({
    ...c,
    medicine_count: countMap.get(c.id) || 0,
  }));

  let freshCount = 0;
  let totalAvailable = 0;
  let totalLocked = 0;
  for (const inv of invRows) {
    const f = computeFreshness(inv.verified_at, freshHours, agingHours);
    if (f.label === 'Fresh' && inv.confirmation_status === 'confirmed') freshCount++;
    totalAvailable += Math.max(0, inv.total_qty - inv.locked_qty);
    totalLocked += inv.locked_qty;
  }

  res.json({
    categories,
    stats: {
      verifiedPharmacies: pharmacies.length,
      totalInventorySkus: invRows.length,
      freshStockProofRatio: invRows.length > 0 ? Math.round((freshCount / invRows.length) * 100) : 100,
      totalAvailableUnits: totalAvailable,
      totalLockedUnits: totalLocked,
      activeReservations,
    },
  });
});

catalogRouter.get('/medicines', async (req, res) => {
  await sweepExpiredReservations();
  const q = String(req.query.q || '').trim().toLowerCase();
  const categoryId = String(req.query.category || '').trim();
  const rxFilter = String(req.query.rx || '').trim();
  const sortMode = String(req.query.sort || 'top').trim();
  const userLat = Number(req.query.lat) || 37.768;
  const userLng = Number(req.query.lng) || -122.42;

  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const medicines = await loadMedicinesWithRelations();

  const filtered = medicines.filter((m) => {
    if (categoryId && categoryId !== 'all' && m.category_id !== categoryId) return false;
    if (rxFilter === 'rx' && !m.rx_required) return false;
    if (rxFilter === 'otc' && m.rx_required) return false;
    if (q) {
      const hay = `${m.brand_name} ${m.molecule_name} ${m.category_name} ${m.barcode} ${m.manufacturer} ${m.strength}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  if (q && filtered.length > 0) {
    await Medicine.updateOne({ _id: filtered[0].id }, { $inc: { search_count: 1 } });
  }

  const invAll = await loadVerifiedInventoryWithPharmacy();

  const altCounts = await MedicineAlternative.aggregate([
    { $group: { _id: '$medicine_id', cnt: { $sum: 1 } } },
  ]);
  const altMap: Record<string, number> = {};
  for (const a of altCounts) altMap[a._id] = a.cnt;

  const enriched = filtered.map((m): Record<string, any> => {
    const listings = invAll
      .filter((i) => i.medicine_id === m.id)
      .map((i): Record<string, any> => {
        const available_qty = Math.max(0, i.total_qty - i.locked_qty);
        const freshness = computeFreshness(i.verified_at, freshHours, agingHours);
        const distance_km = haversineKm(userLat, userLng, i.lat, i.lng);
        return { ...i, available_qty, freshness, distance_km };
      });

    const inStockListings = listings.filter((l) => l.available_qty > 0);
    const lowestPrice =
      inStockListings.length > 0 ? Math.min(...inStockListings.map((l) => l.price)) : null;
    const nearestKm =
      inStockListings.length > 0 ? Math.min(...inStockListings.map((l) => l.distance_km)) : null;
    const freshCount = inStockListings.filter(
      (l) => l.freshness.label === 'Fresh' && l.confirmation_status === 'confirmed'
    ).length;
    const totalAvailable = inStockListings.reduce((sum, l) => sum + l.available_qty, 0);
    const savingsVsMrp = lowestPrice !== null ? Number((m.mrp - lowestPrice).toFixed(2)) : 0;
    const proximityBoost = nearestKm !== null ? Math.max(0, 20 - nearestKm * 0.8) : 0;
    const smartScore = Number(
      (
        (inStockListings.length > 0 ? 35 : 0) +
        Math.min(20, inStockListings.length * 4) +
        Math.min(18, freshCount * 4.5) +
        Math.min(15, (m.search_count || 0) * 0.5) +
        Math.min(10, Math.max(0, savingsVsMrp) * 0.4) +
        proximityBoost
      ).toFixed(1)
    );

    return {
      ...m,
      pharmacies_in_stock: inStockListings.length,
      fresh_verified_count: freshCount,
      total_available_units: totalAvailable,
      lowest_price: lowestPrice,
      savings_vs_mrp: savingsVsMrp,
      nearest_km: nearestKm,
      alternatives_count: altMap[m.id] || 0,
      smart_score: smartScore,
    };
  });

  enriched.sort((a, b) => {
    if (sortMode === 'price_asc') {
      return (a.lowest_price ?? a.mrp) - (b.lowest_price ?? b.mrp);
    }
    if (sortMode === 'price_desc') {
      return (b.lowest_price ?? b.mrp) - (a.lowest_price ?? a.mrp);
    }
    if (sortMode === 'nearest') {
      return (a.nearest_km ?? Number.POSITIVE_INFINITY) - (b.nearest_km ?? Number.POSITIVE_INFINITY);
    }
    if (sortMode === 'available') {
      return b.total_available_units - a.total_available_units;
    }
    return b.smart_score - a.smart_score;
  });

  res.json({ medicines: enriched });
});

catalogRouter.get('/medicines/barcode/:code', async (req, res) => {
  const code = String(req.params.code || '').trim();
  const row = await Medicine.findOne({ barcode: code }).lean();
  if (!row) {
    res.status(404).json({ error: `No medicine found matching barcode ${code}.` });
    return;
  }
  const med = await loadMedicineById(String(row._id));
  res.json({ medicine: med });
});

catalogRouter.get('/medicines/:id', async (req, res) => {
  await sweepExpiredReservations();
  const userLat = Number(req.query.lat) || 37.768;
  const userLng = Number(req.query.lng) || -122.42;
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const medicine = await loadMedicineById(req.params.id);
  if (!medicine) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const verifiedPhmIds = (
    await Pharmacy.find({ verification_status: 'verified' }).select('_id').lean()
  ).map((p) => String(p._id));
  const invRows = await Inventory.find({
    medicine_id: medicine.id,
    pharmacy_id: { $in: verifiedPhmIds },
  }).lean();
  const phms = await Pharmacy.find({ _id: { $in: invRows.map((i) => i.pharmacy_id) } }).lean();
  const phmMap = new Map(phms.map((p) => [String(p._id), mapDoc(p as Record<string, unknown>)]));

  const listings = (
    await Promise.all(
      invRows.map(async (inv): Promise<Record<string, any>> => {
        const invMapped = mapDoc(inv as Record<string, unknown>) || {};
        const pharmacy = phmMap.get(String(inv.pharmacy_id)) || {};
        // Keep inventory `id` authoritative — never let pharmacy fields overwrite it
        const l: Record<string, any> = {
          ...pharmacy,
          ...invMapped,
          id: String(inv._id),
          inventory_id: String(inv._id),
          pharmacy_id: String(inv.pharmacy_id),
        };
        const available_qty = Math.max(0, Number(l.total_qty || 0) - Number(l.locked_qty || 0));
        const freshness = computeFreshness(l.verified_at, freshHours, agingHours);
        const distance_km = haversineKm(userLat, userLng, l.lat, l.lng);
        const savings = Number((medicine.mrp - l.price).toFixed(2));
        const confRows = await StockConfirmation.find({ inventory_id: l.inventory_id })
          .sort({ confirmed_at: -1 })
          .limit(5)
          .lean();
        const confirmations = mapDocs(confRows as Array<Record<string, unknown>>);
        const compositeScore =
          (available_qty > 0 ? 40 : 0) +
          freshness.score * 0.25 +
          Number(l.reliability_score || 0) * 0.25 +
          Math.max(0, 10 - distance_km * 1.4) +
          (savings > 0 ? Math.min(8, savings) : -5);
        return {
          ...l,
          available_qty,
          freshness,
          distance_km,
          savings,
          confirmations,
          smart_rank_score: Number(compositeScore.toFixed(1)),
        };
      })
    )
  ).sort((a, b) => b.smart_rank_score - a.smart_rank_score);

  const altLinks = await MedicineAlternative.find({ medicine_id: medicine.id }).lean();
  const allMeds = await loadMedicinesWithRelations();
  const medById = new Map(allMeds.map((m) => [m.id, m]));
  const verifiedInv = await loadVerifiedInventoryWithPharmacy();

  const alternatives = altLinks.map((link) => {
    const alt = medById.get(link.alternative_medicine_id);
    if (!alt) return null;
    const altInv = verifiedInv.filter(
      (i) => i.medicine_id === alt.id && i.total_qty - i.locked_qty > 0
    );
    const minPrice = altInv.length > 0 ? Math.min(...altInv.map((x) => x.price)) : alt.mrp;
    return {
      equivalence_type: link.equivalence_type,
      notes: link.notes,
      ...alt,
      pharmacies_available: altInv.length,
      lowest_price: minPrice,
      estimated_savings: Number((medicine.mrp - minPrice).toFixed(2)),
    };
  }).filter(Boolean);

  // Smart Medicine Recommendations (Advanced Feature 3)
  const inStock = listings.filter((l) => l.available_qty > 0);
  const bestOverall = inStock[0] || null;
  const lowestPricePick =
    inStock.length > 0 ? [...inStock].sort((a, b) => a.price - b.price)[0] : null;
  const nearestVerified =
    inStock.length > 0 ? [...inStock].sort((a, b) => a.distance_km - b.distance_km)[0] : null;
  const bestGenericAlternative =
    alternatives
      .filter((a) => a.pharmacies_available > 0 && a.estimated_savings > 0)
      .sort((a, b) => b.estimated_savings - a.estimated_savings)[0] || null;

  res.json({
    medicine,
    listings,
    alternatives,
    recommendations: {
      bestOverall,
      lowestPricePick,
      nearestVerified,
      bestGenericAlternative,
    },
  });
});

catalogRouter.get('/pharmacies', async (req, res) => {
  await sweepExpiredReservations();
  const rawLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
  const rawLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
  const hasUserLocation = isValidLatLng(rawLat, rawLng);
  const rawRadius = req.query.radius !== undefined && req.query.radius !== '' ? Number(req.query.radius) : null;
  const radiusKm = rawRadius !== null && Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : null;
  const q = String(req.query.q || '').trim().toLowerCase();
  const medicineId = String(req.query.medicineId || '').trim();
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const pharmacyRows = await Pharmacy.find({ verification_status: 'verified' }).lean();
  const pharmacies = mapDocs(pharmacyRows as Array<Record<string, unknown>>);
  const allInv = await Inventory.find({ pharmacy_id: { $in: pharmacies.map((p) => p.id) } }).lean();
  const medRows = await Medicine.find({
    _id: { $in: [...new Set(allInv.map((i) => i.medicine_id))] },
  }).lean();
  const medMap = new Map(medRows.map((m) => [String(m._id), m]));

  const enriched = pharmacies
    .map((p): Record<string, any> => {
      const hasValidLocation = isValidLatLng(p.lat, p.lng);
      const distance_km =
        hasUserLocation && hasValidLocation
          ? haversineKm(rawLat!, rawLng!, p.lat, p.lng)
          : null;
      const invRows = allInv
        .filter((i) => i.pharmacy_id === p.id)
        .map((i): Record<string, any> => {
          const m = medMap.get(i.medicine_id);
          return withDoc(i as Record<string, unknown>, {
            brand_name: m?.brand_name,
            mrp: m?.mrp,
            strength: m?.strength,
            category_id: m?.category_id,
          });
        });

      let freshCount = 0;
      let inStockCount = 0;
      let latestVerified: string | null = null;
      let matchedMedicine: Record<string, any> | null = null;

      for (const inv of invRows) {
        const avail = Math.max(0, inv.total_qty - inv.locked_qty);
        const f = computeFreshness(inv.verified_at, freshHours, agingHours);
        if (avail > 0) inStockCount++;
        if (f.label === 'Fresh' && inv.confirmation_status === 'confirmed') freshCount++;
        if (inv.verified_at && (!latestVerified || inv.verified_at > latestVerified)) {
          latestVerified = inv.verified_at;
        }
        if (medicineId && inv.medicine_id === medicineId) {
          matchedMedicine = { ...inv, available_qty: avail, freshness: f };
        }
      }

      return {
        ...p,
        lat: hasValidLocation ? p.lat : null,
        lng: hasValidLocation ? p.lng : null,
        has_valid_location: hasValidLocation,
        distance_km,
        total_skus: invRows.length,
        in_stock_skus: inStockCount,
        fresh_ratio: invRows.length > 0 ? Math.round((freshCount / invRows.length) * 100) : 0,
        latest_verified_at: latestVerified,
        latest_freshness: computeFreshness(latestVerified, freshHours, agingHours),
        matched_medicine: matchedMedicine,
      };
    })
    .filter((p) => {
      if (hasUserLocation && radiusKm !== null && p.distance_km !== null && p.distance_km > radiusKm) {
        return false;
      }
      if (q) {
        const hay = `${p.parent_org_name} ${p.branch_name} ${p.neighborhood || ''} ${p.area || ''} ${p.city || ''} ${p.state || ''} ${p.pin_code || ''} ${p.address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (medicineId && !p.matched_medicine) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.distance_km === null && b.distance_km === null) return b.reliability_score - a.reliability_score;
      if (a.distance_km === null) return 1;
      if (b.distance_km === null) return -1;
      return a.distance_km - b.distance_km;
    });

  res.json({ pharmacies: enriched });
});

catalogRouter.get('/pharmacies/compare', async (req, res) => {
  await sweepExpiredReservations();
  const idsRaw = String(req.query.ids || '');
  const medicineIdsRaw = String(req.query.medicineIds || '');
  const userLat = Number(req.query.lat) || 37.768;
  const userLng = Number(req.query.lng) || -122.42;
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const ids = idsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const basketMedIds = medicineIdsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);

  if (ids.length === 0) {
    res.json({ comparison: [] });
    return;
  }

  const phmRows = await Pharmacy.find({
    _id: { $in: ids },
    verification_status: 'verified',
  }).lean();
  const phmList = mapDocs(phmRows as Array<Record<string, unknown>>);
  const invForCompare = await Inventory.find({ pharmacy_id: { $in: ids } }).lean();
  const medsForCompare = await Medicine.find({
    _id: { $in: [...new Set(invForCompare.map((i) => i.medicine_id))] },
  }).lean();
  const medCmpMap = new Map(medsForCompare.map((m) => [String(m._id), m]));

  const comparison = ids
    .map((id) => {
      const p = phmList.find((x) => x.id === id);
      if (!p) return null;

      const invRows = invForCompare
        .filter((i) => i.pharmacy_id === p.id)
        .map((i): Record<string, any> =>
          withDoc(i as Record<string, unknown>, {
            brand_name: medCmpMap.get(i.medicine_id)?.brand_name,
            mrp: medCmpMap.get(i.medicine_id)?.mrp,
          })
        );

      const avgDiscountPct =
        invRows.length > 0
          ? Number(
              (
                invRows.reduce((s, x) => s + ((x.mrp - x.price) / x.mrp) * 100, 0) /
                invRows.length
              ).toFixed(1)
            )
          : 0;

      const avgFreshness =
        invRows.length > 0
          ? Math.round(
              invRows.reduce(
                (s, x) => s + computeFreshness(x.verified_at, freshHours, agingHours).score,
                0
              ) / invRows.length
            )
          : 0;

      const basketItems = basketMedIds.map((mId) => {
        const match = invRows.find((x) => x.medicine_id === mId);
        return {
          medicine_id: mId,
          in_stock: Boolean(match && match.total_qty - match.locked_qty > 0),
          price: match ? match.price : null,
          available_qty: match ? Math.max(0, match.total_qty - match.locked_qty) : 0,
        };
      });

      const basketTotal = basketItems.reduce((sum, item) => sum + (item.price || 0), 0);
      const basketCoverage =
        basketMedIds.length > 0
          ? Math.round(
              (basketItems.filter((x) => x.in_stock).length / basketMedIds.length) * 100
            )
          : 100;

      return {
        ...p,
        distance_km: haversineKm(userLat, userLng, p.lat, p.lng),
        sku_count: invRows.length,
        avg_discount_pct: avgDiscountPct,
        avg_freshness_score: avgFreshness,
        basket_items: basketItems,
        basket_total: Number(basketTotal.toFixed(2)),
        basket_coverage_pct: basketCoverage,
      };
    })
    .filter(Boolean);

  res.json({ comparison });
});

catalogRouter.get('/pharmacies/:id', async (req, res) => {
  await sweepExpiredReservations();
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const phmRow = await Pharmacy.findById(req.params.id).lean();
  const pharmacy = mapDoc(phmRow as Record<string, unknown> | null);
  if (!pharmacy) {
    res.status(404).json({ error: 'Pharmacy not found.' });
    return;
  }

  const invRows = await Inventory.find({ pharmacy_id: pharmacy.id }).lean();
  const meds = await loadMedicinesWithRelations();
  const medMap = new Map(meds.map((m) => [m.id, m]));
  const inventory = invRows
    .map((inv) => {
      const m = medMap.get(inv.medicine_id);
      if (!m) return null;
      return {
        ...mapDoc(inv as Record<string, unknown>),
        brand_name: m.brand_name,
        strength: m.strength,
        dosage_form: m.dosage_form,
        mrp: m.mrp,
        barcode: m.barcode,
        rx_required: m.rx_required,
        molecule_name: m.molecule_name,
        category_name: m.category_name,
        available_qty: Math.max(0, inv.total_qty - inv.locked_qty),
        freshness: computeFreshness(inv.verified_at, freshHours, agingHours),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a!.brand_name as string).localeCompare(b!.brand_name as string));

  const reviewRows = await Review.find({ pharmacy_id: pharmacy.id }).sort({ created_at: -1 }).lean();
  const customerIds = [...new Set(reviewRows.map((r) => r.customer_id))];
  const customers = await User.find({ _id: { $in: customerIds } }).select('full_name').lean();
  const customerMap = new Map(customers.map((u) => [String(u._id), u.full_name]));
  const reviews = mapDocs(reviewRows as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    customer_name: customerMap.get(r.customer_id),
  }));

  res.json({ pharmacy, inventory, reviews });
});

catalogRouter.post('/pharmacies/:id/reviews', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  const { rating, comment } = req.body || {};
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    return;
  }
  if (typeof comment !== 'string' || comment.trim().length < 4 || comment.length > 600) {
    res.status(400).json({ error: 'Please write a short review (4 to 600 characters).' });
    return;
  }

  const pharmacy = await Pharmacy.findById(req.params.id).select('_id').lean();
  if (!pharmacy) {
    res.status(404).json({ error: 'Pharmacy not found.' });
    return;
  }

  const reviewId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await Review.create({
    _id: reviewId,
    pharmacy_id: req.params.id,
    customer_id: req.user!.id,
    rating: numRating,
    comment: comment.trim(),
    created_at: new Date().toISOString(),
  });

  const agg = await Review.aggregate([
    { $match: { pharmacy_id: req.params.id } },
    { $group: { _id: null, avg_r: { $avg: '$rating' }, cnt: { $sum: 1 } } },
  ]);

  await Pharmacy.updateOne(
    { _id: req.params.id },
    {
      rating_avg: Number((agg[0]?.avg_r || 0).toFixed(2)),
      review_count: agg[0]?.cnt || 0,
    }
  );

  res.status(201).json({ ok: true, id: reviewId });
});

catalogRouter.get('/heatmap', async (req, res) => {
  await sweepExpiredReservations();
  const medicineId = String(req.query.medicineId || '').trim();
  const categoryId = String(req.query.categoryId || '').trim();
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);

  const pharmacyRows = await Pharmacy.find({ verification_status: 'verified' }).lean();
  const pharmacies = mapDocs(pharmacyRows as Array<Record<string, unknown>>);
  const allInvHeat = await Inventory.find({
    pharmacy_id: { $in: pharmacies.map((p) => p.id) },
  }).lean();
  const medsHeat = await Medicine.find({
    _id: { $in: [...new Set(allInvHeat.map((i) => i.medicine_id))] },
  }).lean();
  const medHeatMap = new Map(medsHeat.map((m) => [String(m._id), m]));

  const zonesMap: Record<
    string,
    {
      neighborhood: string;
      latSum: number;
      lngSum: number;
      pharmacyCount: number;
      totalUnits: number;
      freshCount: number;
      skuCount: number;
      avgReliabilitySum: number;
      pharmacies: Array<{ id: string; name: string; available: number }>;
    }
  > = {};

  for (const p of pharmacies) {
    if (!isValidLatLng(p.lat, p.lng)) continue;
    const key = p.neighborhood || p.area || p.city || 'General Area';
    if (!zonesMap[key]) {
      zonesMap[key] = {
        neighborhood: key,
        latSum: 0,
        lngSum: 0,
        pharmacyCount: 0,
        totalUnits: 0,
        freshCount: 0,
        skuCount: 0,
        avgReliabilitySum: 0,
        pharmacies: [],
      };
    }

    let invRows = allInvHeat.filter((i) => i.pharmacy_id === p.id);
    if (medicineId) invRows = invRows.filter((i) => i.medicine_id === medicineId);
    if (categoryId && categoryId !== 'all') {
      invRows = invRows.filter((i) => medHeatMap.get(i.medicine_id)?.category_id === categoryId);
    }
    let phmUnits = 0;
    for (const inv of invRows) {
      const avail = Math.max(0, inv.total_qty - inv.locked_qty);
      phmUnits += avail;
      if (computeFreshness(inv.verified_at, freshHours, agingHours).label === 'Fresh') {
        zonesMap[key].freshCount++;
      }
      zonesMap[key].skuCount++;
    }

    zonesMap[key].latSum += p.lat;
    zonesMap[key].lngSum += p.lng;
    zonesMap[key].pharmacyCount++;
    zonesMap[key].totalUnits += phmUnits;
    zonesMap[key].avgReliabilitySum += p.reliability_score;
    zonesMap[key].pharmacies.push({
      id: p.id,
      name: `${p.parent_org_name} — ${p.branch_name}`,
      available: phmUnits,
    });
  }

  const zones = Object.values(zonesMap)
    .filter((z) => z.pharmacyCount > 0)
    .map((z) => {
      const intensity =
        z.totalUnits >= 250 ? 'High' : z.totalUnits >= 80 ? 'Moderate' : z.totalUnits > 0 ? 'Low' : 'Shortage';
      return {
        neighborhood: z.neighborhood,
        lat: Number((z.latSum / z.pharmacyCount).toFixed(5)),
        lng: Number((z.lngSum / z.pharmacyCount).toFixed(5)),
        pharmacyCount: z.pharmacyCount,
        totalAvailableUnits: z.totalUnits,
        skuCount: z.skuCount,
        freshCompliancePct: z.skuCount > 0 ? Math.round((z.freshCount / z.skuCount) * 100) : 0,
        avgReliability: Number((z.avgReliabilitySum / z.pharmacyCount).toFixed(1)),
        availabilityStatus: intensity,
        pharmacies: z.pharmacies,
      };
    });

  res.json({ zones });
});

catalogRouter.get('/stockproof/live', async (_req, res) => {
  const autoReleased = await sweepExpiredReservations();
  const freshHours = await getConfigNumber('freshness_fresh_hours', 2);
  const agingHours = await getConfigNumber('freshness_aging_hours', 8);
  const lockDurationMinutes = await getConfigNumber('lock_duration_minutes', 45);

  const invBase = await loadVerifiedInventoryWithPharmacy();
  const medLive = await Medicine.find({
    _id: { $in: [...new Set(invBase.map((i) => i.medicine_id))] },
  }).lean();
  const medLiveMap = new Map(medLive.map((m) => [String(m._id), m]));
  const inventory: Array<Record<string, any>> = invBase
    .map((row): Record<string, any> => {
      const m = medLiveMap.get(row.medicine_id);
      return {
        ...row,
        brand_name: m?.brand_name,
        strength: m?.strength,
        mrp: m?.mrp,
        available_qty: Math.max(0, row.total_qty - row.locked_qty),
        freshness: computeFreshness(row.verified_at, freshHours, agingHours),
      };
    })
    .sort((a, b) => String(b.verified_at || '').localeCompare(String(a.verified_at || '')));

  const confRows = await StockConfirmation.find().sort({ confirmed_at: -1 }).limit(25).lean();
  const confirmations = await Promise.all(
    mapDocs(confRows as Array<Record<string, unknown>>).map(async (sc) => {
      const [m, p] = await Promise.all([
        Medicine.findById(sc.medicine_id).select('brand_name').lean(),
        Pharmacy.findById(sc.pharmacy_id).select('parent_org_name branch_name').lean(),
      ]);
      return {
        ...sc,
        brand_name: m?.brand_name,
        parent_org_name: p?.parent_org_name,
        branch_name: p?.branch_name,
      };
    })
  );

  const lockRows = await Reservation.find({ status: { $in: ['pending', 'confirmed'] } })
    .sort({ expires_at: 1 })
    .lean();
  const activeLocks = await enrichReservationRows(lockRows as Array<Record<string, unknown>>);

  const phmLive = await Pharmacy.find({ verification_status: 'verified' })
    .select('parent_org_name branch_name neighborhood reliability_score rating_avg verification_status')
    .sort({ reliability_score: -1 })
    .lean();
  const pharmacies = mapDocs(phmLive as Array<Record<string, unknown>>);

  const breakdown = {
    fresh: inventory.filter((x) => x.freshness.label === 'Fresh').length,
    aging: inventory.filter((x) => x.freshness.label === 'Aging').length,
    stale: inventory.filter((x) => x.freshness.label === 'Stale').length,
    disputed: inventory.filter((x) => x.confirmation_status === 'disputed' || x.incorrect_flag_count > 0)
      .length,
    totalLockedUnits: inventory.reduce((s, x) => s + x.locked_qty, 0),
    autoReleasedThisCheck: autoReleased,
  };

  res.json({
    config: { freshHours, agingHours, lockDurationMinutes },
    breakdown,
    inventory,
    confirmations,
    activeLocks,
    pharmacies,
  });
});

catalogRouter.post('/reservations', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const { inventory_id, quantity, notes = '', prescription_image = '' } = req.body || {};
  const qty = Number(quantity);

  if (typeof inventory_id !== 'string' || !inventory_id) {
    res.status(400).json({ error: 'Inventory item ID is required.' });
    return;
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
    res.status(400).json({ error: 'Quantity must be an integer between 1 and 20.' });
    return;
  }

  let normalizedPrescriptionImage = '';
  if (typeof prescription_image === 'string' && prescription_image.trim()) {
    const trimmed = prescription_image.trim();
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) || trimmed.length > 750_000) {
      res.status(400).json({
        error: 'Prescription image must be a valid JPEG, PNG, or WebP image under 500 KB.',
      });
      return;
    }
    normalizedPrescriptionImage = trimmed;
  }

  const lockMinutes = await getConfigNumber('lock_duration_minutes', 45);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + lockMinutes * 60000).toISOString();

  const invRow = await Inventory.findById(inventory_id).lean();
  if (!invRow) {
    res.status(404).json({ error: 'Verified inventory item not found.' });
    return;
  }
  const [phm, med] = await Promise.all([
    Pharmacy.findById(invRow.pharmacy_id).lean(),
    Medicine.findById(invRow.medicine_id).select('brand_name').lean(),
  ]);
  const inv = withDoc(invRow as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    parent_org_name: phm?.parent_org_name,
    branch_name: phm?.branch_name,
    verification_status: phm?.verification_status,
    brand_name: med?.brand_name,
  });

  if (inv.verification_status !== 'verified') {
    res.status(404).json({ error: 'Verified inventory item not found.' });
    return;
  }

  const available = inv.total_qty - inv.locked_qty;
  if (available < qty) {
    res.status(409).json({
      error: `Only ${Math.max(0, available)} unit(s) currently available after StockProof locks.`,
    });
    return;
  }

  const resId = `res_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const code = `MN-${Math.floor(100000 + Math.random() * 900000)}`;
  const sig = crypto.randomBytes(4).toString('hex').toUpperCase();
  const qrToken = `MEDINEAR:QR:${code}:SIG${sig}`;
  const totalPrice = Number((inv.price * qty).toFixed(2));

  try {
    await withTransaction(async (session) => {
      const freshRow = await Inventory.findById(inventory_id).session(session);
      if (!freshRow || freshRow.total_qty - freshRow.locked_qty < qty) {
        throw new Error('INSUFFICIENT_STOCK');
      }
      freshRow.locked_qty += qty;
      freshRow.updated_at = nowIso;
      await freshRow.save({ session });

      await Reservation.create(
        [
          {
            _id: resId,
            code,
            qr_token: qrToken,
            customer_id: req.user!.id,
            pharmacy_id: inv.pharmacy_id,
            inventory_id,
            medicine_id: inv.medicine_id,
            quantity: qty,
            unit_price: inv.price,
            total_price: totalPrice,
            status: 'pending',
            expires_at: expiresIso,
            created_at: nowIso,
            notes: String(notes).trim().slice(0, 240),
            prescription_image: normalizedPrescriptionImage,
          },
        ],
        { session }
      );

      await createNotification(
        req.user!.id,
        `Stock Locked — Reservation ${code}`,
        `${qty}x ${inv.brand_name} locked at ${inv.parent_org_name} (${inv.branch_name}) for ${lockMinutes} minutes.`,
        'success',
        session
      );
      await createNotification(
        inv.owner_user_id!,
        `New Reservation ${code}`,
        `${req.user!.full_name} reserved ${qty}x ${inv.brand_name} at ${inv.branch_name}. Confirm pickup readiness.`,
        'info',
        session
      );
      await logAudit(
        req.user!.id,
        req.user!.full_name,
        'customer',
        'RESERVATION_STOCK_LOCKED',
        'reservation',
        resId,
        `Locked ${qty}x ${inv.brand_name} (${code}) until ${expiresIso}`,
        session
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_STOCK') {
      res.status(409).json({ error: 'Stock was just claimed by another reservation. Please refresh.' });
      return;
    }
    throw err;
  }

  await runAnomalyAndFraudSweep();
  const [created] = await enrichReservationRows([
    (await Reservation.findById(resId).lean()) as Record<string, unknown>,
  ]);
  res.status(201).json({ reservation: created });
});

catalogRouter.get('/reservations', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const rows = await loadReservationsForCustomer(req.user!.id);
  res.json({ reservations: rows });
});

catalogRouter.get('/reservations/:id', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  await sweepExpiredReservations();
  const row = await Reservation.findOne({ _id: req.params.id, customer_id: req.user!.id }).lean();
  if (!row) {
    res.status(404).json({ error: 'Reservation not found.' });
    return;
  }
  const [reservation] = await enrichReservationRows([row as Record<string, unknown>]);
  res.json({ reservation });
});

catalogRouter.post('/reservations/:id/cancel', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  const row = await Reservation.findOne({ _id: req.params.id, customer_id: req.user!.id }).lean();
  if (!row) {
    res.status(404).json({ error: 'Reservation not found.' });
    return;
  }
  if (row.status !== 'pending' && row.status !== 'confirmed') {
    res.status(400).json({ error: `Cannot cancel reservation in "${row.status}" state.` });
    return;
  }

  const nowIso = new Date().toISOString();
  await withTransaction(async (session) => {
    await Reservation.updateOne({ _id: row._id }, { status: 'cancelled' }, { session });
    const invDoc = await Inventory.findById(row.inventory_id).session(session);
    if (invDoc) {
      invDoc.locked_qty = Math.max(0, invDoc.locked_qty - row.quantity);
      invDoc.updated_at = nowIso;
      await invDoc.save({ session });
    }
    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'customer',
      'RESERVATION_CANCELLED',
      'reservation',
      String(row._id),
      `Customer cancelled ${row.code}; released ${row.quantity} locked unit(s)`,
      session
    );
  });

  res.json({ ok: true });
});

catalogRouter.post('/disputes', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  const { inventory_id, reason, details = '' } = req.body || {};
  if (typeof inventory_id !== 'string' || typeof reason !== 'string' || reason.trim().length < 3) {
    res.status(400).json({ error: 'Inventory item and dispute reason are required.' });
    return;
  }

  const invRow = await Inventory.findById(inventory_id).lean();
  if (!invRow) {
    res.status(404).json({ error: 'Inventory listing not found.' });
    return;
  }
  const [phm, med] = await Promise.all([
    Pharmacy.findById(invRow.pharmacy_id).lean(),
    Medicine.findById(invRow.medicine_id).select('brand_name').lean(),
  ]);
  const inv = withDoc(invRow as Record<string, unknown>, {
    owner_user_id: phm?.owner_user_id,
    parent_org_name: phm?.parent_org_name,
    branch_name: phm?.branch_name,
    brand_name: med?.brand_name,
  });

  const disputeId = `dsp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();

  await withTransaction(async (session) => {
    await Dispute.create(
      [
        {
          _id: disputeId,
          customer_id: req.user!.id,
          pharmacy_id: inv.pharmacy_id,
          inventory_id: inv.id,
          medicine_id: inv.medicine_id,
          reason: reason.trim().slice(0, 120),
          details: String(details).trim().slice(0, 500),
          status: 'open',
          created_at: nowIso,
        },
      ],
      { session }
    );

    const invDoc = await Inventory.findById(inv.id).session(session);
    if (invDoc) {
      invDoc.confirmation_status = 'disputed';
      invDoc.incorrect_flag_count = (invDoc.incorrect_flag_count || 0) + 1;
      invDoc.updated_at = nowIso;
      await invDoc.save({ session });
    }

    await createNotification(
      inv.owner_user_id!,
      `Stock Dispute Flagged — ${inv.brand_name}`,
      `${req.user!.full_name} reported "${reason.trim()}" at ${inv.branch_name}. Please verify shelf count and respond.`,
      'alert',
      session
    );
    await logAudit(
      req.user!.id,
      req.user!.full_name,
      'customer',
      'STOCK_DISPUTE_FILED',
      'dispute',
      disputeId,
      `Disputed ${inv.brand_name} at ${inv.parent_org_name}: ${reason.trim()}`,
      session
    );
  });

  await recalculatePharmacyReliability(inv.pharmacy_id);
  await runAnomalyAndFraudSweep();
  res.status(201).json({ ok: true, id: disputeId });
});

catalogRouter.get('/disputes/mine', requireAuth(['customer']), async (req: AuthedRequest, res) => {
  const dispRows = await Dispute.find({ customer_id: req.user!.id }).sort({ created_at: -1 }).lean();
  const medIds = [...new Set(dispRows.map((d) => d.medicine_id))];
  const phmIds = [...new Set(dispRows.map((d) => d.pharmacy_id))];
  const [meds, phms] = await Promise.all([
    Medicine.find({ _id: { $in: medIds } }).select('brand_name').lean(),
    Pharmacy.find({ _id: { $in: phmIds } }).select('parent_org_name branch_name').lean(),
  ]);
  const medMap = new Map(meds.map((m) => [String(m._id), m.brand_name]));
  const phmMap = new Map(phms.map((p) => [String(p._id), p]));
  const rows = mapDocs(dispRows as Array<Record<string, unknown>>).map((d) => {
    const p = phmMap.get(d.pharmacy_id);
    return {
      ...d,
      brand_name: medMap.get(d.medicine_id),
      parent_org_name: p?.parent_org_name,
      branch_name: p?.branch_name,
    };
  });
  res.json({ disputes: rows });
});
