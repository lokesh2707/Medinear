import { GeocodeCache } from './models/index.ts';

export interface StructuredAddressInput {
  street?: string;
  area?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  query?: string;
}

export type GeocodePrecision = 'exact' | 'street' | 'area' | 'city' | 'region';

export interface GeocodeCandidate {
  lat: number;
  lng: number;
  displayName: string;
  precision: GeocodePrecision;
  isCityOrBroader: boolean;
  placeType: string;
  addressParts: {
    street: string;
    area: string;
    city: string;
    state: string;
    pinCode: string;
    country: string;
  };
}

export interface GeocodeSearchResult {
  query: string;
  results: GeocodeCandidate[];
  isAmbiguous: boolean;
  cached: boolean;
}

export interface ReverseGeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
  precision: GeocodePrecision;
  isCityOrBroader: boolean;
  addressParts: {
    street: string;
    area: string;
    city: string;
    state: string;
    pinCode: string;
    country: string;
  };
  cached: boolean;
}

export class GeocodingError extends Error {
  code: 'INVALID_INPUT' | 'NO_RESULTS' | 'NETWORK_ERROR';
  statusCode: number;

  constructor(
    code: 'INVALID_INPUT' | 'NO_RESULTS' | 'NETWORK_ERROR',
    message: string,
    statusCode: number
  ) {
    super(message);
    this.name = 'GeocodingError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api';
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse';
const NOMINATIM_USER_AGENT =
  process.env.NOMINATIM_USER_AGENT ||
  'MediNear-LocalDev/1.0 (pharmacy-coordination-platform; local-dev)';

const MIN_INTERVAL_MS = 1100; // Strict <= 1 req/sec public Nominatim policy
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Application-wide serialized queue enforcing <= 1 request per second
let rateQueue: Promise<void> = Promise.resolve();
let lastOutboundTimestamp = 0;

function enqueueNominatimRequest<T>(fn: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const now = Date.now();
    const waitMs = Math.max(0, lastOutboundTimestamp + MIN_INTERVAL_MS - now);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastOutboundTimestamp = Date.now();
    return fn();
  };

  const resultPromise = rateQueue.then(run, run);
  rateQueue = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

// Fast in-memory cache backed by persistent MongoDB geocode_cache
const memoryCache = new Map<string, { expiresAt: number; payload: unknown }>();

async function getCachedValue<T>(cacheKey: string): Promise<T | null> {
  const now = Date.now();
  const mem = memoryCache.get(cacheKey);
  if (mem && mem.expiresAt > now) {
    return mem.payload as T;
  }

  try {
    const row = await GeocodeCache.findById(cacheKey).lean();
    if (!row) return null;

    const createdMs = new Date(row.created_at).getTime();
    if (!Number.isFinite(createdMs) || now - createdMs > CACHE_TTL_MS) {
      await GeocodeCache.findByIdAndDelete(cacheKey);
      return null;
    }

    const parsed = JSON.parse(row.payload_json) as T;
    memoryCache.set(cacheKey, { expiresAt: createdMs + CACHE_TTL_MS, payload: parsed });
    return parsed;
  } catch {
    return null;
  }
}

async function setCachedValue(
  cacheKey: string,
  queryType: 'search' | 'reverse',
  payload: unknown
): Promise<void> {
  const nowIso = new Date().toISOString();
  memoryCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
  try {
    await GeocodeCache.updateOne(
      { _id: cacheKey },
      {
        _id: cacheKey,
        query_type: queryType,
        payload_json: JSON.stringify(payload),
        created_at: nowIso,
      },
      { upsert: true }
    );
  } catch {
    // Cache persistence failures never block geocoding responses
  }
}

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function parseStrictCoordinates(
  rawLat: unknown,
  rawLng: unknown
): { provided: boolean; valid: boolean; lat: number | null; lng: number | null } {
  const latEmpty = rawLat === undefined || rawLat === null || rawLat === '';
  const lngEmpty = rawLng === undefined || rawLng === null || rawLng === '';

  if (latEmpty && lngEmpty) {
    return { provided: false, valid: true, lat: null, lng: null };
  }
  if (latEmpty !== lngEmpty) {
    return { provided: true, valid: false, lat: null, lng: null };
  }

  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!isValidLatLng(lat, lng)) {
    return { provided: true, valid: false, lat: null, lng: null };
  }
  return {
    provided: true,
    valid: true,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

function cleanField(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildFullAddressQuery(input: StructuredAddressInput): string {
  const directQuery = cleanField(input.query, 280);
  const parts = [
    cleanField(input.street, 160),
    cleanField(input.area, 120),
    cleanField(input.city, 100),
    cleanField(input.state, 100),
    cleanField(input.pinCode, 24),
    cleanField(input.country, 80),
  ].filter(Boolean);

  if (parts.length > 0) {
    return parts.join(', ');
  }
  return directQuery;
}

function classifyPrecision(raw: Record<string, any>): GeocodePrecision {
  const cls = String(raw.class || raw.category || '').toLowerCase();
  const type = String(raw.type || raw.addresstype || '').toLowerCase();
  const addrType = String(raw.addresstype || '').toLowerCase();
  const rank = Number(raw.place_rank || 0);

  if (
    rank >= 28 ||
    ['house', 'building', 'pharmacy', 'clinic', 'hospital', 'shop', 'office', 'amenity'].includes(type) ||
    ['house', 'building', 'amenity', 'shop'].includes(addrType) ||
    cls === 'amenity' ||
    cls === 'building' ||
    cls === 'shop'
  ) {
    return 'exact';
  }

  if (
    rank >= 24 ||
    cls === 'highway' ||
    ['road', 'street', 'residential', 'pedestrian', 'primary', 'secondary', 'tertiary'].includes(type) ||
    ['road', 'street'].includes(addrType)
  ) {
    return 'street';
  }

  if (
    rank >= 18 ||
    ['suburb', 'neighbourhood', 'quarter', 'borough', 'village', 'hamlet', 'locality', 'postcode', 'city_district'].includes(
      addrType
    ) ||
    ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet', 'postcode'].includes(type)
  ) {
    return 'area';
  }

  if (
    rank >= 12 ||
    ['city', 'town', 'municipality', 'county', 'district'].includes(addrType) ||
    ['city', 'town', 'municipality', 'administrative'].includes(type)
  ) {
    return 'city';
  }

  return 'region';
}

function extractAddressParts(addr: Record<string, any> | undefined) {
  const a = addr || {};
  const houseRoad = [a.house_number, a.road || a.pedestrian || a.footway]
    .filter(Boolean)
    .join(' ');
  const street = houseRoad || a.building || a.amenity || '';
  const area =
    a.suburb ||
    a.neighbourhood ||
    a.quarter ||
    a.city_district ||
    a.village ||
    a.hamlet ||
    '';
  const city = a.city || a.town || a.municipality || a.county || a.state_district || '';
  const state = a.state || a.region || '';
  const pinCode = a.postcode || '';
  const country = a.country || '';

  return {
    street: String(street),
    area: String(area),
    city: String(city),
    state: String(state),
    pinCode: String(pinCode),
    country: String(country),
  };
}

function mapNominatimRecord(raw: Record<string, any>): GeocodeCandidate | null {
  const lat = Number(raw.lat);
  const lng = Number(raw.lon);
  if (!isValidLatLng(lat, lng)) return null;

  const precision = classifyPrecision(raw);
  const placeType = String(raw.addresstype || raw.type || raw.class || 'location');
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName: String(raw.display_name || '').trim(),
    precision,
    isCityOrBroader: precision === 'city' || precision === 'region',
    placeType,
    addressParts: extractAddressParts(raw.address),
  };
}

function distanceBetweenKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchNominatimJson(url: string): Promise<unknown> {
  return enqueueNominatimRequest(async () => {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': NOMINATIM_USER_AGENT,
          'Accept-Language': 'en',
        },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new GeocodingError(
        'NETWORK_ERROR',
        'Unable to reach the geocoding service right now. Please check your internet connection and try again.',
        503
      );
    }

    if (response.status === 429) {
      throw new GeocodingError(
        'NETWORK_ERROR',
        'Geocoding service is temporarily busy. Please wait a moment and try again.',
        503
      );
    }

    if (!response.ok) {
      throw new GeocodingError(
        'NETWORK_ERROR',
        `Geocoding request could not be completed (status ${response.status}). Please try again.`,
        503
      );
    }

    try {
      return await response.json();
    } catch {
      throw new GeocodingError(
        'NETWORK_ERROR',
        'Received an unexpected response from the geocoding service.',
        503
      );
    }
  });
}

function mapPhotonFeature(feature: Record<string, any>): GeocodeCandidate | null {
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!isValidLatLng(lat, lng)) return null;

