import { Router } from 'express';
import {
  geocodeAddress,
  reverseGeocodeCoordinates,
  GeocodingError,
} from '../geocoding.ts';

export const geocodeRouter = Router();

geocodeRouter.post('/search', async (req, res) => {
  const {
    street,
    area,
    city,
    state,
    pin_code,
    pinCode,
    country,
    query,
  } = req.body || {};

  try {
    const result = await geocodeAddress({
      street,
      area,
      city,
      state,
      pinCode: pin_code ?? pinCode,
      country,
      query,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof GeocodingError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }
    res.status(503).json({
      error: 'Unable to locate this address right now. Please try again.',
      code: 'NETWORK_ERROR',
    });
  }
});

geocodeRouter.post('/reverse', async (req, res) => {
  const { lat, lng } = req.body || {};
  try {
    const result = await reverseGeocodeCoordinates(lat, lng);
    res.json(result);
  } catch (err) {
    if (err instanceof GeocodingError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }
    res.status(503).json({
      error: 'Unable to look up the address for this map location right now.',
      code: 'NETWORK_ERROR',
    });
  }
});

const ALLOWED_MAP_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'maps.google.com',
  'google.com',
  'www.openstreetmap.org',
  'openstreetmap.org',
  'osm.org',
]);

function extractCoordsFromText(text: string): { lat: number; lng: number } | null {
  const decoded = decodeURIComponent(text);
  const patterns: RegExp[] = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|center)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
    /[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/,
  ];
  for (const regex of patterns) {
    const match = decoded.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

geocodeRouter.post('/resolve-link', async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'Please enter a valid map URL.' });
    return;
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_MAP_HOSTS.has(parsed.hostname.toLowerCase())) {
    res.status(400).json({
      error: 'Only Google Maps (maps.app.goo.gl, google.com/maps) and OpenStreetMap links are supported.',
    });
    return;
  }

  const direct = extractCoordsFromText(parsed.toString());
  if (direct) {
    res.json({ ...direct, resolvedUrl: parsed.toString() });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MediNear/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    const finalUrl = response.url || parsed.toString();
    let coords = extractCoordsFromText(finalUrl);
    if (!coords) {
      const html = await response.text();
      coords = extractCoordsFromText(html.slice(0, 50000));
    }
    if (!coords) {
      res.status(422).json({
        error: 'Could not extract coordinates from that map link. Try copying the full URL with @lat,lng or paste coordinates directly.',
      });
      return;
    }
    res.json({ ...coords, resolvedUrl: finalUrl });
  } catch {
    res.status(503).json({
      error: 'Could not resolve the shortened map link right now. Please paste coordinates (lat, lng) directly.',
    });
  } finally {
    clearTimeout(timer);
  }
});
