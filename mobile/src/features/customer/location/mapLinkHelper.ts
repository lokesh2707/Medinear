import { customerService } from '../../../services/customer.service';
import type { ReverseGeocodeResult } from '../../../types/customer.types';

export interface ResolvedMapLocation {
  lat: number;
  lng: number;
  displayName: string;
  addressParts: ReverseGeocodeResult['addressParts'] | null;
}

const DIRECT_COORD_PATTERNS: RegExp[] = [
  /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
  /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
  /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
  /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/,
];

export function extractCoordsFromInput(rawInput: string): { lat: number; lng: number } | null {
  const raw = rawInput.trim();
  for (const regex of DIRECT_COORD_PATTERNS) {
    const match = raw.match(regex);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }
  return null;
}

/**
 * Resolves a Google Maps / OpenStreetMap URL or raw "lat, lng" string
 * into coordinates and reverse-geocoded address details.
 */
export async function resolveMapLinkOrCoords(rawInput: string): Promise<ResolvedMapLocation> {
  const raw = rawInput.trim();
  if (!raw) {
    throw new Error('Paste a Google Maps / OpenStreetMap link or coordinates (lat, lng).');
  }

  let coords = extractCoordsFromInput(raw);
  if (!coords && /^https?:\/\//i.test(raw)) {
    const resolved = await customerService.resolveMapLink(raw);
    coords = { lat: resolved.lat, lng: resolved.lng };
  }

  if (!coords) {
    throw new Error('Could not extract valid coordinates from that link.');
  }

  try {
    const rev = await customerService.reverseGeocode(coords.lat, coords.lng);
    return {
      lat: coords.lat,
      lng: coords.lng,
      displayName: rev.displayName || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
      addressParts: rev.addressParts ?? null,
    };
  } catch {
    return {
      lat: coords.lat,
      lng: coords.lng,
      displayName: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
      addressParts: null,
    };
  }
}
