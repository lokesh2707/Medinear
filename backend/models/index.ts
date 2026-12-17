import mongoose, { Schema, type ClientSession } from 'mongoose';

const stringId = { type: String, required: true };

const PlatformConfigSchema = new Schema(
  {
    _id: stringId,
    value: { type: String, required: true },
  },
  { collection: 'platform_configs' }
);

const UserSchema = new Schema(
  {
    _id: stringId,
    email: { type: String, required: true, unique: true },
    password_hash: { type: String, required: true },
    password_salt: { type: String, required: true },
    role: { type: String, required: true, enum: ['customer', 'pharmacy', 'admin'] },
    full_name: { type: String, required: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    area: { type: String, default: '' },
    city: { type: String, default: 'San Francisco' },
    state: { type: String, default: '' },
    country: { type: String, default: '' },
    pin_code: { type: String, default: '' },
    resolved_address: { type: String, default: '' },
    lat: { type: Number, default: 37.7749 },
    lng: { type: Number, default: -122.4194 },
    preferred_radius_km: { type: Number, default: 10 },
    allergies: { type: String, default: '' },
    status: { type: String, default: 'active', enum: ['active', 'suspended'] },
    must_change_password: { type: Boolean, default: false },
    mfa_enabled: { type: Boolean, default: false },
    mfa_secret: { type: String, default: '' },
    created_at: { type: String, required: true },
  },
  { collection: 'users' }
);

const SessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    user_id: { type: String, required: true, index: true },
    role: { type: String, required: true },
    created_at: { type: String, required: true },
    expires_at: { type: String, required: true },
  },
  { collection: 'sessions' }
);

const CategorySchema = new Schema(
  {
    _id: stringId,
    name: { type: String, required: true, unique: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: '' },
  },
  { collection: 'categories' }
);

const GenericSchema = new Schema(
  {
    _id: stringId,
    molecule_name: { type: String, required: true, unique: true },
    therapeutic_class: { type: String, required: true },
    description: { type: String, default: '' },
  },
  { collection: 'generics' }
);

const MedicineSchema = new Schema(
  {
    _id: stringId,
    brand_name: { type: String, required: true },
    generic_id: { type: String, required: true, index: true },
    category_id: { type: String, required: true, index: true },
    strength: { type: String, required: true },
    dosage_form: { type: String, required: true },
    pack_size: { type: String, required: true },
    mrp: { type: Number, required: true },
    barcode: { type: String, required: true, unique: true },
    rx_required: { type: Number, default: 0 },
    manufacturer: { type: String, required: true },
    description: { type: String, default: '' },
    search_count: { type: Number, default: 0 },
  },
  { collection: 'medicines' }
);

const MedicineAlternativeSchema = new Schema(
  {
    _id: stringId,
    medicine_id: { type: String, required: true, index: true },
    alternative_medicine_id: { type: String, required: true },
    equivalence_type: {
      type: String,
      required: true,
      enum: ['Exact Generic', 'Therapeutic Equivalent', 'Strength Variant'],
    },
    notes: { type: String, default: '' },
  },
  { collection: 'medicine_alternatives' }
);

const PharmacySchema = new Schema(
  {
    _id: stringId,
    owner_user_id: { type: String, required: true, index: true },
    parent_org_name: { type: String, required: true },
    branch_name: { type: String, required: true },
    license_number: { type: String, required: true, unique: true },
    verification_status: {
      type: String,
      default: 'pending',
      enum: ['verified', 'pending', 'rejected', 'suspended'],
    },
    address: { type: String, required: true },
    neighborhood: { type: String, required: true },
    area: { type: String, default: '' },
    city: { type: String, default: 'San Francisco' },
    state: { type: String, default: '' },
    country: { type: String, default: '' },
    pin_code: { type: String, default: '' },
    resolved_address: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    phone: { type: String, required: true },
    hours: { type: String, default: '08:00 AM - 10:00 PM' },
    is_24_7: { type: Number, default: 0 },
    reliability_score: { type: Number, default: 92 },
    rating_avg: { type: Number, default: 4.6 },
    review_count: { type: Number, default: 0 },
    created_at: { type: String, required: true },
  },
  { collection: 'pharmacies' }
);

