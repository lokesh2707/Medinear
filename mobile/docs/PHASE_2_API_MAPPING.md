# Phase 2 API Mapping — MediNear Customer Core Features

Verified against [backend/routes/catalogRoutes.ts](../../backend/routes/catalogRoutes.ts), [backend/stockproof.ts](../../backend/stockproof.ts), [backend/queryHelpers.ts](../../backend/queryHelpers.ts), and [backend/models/index.ts](../../backend/models/index.ts).

Base URL: `EXPO_PUBLIC_API_URL` (default `http://localhost:3000/api`) via centralized `apiClient` ([mobile/src/api/client.ts](../src/api/client.ts)).

---

## 1. Customer Dashboard & Categories

### `GET /api/overview`
- **Auth:** Public (no Bearer token required; `apiClient` attaches token if present).
- **Query / Body:** None.
- **Backend Side Effect:** Calls `sweepExpiredReservations()`.
- **Response (`200 OK`):**
  ```json
  {
    "categories": [
      { "id": "string", "name": "string", "slug": "string", "description": "string", "medicine_count": 0 }
    ],
    "stats": {
      "verifiedPharmacies": 0,
      "totalInventorySkus": 0,
      "freshStockProofRatio": 0,
      "totalAvailableUnits": 0,
      "totalLockedUnits": 0,
      "activeReservations": 0
    }
  }
  ```
- **Limitations:** No "recent medicines" endpoint exists; dashboard surfaces backend categories, live StockProof platform stats, and quick entry points to Medicine Search, Barcode Scanner, and Pharmacy Discovery.

---

## 2. Medicine Search

### `GET /api/medicines`
- **Auth:** Public.
- **Query Params:**
  - `q` (optional string): Case-insensitive substring match against `brand_name`, `molecule_name`, `category_name`, `barcode`, `manufacturer`, `strength`.
  - `category` (optional string): `category_id` or `'all'`.
  - `rx` (optional string): `'rx'` (prescription only) | `'otc'` (over-the-counter) | `''` (all).
  - `lat`, `lng` (optional numbers): Only used for `nearest_km` calculation; backend defaults to `37.768`, `-122.42` if omitted.
- **Response (`200 OK`):**
  ```json
  {
    "medicines": [
      {
        "id": "string",
        "brand_name": "string",
        "generic_id": "string",
        "molecule_name": "string",
        "therapeutic_class": "string",
        "category_id": "string",
        "category_name": "string",
        "strength": "string",
        "dosage_form": "string",
        "pack_size": "string",
        "mrp": 0,
        "barcode": "string",
        "rx_required": 0,
        "manufacturer": "string",
        "description": "string",
        "search_count": 0,
        "pharmacies_in_stock": 0,
        "fresh_verified_count": 0,
        "total_available_units": 0,
        "lowest_price": 0,
        "savings_vs_mrp": 0,
        "nearest_km": 0,
        "alternatives_count": 0
      }
    ]
  }
  ```
- **Limitations:**
  - **No server-side pagination** (`page`/`limit` not supported; returns full filtered array).
  - **No server-side `sort` query param** (client may sort the returned array by relevance, lowest price, or availability).
  - Search input is debounced (`350ms`) on mobile to avoid per-keystroke requests.

---

## 3. Medicine Barcode Lookup

### `GET /api/medicines/barcode/:code`
- **Auth:** Public.
- **Path Param:** `:code` — exact `barcode` match on `Medicine` (seeded packs use EAN-13 / numeric barcodes; scanner supports `ean13`, `ean8`, `code128`, `upc_a`).
- **Response (`200 OK`):**
  ```json
  {
    "medicine": {
      "id": "string",
      "brand_name": "string",
      "generic_id": "string",
      "molecule_name": "string",
      "therapeutic_class": "string",
      "generic_description": "string",
      "category_id": "string",
      "category_name": "string",
      "strength": "string",
      "dosage_form": "string",
      "pack_size": "string",
      "mrp": 0,
      "barcode": "string",
      "rx_required": 0,
      "manufacturer": "string",
      "description": "string",
      "search_count": 0
    }
  }
  ```
- **Error (`404 Not Found`):** `{ "error": "No medicine found matching barcode <code>." }`
- **Mobile Behaviour:** Camera scanner locks/deduplicates scanned codes while lookup is in flight so continuous frame detection does not spam the endpoint, and provides a manual search fallback.

---

