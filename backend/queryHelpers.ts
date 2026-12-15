import {
  Category,
  Generic,
  Inventory,
  Medicine,
  Pharmacy,
  Reservation,
  User,
} from './models/index.ts';
import { mapDoc, mapDocs } from './mapDoc.ts';

type AnyRow = Record<string, any>;

export async function loadMedicinesWithRelations(): Promise<AnyRow[]> {
  const [medicines, generics, categories] = await Promise.all([
    Medicine.find().lean(),
    Generic.find().lean(),
    Category.find().lean(),
  ]);
  const genMap = new Map(generics.map((g) => [String(g._id), g]));
  const catMap = new Map(categories.map((c) => [String(c._id), c]));
  return mapDocs(medicines as Array<Record<string, unknown>>).map((m): AnyRow => ({
    ...m,
    molecule_name: genMap.get(String(m.generic_id))?.molecule_name,
    therapeutic_class: genMap.get(String(m.generic_id))?.therapeutic_class,
    category_name: catMap.get(String(m.category_id))?.name,
  }));
}

export async function loadMedicineById(id: string): Promise<Record<string, any> | null> {
  const medicine = await Medicine.findById(id).lean();
  if (!medicine) return null;
  const [generic, category] = await Promise.all([
    Generic.findById(medicine.generic_id).lean(),
    Category.findById(medicine.category_id).lean(),
  ]);
  return {
    ...(mapDoc(medicine as Record<string, unknown>) ?? {}),
    molecule_name: generic?.molecule_name,
    therapeutic_class: generic?.therapeutic_class,
    generic_description: generic?.description,
    category_name: category?.name,
  } as AnyRow;
}

export async function loadVerifiedInventoryWithPharmacy(): Promise<Array<Record<string, any>>> {
  const verifiedPhm = await Pharmacy.find({ verification_status: 'verified' }).lean();
  const phmMap = new Map(verifiedPhm.map((p) => [String(p._id), mapDoc(p as Record<string, unknown>)]));
  const invAll = await Inventory.find({ pharmacy_id: { $in: [...phmMap.keys()] } }).lean();
  return invAll.map((i) => {
    const phm = phmMap.get(i.pharmacy_id)!;
    return {
      ...mapDoc(i as Record<string, unknown>),
      parent_org_name: phm.parent_org_name,
      branch_name: phm.branch_name,
      neighborhood: phm.neighborhood,
      lat: phm.lat,
      lng: phm.lng,
      reliability_score: phm.reliability_score,
      is_24_7: phm.is_24_7,
      verification_status: phm.verification_status,
    };
  });
}

export async function enrichReservationRows(rows: Array<Record<string, unknown>>): Promise<AnyRow[]> {
  const medIds = [...new Set(rows.map((r) => r.medicine_id as string))];
  const phmIds = [...new Set(rows.map((r) => r.pharmacy_id as string))];
  const [meds, phms] = await Promise.all([
    Medicine.find({ _id: { $in: medIds } }).lean(),
    Pharmacy.find({ _id: { $in: phmIds } }).lean(),
  ]);
  const medMap = new Map(meds.map((m) => [String(m._id), m]));
  const phmMap = new Map(phms.map((p) => [String(p._id), p]));
  return mapDocs(rows as Array<Record<string, unknown>>).map((r) => {
    const med = medMap.get(String(r.medicine_id));
    const phm = phmMap.get(String(r.pharmacy_id));
    return {
      ...r,
      brand_name: med?.brand_name,
      strength: med?.strength,
      dosage_form: med?.dosage_form,
      barcode: med?.barcode,
      parent_org_name: phm?.parent_org_name,
      branch_name: phm?.branch_name,
      address: phm?.address,
      phone: phm?.phone,
      hours: phm?.hours,
      is_24_7: phm?.is_24_7,
      neighborhood: phm?.neighborhood,
      city: phm?.city,
      lat: phm?.lat,
      lng: phm?.lng,
      reliability_score: phm?.reliability_score,
    };
  });
}

export async function loadReservationsForCustomer(customerId: string) {
  const rows = await Reservation.find({ customer_id: customerId }).sort({ created_at: -1 }).lean();
  return enrichReservationRows(rows as Array<Record<string, unknown>>);
}

export async function loadUserPublic(userId: string) {
  const row = await User.findById(userId)
    .select(
      'email role full_name phone address area city state country pin_code resolved_address lat lng preferred_radius_km allergies status must_change_password mfa_enabled created_at'
    )
    .lean();
  return mapDoc(row as Record<string, unknown> | null);
}

export async function loadPharmaciesForOwner(ownerId: string) {
  const rows = await Pharmacy.find({ owner_user_id: ownerId }).sort({ created_at: 1 }).lean();
  return mapDocs(rows as Array<Record<string, unknown>>);
}