const InventorySchema = new Schema(
  {
    _id: stringId,
    pharmacy_id: { type: String, required: true, index: true },
    medicine_id: { type: String, required: true, index: true },
    price: { type: Number, required: true },
    total_qty: { type: Number, default: 0 },
    locked_qty: { type: Number, default: 0 },
    confirmation_status: {
      type: String,
      default: 'confirmed',
      enum: ['confirmed', 'needs_reverification', 'disputed', 'unverified'],
    },
    verified_at: { type: String, default: null },
    verified_by: { type: String, default: '' },
    incorrect_flag_count: { type: Number, default: 0 },
    updated_at: { type: String, required: true },
  },
  { collection: 'inventory' }
);
InventorySchema.index({ pharmacy_id: 1, medicine_id: 1 }, { unique: true });

const BatchSchema = new Schema(
  {
    _id: stringId,
    inventory_id: { type: String, required: true, index: true },
    pharmacy_id: { type: String, required: true, index: true },
    medicine_id: { type: String, required: true },
    batch_number: { type: String, required: true },
    manufacture_date: { type: String, required: true },
    expiry_date: { type: String, required: true },
    quantity: { type: Number, default: 0 },
    status: { type: String, default: 'active', enum: ['active', 'quarantined', 'expired'] },
  },
  { collection: 'batches' }
);

const StockConfirmationSchema = new Schema(
  {
    _id: stringId,
    inventory_id: { type: String, required: true, index: true },
    pharmacy_id: { type: String, required: true, index: true },
    medicine_id: { type: String, required: true },
    confirmed_qty: { type: Number, required: true },
    confirmed_by: { type: String, required: true },
    notes: { type: String, default: '' },
    confirmed_at: { type: String, required: true },
  },
  { collection: 'stock_confirmations' }
);

const ReservationSchema = new Schema(
  {
    _id: stringId,
    code: { type: String, required: true, unique: true },
    qr_token: { type: String, required: true, unique: true },
    customer_id: { type: String, required: true, index: true },
    pharmacy_id: { type: String, required: true, index: true },
    inventory_id: { type: String, required: true },
    medicine_id: { type: String, required: true },
    quantity: { type: Number, required: true },
    unit_price: { type: Number, required: true },
    total_price: { type: Number, required: true },
    status: {
      type: String,
      default: 'pending',
      enum: ['pending', 'confirmed', 'fulfilled', 'cancelled', 'expired'],
    },
    expires_at: { type: String, required: true },
    created_at: { type: String, required: true },
    confirmed_at: { type: String, default: null },
    fulfilled_at: { type: String, default: null },
    notes: { type: String, default: '' },
    prescription_image: { type: String, default: '' },
  },
  { collection: 'reservations' }
);

const ReviewSchema = new Schema(
  {
    _id: stringId,
    pharmacy_id: { type: String, required: true, index: true },
    customer_id: { type: String, required: true },
    rating: { type: Number, required: true },
    comment: { type: String, required: true },
    created_at: { type: String, required: true },
  },
  { collection: 'reviews' }
);

const DisputeSchema = new Schema(
  {
    _id: stringId,
    customer_id: { type: String, required: true, index: true },
    pharmacy_id: { type: String, required: true, index: true },
    inventory_id: { type: String, required: true },
    medicine_id: { type: String, required: true },
    reason: { type: String, required: true },
    details: { type: String, default: '' },
    status: {
      type: String,
      default: 'open',
      enum: ['open', 'pharmacy_responded', 'upheld', 'dismissed'],
    },
    pharmacy_response: { type: String, default: '' },
    admin_notes: { type: String, default: '' },
    created_at: { type: String, required: true },
    resolved_at: { type: String, default: null },
  },
  { collection: 'disputes' }
);

const NotificationSchema = new Schema(
  {
    _id: stringId,
    user_id: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, default: 'info' },
    is_read: { type: Number, default: 0 },
    created_at: { type: String, required: true },
  },
  { collection: 'notifications' }
);

const FraudAlertSchema = new Schema(
  {
    _id: stringId,
    alert_type: { type: String, required: true },
    severity: { type: String, required: true, enum: ['low', 'medium', 'high'] },
    entity_type: { type: String, required: true },
    entity_id: { type: String, required: true },
    entity_name: { type: String, required: true },
    summary: { type: String, required: true },
    status: {
      type: String,
      default: 'open',
      enum: ['open', 'investigating', 'resolved', 'dismissed'],
    },
    created_at: { type: String, required: true },
  },
  { collection: 'fraud_alerts' }
);