## 4. Medicine Details, StockProof Availability & Alternatives

### `GET /api/medicines/:id`
- **Auth:** Public.
- **Path Param:** `:id` — Medicine ID.
- **Query Params:** `lat`, `lng` (optional; backend defaults to `37.768`, `-122.42`).
- **Response (`200 OK`):**
  ```json
  {
    "medicine": { "...MedicineDetail..." },
    "listings": [
      {
        "id": "string (inventory_id)",
        "inventory_id": "string",
        "pharmacy_id": "string",
        "medicine_id": "string",
        "price": 0,
        "total_qty": 0,
        "locked_qty": 0,
        "available_qty": 0,
        "confirmation_status": "confirmed | needs_reverification | disputed | unverified",
        "verified_at": "string | null",
        "verified_by": "string",
        "incorrect_flag_count": 0,
        "updated_at": "string",
        "parent_org_name": "string",
        "branch_name": "string",
        "address": "string",
        "neighborhood": "string",
        "city": "string",
        "phone": "string",
        "hours": "string",
        "is_24_7": 0,
        "reliability_score": 0,
        "rating_avg": 0,
        "review_count": 0,
        "distance_km": 0,
        "savings": 0,
        "freshness": { "score": 0, "label": "Fresh | Aging | Stale | Unverified", "ageMinutes": 0 },
        "confirmations": [{ "id": "string", "confirmed_qty": 0, "confirmed_by": "string", "notes": "string", "confirmed_at": "string" }],
        "smart_rank_score": 0
      }
    ],
    "alternatives": [
      {
        "id": "string",
        "brand_name": "string",
        "molecule_name": "string",
        "category_name": "string",
        "strength": "string",
        "dosage_form": "string",
        "pack_size": "string",
        "mrp": 0,
        "equivalence_type": "Exact Generic | Therapeutic Equivalent | Strength Variant",
        "notes": "string",
        "pharmacies_available": 0,
        "lowest_price": 0,
        "estimated_savings": 0
      }
    ],
    "recommendations": {
      "bestOverall": "Listing | null",
      "lowestPricePick": "Listing | null",
      "nearestVerified": "Listing | null",
      "bestGenericAlternative": "Alternative | null"
    }
  }
  ```
- **Error (`404 Not Found`):** `{ "error": "Medicine not found." }`
- **StockProof & Safety Rules:**
  - Freshness (`Fresh`, `Aging`, `Stale`, `Unverified`) and `confirmation_status` (`confirmed`, `needs_reverification`, `disputed`, `unverified`) come directly from the backend — never recomputed on mobile.
  - Stale, disputed, or unconfirmed listings are visually distinguished and never labeled as guaranteed availability.
  - Alternatives are strictly backend-curated; mobile displays a pharmacist/doctor consultation notice and never recommends switching.

---

## 5. Pharmacy Availability & Details

### `GET /api/pharmacies`
- **Auth:** Public (only `verification_status: 'verified'` pharmacies are returned).
- **Query Params:** `q` (search org/branch/area/city/pin/address), `medicineId`, `lat`, `lng`, `radius`.
- **Response (`200 OK`):** `{ "pharmacies": PharmacySummary[] }`
- **Limitations:** No pagination. When `lat`/`lng` are omitted (no GPS in Phase 2), `distance_km` is `null` and backend sorts by `reliability_score` descending.

### `GET /api/pharmacies/:id`
- **Auth:** Public.
- **Response (`200 OK`):**
  ```json
  {
    "pharmacy": { "...PharmacySummary..." },
    "inventory": [
      {
        "id": "string",
        "medicine_id": "string",
        "brand_name": "string",
        "strength": "string",
        "dosage_form": "string",
        "mrp": 0,
        "price": 0,
        "available_qty": 0,
        "confirmation_status": "confirmed | needs_reverification | disputed | unverified",
        "verified_at": "string | null",
        "freshness": { "score": 0, "label": "Fresh | Aging | Stale | Unverified", "ageMinutes": 0 }
      }
    ],
    "reviews": [{ "id": "string", "customer_name": "string", "rating": 5, "comment": "string", "created_at": "string" }]
  }
  ```
- **Error (`404 Not Found`):** `{ "error": "Pharmacy not found." }`
- **Phase 2 Scope:** Displays pharmacy metadata, hours, verification/reliability, and medicine stock availability; interactive maps, reviews submission, and reservations are excluded until Phase 3.