  const p = (feature.properties || {}) as Record<string, any>;
  const streetParts = [p.housenumber, p.street || p.name].filter(Boolean).join(' ');
  const area = String(p.district || p.locality || p.suburb || '');
  const city = String(p.city || p.town || p.county || '');
  const state = String(p.state || '');
  const pinCode = String(p.postcode || '');
  const country = String(p.country || '');

  const displayName = [p.name, streetParts !== p.name ? streetParts : '', area, city, state, pinCode, country]
    .filter(Boolean)
    .join(', ') || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  const type = String(p.osm_value || p.type || '').toLowerCase();
  const precision: GeocodePrecision =
    p.housenumber || ['house', 'building', 'pharmacy', 'clinic', 'hospital', 'shop', 'amenity'].includes(type)
      ? 'exact'
      : ['suburb', 'neighbourhood', 'locality', 'district'].includes(type) || (!streetParts && Boolean(area))
      ? 'area'
      : ['city', 'town', 'county', 'state'].includes(type) || (!streetParts && !area && Boolean(city))
      ? 'city'
      : 'street';

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName,
    precision,
    isCityOrBroader: precision === 'city',
    placeType: String(p.osm_value || p.type || 'location'),
    addressParts: {
      street: String(streetParts),
      area,
      city,
      state,
      pinCode,
      country,
    },
  };
}