const AuditLogSchema = new Schema(
  {
    _id: stringId,
    actor_id: { type: String, required: true },
    actor_name: { type: String, required: true },
    actor_role: { type: String, required: true },
    action: { type: String, required: true },
    target_type: { type: String, required: true },
    target_id: { type: String, required: true },
    details: { type: String, default: '' },
    created_at: { type: String, required: true },
  },
  { collection: 'audit_logs' }
);

const GeocodeCacheSchema = new Schema(
  {
    _id: { type: String, required: true },
    query_type: { type: String, required: true, enum: ['search', 'reverse'] },
    payload_json: { type: String, required: true },
    created_at: { type: String, required: true },
  },
  { collection: 'geocode_cache' }
);

const REQUEST_STATUS_ENUM = ['draft', 'in_review', 'changes_requested', 'rejected', 'approved'] as const;

const CategoryRequestSchema = new Schema(
  {
    _id: stringId,
    pharmacy_id: { type: String, required: true, index: true },
    owner_user_id: { type: String, required: true, index: true },
    pharmacy_name: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    status: { type: String, default: 'in_review', enum: REQUEST_STATUS_ENUM, index: true },
    review_notes: { type: String, default: '' },
    reviewed_by: { type: String, default: null },
    reviewed_at: { type: String, default: null },
    approved_category_id: { type: String, default: null },
    created_at: { type: String, required: true },
    updated_at: { type: String, required: true },
  },
  { collection: 'category_requests' }
);

const MedicineRequestSchema = new Schema(
  {
    _id: stringId,
    pharmacy_id: { type: String, required: true, index: true },
    owner_user_id: { type: String, required: true, index: true },
    pharmacy_name: { type: String, required: true },
    brand_name: { type: String, required: true },
    molecule_name: { type: String, required: true },
    category_id: { type: String, default: '' },
    category_request_id: { type: String, default: '' },
    category_name: { type: String, default: '' },
    strength: { type: String, required: true },
    dosage_form: { type: String, required: true },
    pack_size: { type: String, default: '10 Tablets' },
    mrp: { type: Number, required: true },
    barcode: { type: String, required: true },
    manufacturer: { type: String, default: 'Certified Pharma' },
    rx_required: { type: Number, default: 0 },
    description: { type: String, default: '' },
    status: { type: String, default: 'in_review', enum: REQUEST_STATUS_ENUM, index: true },
    review_notes: { type: String, default: '' },
    reviewed_by: { type: String, default: null },
    reviewed_at: { type: String, default: null },
    approved_medicine_id: { type: String, default: null },
    created_at: { type: String, required: true },
    updated_at: { type: String, required: true },
  },
  { collection: 'medicine_requests' }
);

export const PlatformConfig = mongoose.model('PlatformConfig', PlatformConfigSchema);
export const User = mongoose.model('User', UserSchema);
export const Session = mongoose.model('Session', SessionSchema);
export const Category = mongoose.model('Category', CategorySchema);
export const Generic = mongoose.model('Generic', GenericSchema);
export const Medicine = mongoose.model('Medicine', MedicineSchema);
export const MedicineAlternative = mongoose.model('MedicineAlternative', MedicineAlternativeSchema);
export const Pharmacy = mongoose.model('Pharmacy', PharmacySchema);
export const Inventory = mongoose.model('Inventory', InventorySchema);
export const Batch = mongoose.model('Batch', BatchSchema);
export const StockConfirmation = mongoose.model('StockConfirmation', StockConfirmationSchema);
export const Reservation = mongoose.model('Reservation', ReservationSchema);
export const Review = mongoose.model('Review', ReviewSchema);
export const Dispute = mongoose.model('Dispute', DisputeSchema);
export const Notification = mongoose.model('Notification', NotificationSchema);
export const FraudAlert = mongoose.model('FraudAlert', FraudAlertSchema);
export const AuditLog = mongoose.model('AuditLog', AuditLogSchema);
export const GeocodeCache = mongoose.model('GeocodeCache', GeocodeCacheSchema);
export const CategoryRequest = mongoose.model('CategoryRequest', CategoryRequestSchema);
export const MedicineRequest = mongoose.model('MedicineRequest', MedicineRequestSchema);

export type TxSession = ClientSession;