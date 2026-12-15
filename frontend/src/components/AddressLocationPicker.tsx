import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import type L from 'leaflet';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { GeocodeCandidate, GeocodePrecision, StructuredAddressFields } from '../types';
import {
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  MapResizeController,
  MapViewportController,
  MapZoomToolbar,
  createAddressPinDivIcon,
  isValidCoordinate,
} from './LeafletMapCore';

export interface ConfirmedLocationValue {
  lat: number | null;
  lng: number | null;
  resolved_address: string;
  confirmed: boolean;
  precision?: GeocodePrecision | 'gps';
}

interface AddressLocationPickerProps {
  roleContext: 'customer' | 'pharmacy';
  addressFields: StructuredAddressFields;
  onAddressFieldsChange: (next: StructuredAddressFields) => void;
  location: ConfirmedLocationValue;
  onLocationChange: (next: ConfirmedLocationValue) => void;
  allowBrowserGeolocation?: boolean;
  required?: boolean;
  title?: string;
  subtitle?: string;
}

function ClickToPlaceMarker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

const PRECISION_LABELS: Record<GeocodePrecision | 'gps', string> = {
  exact: 'Exact Building / Premise',
  street: 'Street Level',
  area: 'Area / Locality Level',
  city: 'City Level (Approximate)',
  region: 'Region Level (Approximate)',
  gps: 'Device GPS Location',
};

function parseMapUrlOrCoords(raw: string): {
  coords: { lat: number; lng: number } | null;
  isShortLink: boolean;
} {
  const input = raw.trim();
  if (!input) return { coords: null, isShortLink: false };

  if (/https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|bit\.ly)\//i.test(input)) {
    return { coords: null, isShortLink: true };
  }

  const patterns: RegExp[] = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/, // Google Maps @lat,lng
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // Google Maps !3dlat!4dlng
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/, // ?q=lat,lng
    /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/, // OSM #map=z/lat/lng
    /[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/, // OSM ?mlat=lat&mlon=lng
    /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/, // Direct "lat, lng"
  ];

  for (const regex of patterns) {
    const match = input.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (isValidCoordinate(lat, lng)) {
        return { coords: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }, isShortLink: false };
      }
    }
  }

  return { coords: null, isShortLink: false };
}