async function fetchPhotonFeatures(url: string): Promise<GeocodeCandidate[]> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': NOMINATIM_USER_AGENT,
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new GeocodingError(
      'NETWORK_ERROR',
      'Unable to reach the geocoding service right now. Please check your internet connection and try again.',
      503
    );
  }
  if (!response.ok) {
    throw new GeocodingError(
      'NETWORK_ERROR',
      `Geocoding request could not be completed (status ${response.status}). Please try again.`,
      503
    );
  }
  const data = (await response.json()) as { features?: Array<Record<string, any>> };
  const features = Array.isArray(data?.features) ? data.features : [];
  return features.map(mapPhotonFeature).filter((c): c is GeocodeCandidate => c !== null);
}

export async function geocodeAddress(input: StructuredAddressInput): Promise<GeocodeSearchResult> {
  const fullQuery = buildFullAddressQuery(input);
  if (fullQuery.length < 3) {
    throw new GeocodingError(
      'INVALID_INPUT',
      'Please enter a more complete address (for example: area, city, state, or street details).',
      400
    );
  }

  // Reject gibberish/incomplete purely numeric or symbol strings without letters unless a valid PIN + region
  const hasLetters = /[a-zA-Z]/.test(fullQuery);
  const isOnlyPin = /^\d{4,10}$/.test(fullQuery);
  if (!hasLetters && !isOnlyPin) {
    throw new GeocodingError(
      'INVALID_INPUT',
      'Please provide a valid address with city, area, or street details.',
      400
    );
  }

  const normalizedKey = `search:${fullQuery.toLowerCase()}`;
  const cached = await getCachedValue<Omit<GeocodeSearchResult, 'cached'>>(normalizedKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const params = new URLSearchParams({
    q: fullQuery,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
  });

  let rawList: unknown[] = [];
  let photonFallback: GeocodeCandidate[] | null = null;
  try {
    const rawData = await fetchNominatimJson(`${NOMINATIM_SEARCH_URL}?${params.toString()}`);
    rawList = Array.isArray(rawData) ? rawData : [];
  } catch (err) {
    if (err instanceof GeocodingError && err.code === 'NETWORK_ERROR') {
      const photonParams = new URLSearchParams({ q: fullQuery, limit: '5', lang: 'en' });
      photonFallback = await fetchPhotonFeatures(`${PHOTON_SEARCH_URL}?${photonParams.toString()}`);
    } else {
      throw err;
    }
  }

  const deduped: GeocodeCandidate[] = [];
  const candidates = photonFallback ?? rawList.map((item) => mapNominatimRecord(item as Record<string, any>));
  for (const mapped of candidates) {
    if (!mapped) continue;
    const duplicate = deduped.some(
      (existing) =>
        existing.displayName === mapped.displayName ||
        distanceBetweenKm(existing.lat, existing.lng, mapped.lat, mapped.lng) < 0.05
    );
    if (!duplicate) {
      deduped.push(mapped);
    }
  }

  if (deduped.length === 0) {
    throw new GeocodingError(
      'NO_RESULTS',
      'No matching location was found for this address. Please verify spelling, add city/state, or simplify street landmarks and try again.',
      404
    );
  }

  const isAmbiguous =
    deduped.length > 1 &&
    deduped.some(
      (c, idx) => idx > 0 && distanceBetweenKm(deduped[0].lat, deduped[0].lng, c.lat, c.lng) > 0.35
    );

  const payload: Omit<GeocodeSearchResult, 'cached'> = {
    query: fullQuery,
    results: deduped,
    isAmbiguous,
  };

  await setCachedValue(normalizedKey, 'search', payload);
  return { ...payload, cached: false };
}

export async function reverseGeocodeCoordinates(
  rawLat: unknown,
  rawLng: unknown
): Promise<ReverseGeocodeResult> {
  const parsed = parseStrictCoordinates(rawLat, rawLng);
  if (!parsed.provided || !parsed.valid || parsed.lat === null || parsed.lng === null) {
    throw new GeocodingError(
      'INVALID_INPUT',
      'Valid latitude (-90 to 90) and longitude (-180 to 180) coordinates are required.',
      400
    );
  }

  const lat = parsed.lat;
  const lng = parsed.lng;
  const cacheKey = `reverse:${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = await getCachedValue<Omit<ReverseGeocodeResult, 'cached'>>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'jsonv2',
    addressdetails: '1',
    zoom: '18',
  });

  let payload: Omit<ReverseGeocodeResult, 'cached'> | null = null;
  try {
    const rawData = (await fetchNominatimJson(
      `${NOMINATIM_REVERSE_URL}?${params.toString()}`
    )) as Record<string, any>;

    if (!rawData || rawData.error) {
      throw new GeocodingError(
        'NO_RESULTS',
        'Could not resolve a street address at the selected map pin.',
        404
      );
    }

    const precision = classifyPrecision(rawData);
    payload = {
      lat,
      lng,
      displayName: String(rawData.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`),
      precision,
      isCityOrBroader: precision === 'city' || precision === 'region',
      addressParts: extractAddressParts(rawData.address),
    };
  } catch (err) {
    if (err instanceof GeocodingError && err.code === 'NETWORK_ERROR') {
      const photonParams = new URLSearchParams({ lat: String(lat), lon: String(lng), lang: 'en' });
      const fallback = await fetchPhotonFeatures(`${PHOTON_REVERSE_URL}?${photonParams.toString()}`);
      if (fallback.length === 0) {
        throw new GeocodingError(
          'NO_RESULTS',
          'Could not resolve a street address at the selected map pin.',
          404
        );
      }
      const best = fallback[0];
      payload = {
        lat,
        lng,
        displayName: best.displayName,
        precision: best.precision,
        isCityOrBroader: best.isCityOrBroader,
        addressParts: best.addressParts,
      };
    } else {
      throw err;
    }
  }

  await setCachedValue(cacheKey, 'reverse', payload);
  return { ...payload, cached: false };
}