export function AddressLocationPicker({
  roleContext,
  addressFields,
  onAddressFieldsChange,
  location,
  onLocationChange,
  allowBrowserGeolocation = false,
  required = false,
  title,
  subtitle,
}: AddressLocationPickerProps) {
  const [searching, setSearching] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [locatingDevice, setLocatingDevice] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([]);
  const [selectedCandidateIndex, setSelectedCandidateIndex] = useState<number>(0);
  const [pinPosition, setPinPosition] = useState<[number, number] | null>(() =>
    isValidCoordinate(location.lat, location.lng)
      ? [location.lat as number, location.lng as number]
      : null
  );
  const [pinPrecision, setPinPrecision] = useState<GeocodePrecision | 'gps' | undefined>(
    location.precision
  );
  const [resolvedPreview, setResolvedPreview] = useState<string>(location.resolved_address || '');
  const [mapZoom, setMapZoom] = useState<number>(15);
  const [mapLinkInput, setMapLinkInput] = useState<string>('');
  const markerRef = useRef<L.Marker | null>(null);

  // Sync external location changes (e.g. switching branch in Pharmacy Portal)
  useEffect(() => {
    if (isValidCoordinate(location.lat, location.lng)) {
      setPinPosition([location.lat as number, location.lng as number]);
      setResolvedPreview(location.resolved_address || '');
      setPinPrecision(location.precision);
    } else if (!location.confirmed && location.lat === null && location.lng === null) {
      setPinPosition(null);
      setResolvedPreview('');
    }
  }, [location.lat, location.lng, location.resolved_address, location.confirmed, location.precision]);

  const pinIcon = useMemo(
    () => createAddressPinDivIcon(location.confirmed),
    [location.confirmed]
  );

  const updateField = (key: keyof StructuredAddressFields, val: string) => {
    onAddressFieldsChange({ ...addressFields, [key]: val });
    // Editing address invalidates previous confirmation until re-verified
    if (location.confirmed) {
      onLocationChange({
        ...location,
        confirmed: false,
      });
    }
  };

  const applyCandidate = (candidate: GeocodeCandidate, index: number) => {
    setSelectedCandidateIndex(index);
    setPinPosition([candidate.lat, candidate.lng]);
    setResolvedPreview(candidate.displayName);
    setPinPrecision(candidate.precision);
    setMapZoom(
      candidate.precision === 'exact'
        ? 17
        : candidate.precision === 'street'
        ? 16
        : candidate.precision === 'area'
        ? 14
        : 12
    );
    setError('');
    setStatusNote(
      candidate.isCityOrBroader
        ? roleContext === 'pharmacy'
          ? 'Matched at city/region level only. Please add street/area details or drag the marker onto your pharmacy storefront before confirming.'
          : 'Matched at city/region level. You can drag the marker to refine your exact area, then confirm.'
        : 'Address located. Verify or drag the map pin if needed, then click Confirm Location.'
    );
    onLocationChange({
      lat: candidate.lat,
      lng: candidate.lng,
      resolved_address: candidate.displayName,
      confirmed: false,
      precision: candidate.precision,
    });
  };

  const handleLocateAddress = async () => {
    setError('');
    setStatusNote('');
    setCandidates([]);

    const hasAnyInput = Object.values(addressFields).some((v) => v.trim().length > 0);
    if (!hasAnyInput) {
      setError('Enter your address details (street, area, city, state, PIN code, or country) first.');
      return;
    }

    setSearching(true);
    try {
      const res = await apiRequest('/api/geocode/search', {
        method: 'POST',
        body: JSON.stringify({
          street: addressFields.street,
          area: addressFields.area,
          city: addressFields.city,
          state: addressFields.state,
          pin_code: addressFields.pin_code,
          country: addressFields.country,
        }),
      });

      let list: GeocodeCandidate[] = Array.isArray(res.results) ? res.results : [];
      let usedAreaFallback = false;

      // Fallback: if full street landmark wasn't found, retry with Area + City + PIN Code
      if (
        list.length === 0 &&
        addressFields.street.trim().length > 0 &&
        (addressFields.area.trim().length > 0 ||
          addressFields.city.trim().length > 0 ||
          addressFields.pin_code.trim().length > 0)
      ) {
        const fallbackRes = await apiRequest('/api/geocode/search', {
          method: 'POST',
          body: JSON.stringify({
            area: addressFields.area,
            city: addressFields.city,
            state: addressFields.state,
            pin_code: addressFields.pin_code,
            country: addressFields.country,
          }),
        });
        list = Array.isArray(fallbackRes.results) ? fallbackRes.results : [];
        usedAreaFallback = list.length > 0;
      }

      if (list.length === 0) {
        setError(
          'No matching location found. Try pasting a Map URL / coordinates below, or refine your area and city.'
        );
        return;
      }

      setCandidates(list);
      applyCandidate(list[0], 0);
      if (usedAreaFallback) {
        setStatusNote(
          'Exact street landmark was not found, so we centered on your area/PIN. Drag the pin onto your exact spot, then click Confirm Location.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not locate this address. Please refine the address and try again.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleApplyMapLink = async () => {
    setError('');
    setStatusNote('');
    setCandidates([]);

    const { coords, isShortLink } = parseMapUrlOrCoords(mapLinkInput);
    if (isShortLink) {
      setStatusNote('Resolving shortened map link...');
      setReversing(true);
      try {
        const res = await apiRequest('/api/geocode/resolve-link', {
          method: 'POST',
          body: JSON.stringify({ url: mapLinkInput.trim() }),
        });
        if (isValidCoordinate(res.lat, res.lng)) {
          setMapZoom(17);
          await handleManualPinMove(res.lat, res.lng);
          setStatusNote(
            'Coordinates resolved from map link. Verify the pin on OpenStreetMap, then click Confirm Location.'
          );
          return;
        }
        setError('Could not extract coordinates from that shortened map link.');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not resolve that shortened map link. Try pasting coordinates directly.'
        );
      } finally {
        setReversing(false);
      }
      return;
    }
    if (!coords) {
      setError(
        'Could not find valid coordinates. Paste a Google Maps / OpenStreetMap URL or coordinates like 17.4849, 78.4138.'
      );
      return;
    }

    setMapZoom(17);
    await handleManualPinMove(coords.lat, coords.lng);
    setStatusNote('Coordinates loaded from map link. Verify the pin on OpenStreetMap, then click Confirm Location.');
  };

  const handleManualPinMove = async (nextLat: number, nextLng: number) => {
    if (!isValidCoordinate(nextLat, nextLng)) return;
    setPinPosition([nextLat, nextLng]);
    setError('');
    setStatusNote('Marker adjusted. Resolving updated address...');
    setReversing(true);
    onLocationChange({
      lat: nextLat,
      lng: nextLng,
      resolved_address: resolvedPreview,
      confirmed: false,
      precision: 'exact',
    });

    try {
      const res = await apiRequest('/api/geocode/reverse', {
        method: 'POST',
        body: JSON.stringify({ lat: nextLat, lng: nextLng }),
      });
      const nextDisplay = res.displayName || `${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`;
      setResolvedPreview(nextDisplay);
      setPinPrecision(res.precision || 'exact');
      setStatusNote('Marker position updated. Click Confirm Location to save these coordinates.');
      onLocationChange({
        lat: nextLat,
        lng: nextLng,
        resolved_address: nextDisplay,
        confirmed: false,
        precision: res.precision || 'exact',
      });
    } catch {
      const fallbackText = resolvedPreview || `Pinned location (${nextLat.toFixed(5)}, ${nextLng.toFixed(5)})`;
      setResolvedPreview(fallbackText);
      setPinPrecision('exact');
      setStatusNote('Marker position updated. Click Confirm Location to save these coordinates.');
      onLocationChange({
        lat: nextLat,
        lng: nextLng,
        resolved_address: fallbackText,
        confirmed: false,
        precision: 'exact',
      });
    } finally {
      setReversing(false);
    }
  };

  const handleUseBrowserLocation = () => {
    setError('');
    setStatusNote('');

    if (!navigator.geolocation) {
      setError('Browser geolocation is not supported on this device. Please use Locate Address instead.');
      return;
    }

    setLocatingDevice(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPinPosition([lat, lng]);
        setMapZoom(16);
        setCandidates([]);
        setPinPrecision('gps');

        try {
          const res = await apiRequest('/api/geocode/reverse', {
            method: 'POST',
            body: JSON.stringify({ lat, lng }),
          });
          const parts = res.addressParts || {};
          onAddressFieldsChange({
            street: addressFields.street || parts.street || '',
            area: addressFields.area || parts.area || '',
            city: addressFields.city || parts.city || '',
            state: addressFields.state || parts.state || '',
            pin_code: addressFields.pin_code || parts.pinCode || '',
            country: addressFields.country || parts.country || '',
          });
          setResolvedPreview(res.displayName || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
          setStatusNote('Current location detected. Verify the marker and click Confirm Location.');
          onLocationChange({
            lat,
            lng,
            resolved_address: res.displayName || '',
            confirmed: false,
            precision: 'gps',
          });
        } catch {
          const label = `Device GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
          setResolvedPreview(label);
          setStatusNote('Current coordinates detected. Verify the marker and click Confirm Location.');
          onLocationChange({
            lat,
            lng,
            resolved_address: label,
            confirmed: false,
            precision: 'gps',
          });
        } finally {
          setLocatingDevice(false);
        }
      },
      (geoErr) => {
        setLocatingDevice(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            'Location permission was denied. Enter your address fields above and click Locate Address instead.'
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setError('Location lookup timed out. Please try again or use Locate Address.');
        } else {
          setError('Unable to read your device location. Please enter your address and click Locate Address.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleConfirmLocation = () => {
    if (!pinPosition || !isValidCoordinate(pinPosition[0], pinPosition[1])) {
      setError('Locate your address on the map first before confirming.');
      return;
    }
    setError('');
    setStatusNote('');
    onLocationChange({
      lat: pinPosition[0],
      lng: pinPosition[1],
      resolved_address: resolvedPreview,
      confirmed: true,
      precision: pinPrecision,
    });
  };

  const isCityWarning = pinPrecision === 'city' || pinPrecision === 'region';

  return (
    <div className="space-y-4 border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-900">
            {title || (roleContext === 'pharmacy' ? 'Pharmacy Address & Map Verification' : 'Address & Location Verification')}
            {required && <span className="text-red-600 ml-1">*</span>}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {subtitle ||
              'Enter your address details, click Locate Address to place the map pin automatically, adjust if needed, and confirm.'}
          </p>
        </div>

        {location.confirmed && pinPosition && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-4 h-4" />
            Location Confirmed
          </span>
        )}
      </div>

      {/* Structured Address Fields (Zero Manual Lat/Lng Inputs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Street Address {required && <span className="text-red-600">*</span>}
          </label>
          <input
            type="text"
            required={required}
            value={addressFields.street}
            onChange={(e) => updateField('street', e.target.value)}
            placeholder="e.g. Plot 14, Main Road, Opposite Metro Pillar 780"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Area / Locality {required && <span className="text-red-600">*</span>}
          </label>
          <input
            type="text"
            required={required}
            value={addressFields.area}
            onChange={(e) => updateField('area', e.target.value)}
            placeholder="e.g. Kukatpally"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            City {required && <span className="text-red-600">*</span>}
          </label>
          <input
            type="text"
            required={required}
            value={addressFields.city}
            onChange={(e) => updateField('city', e.target.value)}
            placeholder="e.g. Hyderabad"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
          <input
            type="text"
            value={addressFields.state}
            onChange={(e) => updateField('state', e.target.value)}
            placeholder="e.g. Telangana"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">PIN Code</label>
            <input
              type="text"
              value={addressFields.pin_code}
              onChange={(e) => updateField('pin_code', e.target.value)}
              placeholder="e.g. 500072"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
            <input
              type="text"
              value={addressFields.country}
              onChange={(e) => updateField('country', e.target.value)}
              placeholder="e.g. India"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>
      </div>

      {/* Explicit Geocoding & Browser Location Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={searching || locatingDevice}
          onClick={() => void handleLocateAddress()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-teal-700 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          {searching ? 'Locating Address...' : 'Locate Address'}
        </button>

        {allowBrowserGeolocation && (
          <button
            type="button"
            disabled={searching || locatingDevice}
            onClick={handleUseBrowserLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {locatingDevice ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-teal-600" />
            )}
            Use My Location
          </button>
        )}
      </div>

      {/* Optional Paste Map Link / Coordinates fallback */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5">
        <label
          htmlFor={`map-link-${roleContext}`}
          className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600"
        >
          <Link2 className="w-3.5 h-3.5 text-teal-600" />
          <span>Or paste a Google Maps / OpenStreetMap link or coordinates (lat, lng)</span>
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id={`map-link-${roleContext}`}
            type="text"
            value={mapLinkInput}
            onChange={(e) => setMapLinkInput(e.target.value)}
            placeholder="e.g. https://maps.google.com/?q=17.4849,78.4138 or 17.4849, 78.4138"
            className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <button
            type="button"
            disabled={!mapLinkInput.trim() || reversing}
            onClick={() => void handleApplyMapLink()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            Pin from Link
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div
          role="alert"
          className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Multiple Candidate Disambiguation List */}
      {candidates.length > 1 && (
        <div className="space-y-1.5 bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-xs font-semibold text-slate-800">
            Multiple matching locations found — select the exact match:
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {candidates.map((cand, idx) => {
              const active = idx === selectedCandidateIndex;
              return (
                <button
                  key={`${cand.lat}-${cand.lng}-${idx}`}
                  type="button"
                  onClick={() => applyCandidate(cand, idx)}
                  className={`w-full text-left px-3 py-2 rounded-md border text-xs transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-50/50 text-slate-900'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700 bg-white'
                  }`}
                >
                  <div className="font-medium leading-snug">{cand.displayName}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                    {PRECISION_LABELS[cand.precision]} · {cand.lat.toFixed(5)}, {cand.lng.toFixed(5)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Leaflet Verification Map */}
      {pinPosition && isValidCoordinate(pinPosition[0], pinPosition[1]) && (
        <div className="space-y-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="h-[240px] w-full relative">
            <MapContainer
              center={pinPosition}
              zoom={mapZoom}
              minZoom={3}
              maxZoom={19}
              zoomSnap={0.5}
              zoomDelta={1}
              wheelPxPerZoomLevel={75}
              doubleClickZoom
              scrollWheelZoom
              zoomControl={false}
              className="w-full h-full"
            >
              <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
              <MapResizeController />
              <MapZoomToolbar minZoom={3} maxZoom={19} streetZoom={17} />
              <MapViewportController center={pinPosition} zoom={mapZoom} />
              <ClickToPlaceMarker onPick={(lat, lng) => void handleManualPinMove(lat, lng)} />
              <Marker
                position={pinPosition}
                icon={pinIcon}
                draggable
                ref={markerRef}
                eventHandlers={{
                  dragend() {
                    const marker = markerRef.current;
                    if (!marker) return;
                    const pos = marker.getLatLng();
                    void handleManualPinMove(
                      Number(pos.lat.toFixed(6)),
                      Number(pos.lng.toFixed(6))
                    );
                  },
                }}
              >
                <Popup>
                  <div className="text-xs text-slate-800 space-y-1 max-w-[220px]">
                    <div className="font-semibold text-slate-900">
                      {location.confirmed ? 'Confirmed Location' : 'Drag marker or click map to adjust'}
                    </div>
                    <div className="text-slate-600 leading-snug">{resolvedPreview}</div>
                  </div>
                </Popup>
              </Marker>
            </MapContainer>
          </div>

          <div className="px-4 pb-4 space-y-3">
            {isCityWarning && !location.confirmed && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {roleContext === 'pharmacy'
                    ? 'This lookup resolved at the city/region level, not an exact street address. Drag the pin onto your storefront or add street details before confirming.'
                    : 'Resolved at city/region level. Drag the pin or click on the map to narrow down your exact neighborhood.'}
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span className="truncate">{resolvedPreview || 'Resolved map location'}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {pinPrecision ? PRECISION_LABELS[pinPrecision] : 'Located'} · Lat{' '}
                  {pinPosition[0].toFixed(5)}, Lng {pinPosition[1].toFixed(5)}
                  {reversing && ' · Updating address...'}
                </div>
                {statusNote && !isCityWarning && (
                  <div className="text-xs text-slate-600 pt-0.5">{statusNote}</div>
                )}
              </div>

              <button
                type="button"
                disabled={reversing}
                onClick={handleConfirmLocation}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  location.confirmed
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {location.confirmed ? 'Location Confirmed' : 'Confirm Location'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
