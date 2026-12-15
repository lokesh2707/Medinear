import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  ArrowUpRight,
  Clock,
  Layers,
  LocateFixed,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { HeatmapZone, PharmacySummary } from '../types';
import { formatRelativeTime } from '../lib/api';
import {
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  MapResizeController,
  MapZoomToolbar,
  createPharmacyDivIcon,
  createUserLocationDivIcon,
  isValidCoordinate,
} from './LeafletMapCore';

interface PharmacyMapViewProps {
  pharmacies: PharmacySummary[];
  heatmapZones: HeatmapZone[];
  userLocation: { lat: number; lng: number } | null;
  onUseMyLocation: () => void;
  onSelectPharmacy: (pharmacy: PharmacySummary) => void;
  selectedMedicineName?: string | null;
}

function DiscoveryViewportController({
  validPharmacies,
  userLocation,
  focusTarget,
}: {
  validPharmacies: PharmacySummary[];
  userLocation: { lat: number; lng: number } | null;
  focusTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
}) {
  const map = useMap();
  const lastSignatureRef = useRef<string>('');

  // Explicit focus jump (e.g., clicking a heatmap zone or pharmacy in the sidebar)
  useEffect(() => {
    if (!focusTarget || !isValidCoordinate(focusTarget.lat, focusTarget.lng)) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 14, { duration: 0.6 });
  }, [map, focusTarget?.nonce]);

  // Fit bounds smoothly when user location or pharmacy list changes
  const pointsSignature = useMemo(() => {
    const pSig = validPharmacies.map((p) => `${p.id}:${p.lat}:${p.lng}`).join('|');
    const uSig =
      userLocation && isValidCoordinate(userLocation.lat, userLocation.lng)
        ? `${userLocation.lat.toFixed(4)},${userLocation.lng.toFixed(4)}`
        : 'none';
    return `${uSig}::${pSig}`;
  }, [validPharmacies, userLocation]);

  useEffect(() => {
    if (pointsSignature === lastSignatureRef.current) return;
    lastSignatureRef.current = pointsSignature;

    const coords: Array<[number, number]> = [];
    for (const p of validPharmacies) {
      if (isValidCoordinate(p.lat, p.lng)) {
        coords.push([p.lat as number, p.lng as number]);
      }
    }
    if (userLocation && isValidCoordinate(userLocation.lat, userLocation.lng)) {
      coords.push([userLocation.lat, userLocation.lng]);
    }

    if (coords.length === 0) return;
    if (coords.length === 1) {
      map.setView(coords[0], 14, { animate: true });
      return;
    }

    // If user location is explicitly set and pharmacies span very far regions (>200km), center near user
    if (userLocation && isValidCoordinate(userLocation.lat, userLocation.lng)) {
      const nearby = validPharmacies.filter(
        (p) => p.distance_km !== null && p.distance_km !== undefined && p.distance_km <= 100
      );
      if (nearby.length === 0) {
        map.setView([userLocation.lat, userLocation.lng], 12, { animate: true });
        return;
      }
    }

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 15, animate: true });
  }, [map, pointsSignature, validPharmacies, userLocation]);

  return null;
}

export function PharmacyMapView({
  pharmacies,
  heatmapZones,
  userLocation,
  onUseMyLocation,
  onSelectPharmacy,
  selectedMedicineName,
}: PharmacyMapViewProps) {
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [activeZone, setActiveZone] = useState<HeatmapZone | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const validPharmacies = useMemo(
    () => pharmacies.filter((p) => isValidCoordinate(p.lat, p.lng)),
    [pharmacies]
  );
  const unmappedCount = pharmacies.length - validPharmacies.length;

  const validZones = useMemo(
    () => heatmapZones.filter((z) => isValidCoordinate(z.lat, z.lng)),
    [heatmapZones]
  );

  const initialCenter: [number, number] = useMemo(() => {
    if (userLocation && isValidCoordinate(userLocation.lat, userLocation.lng)) {
      return [userLocation.lat, userLocation.lng];
    }
    if (validPharmacies.length > 0 && isValidCoordinate(validPharmacies[0].lat, validPharmacies[0].lng)) {
      return [validPharmacies[0].lat as number, validPharmacies[0].lng as number];
    }
    return [20.5937, 78.9629]; // Neutral map view when zero markers exist yet
  }, [userLocation, validPharmacies]);

  const userIcon = useMemo(() => createUserLocationDivIcon(), []);

  const formatPharmacyAddress = (p: PharmacySummary) =>
    [p.address, p.area || p.neighborhood, p.city, p.state, p.pin_code]
      .filter(Boolean)
      .join(', ');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Interactive Pharmacy Map &amp; Area Availability Heatmap
          </h3>
          <p className="text-xs text-slate-500">
            {selectedMedicineName
              ? `Showing verified StockProof availability for ${selectedMedicineName} on OpenStreetMap`
              : 'Showing verified partner pharmacies with live StockProof reliability scores and area availability zones'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showHeatmap
                ? 'bg-teal-50 border-teal-300 text-teal-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {showHeatmap ? 'Heatmap Layer On' : 'Show Area Heatmap'}
          </button>
          <button
            type="button"
            onClick={onUseMyLocation}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <LocateFixed className="w-3.5 h-3.5 text-teal-600" />
            Use My Location
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* OpenStreetMap + Leaflet Canvas */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="w-full h-[340px] sm:h-[420px] lg:h-[460px] relative">
            {validPharmacies.length === 0 && !userLocation ? (
              <div className="w-full h-full bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
                <MapPin className="w-8 h-8 text-teal-600 mb-3" />
                <h4 className="text-sm font-semibold text-slate-900">
                  No Mapped Pharmacies Match Current Filters
                </h4>
                <p className="text-xs text-slate-500 max-w-md mt-1">
                  Try clearing the medicine filter, widening the search radius, or clicking Use My Location.
                </p>
              </div>
            ) : (
              <MapContainer
                center={initialCenter}
                zoom={13}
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
                <DiscoveryViewportController
                  validPharmacies={validPharmacies}
                  userLocation={userLocation}
                  focusTarget={focusTarget}
                />

                {/* Area-Wise Availability Heatmap Circles */}
                {showHeatmap &&
                  validZones.map((zone) => {
                    const color =
                      zone.availabilityStatus === 'High'
                        ? '#0D9488'
                        : zone.availabilityStatus === 'Moderate'
                        ? '#0284C7'
                        : zone.availabilityStatus === 'Low'
                        ? '#D97706'
                        : '#DC2626';

                    return (
                      <Circle
                        key={zone.neighborhood}
                        center={[zone.lat, zone.lng]}
                        radius={950}
                        pathOptions={{
                          color,
                          weight: 1.5,
                          opacity: 0.75,
                          fillColor: color,
                          fillOpacity: 0.2,
                        }}
                        eventHandlers={{
                          click: () => setActiveZone(zone),
                        }}
                      />
                    );
                  })}

                {/* Customer Location Marker (when permission granted or saved in profile) */}
                {userLocation && isValidCoordinate(userLocation.lat, userLocation.lng) && (
                  <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon}>
                    <Popup>
                      <div className="text-xs text-slate-900 space-y-0.5">
                        <div className="font-semibold">Your Location</div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                )}

                {/* Verified Pharmacy Markers from Database Coordinates */}
                {validPharmacies.map((p) => {
                  const isSelected = selectedPharmacyId === p.id;
                  const isFresh = p.latest_freshness?.label === 'Fresh';
                  const metricLabel = p.matched_medicine
                    ? `$${p.matched_medicine.price.toFixed(2)}`
                    : `${p.reliability_score}%`;
                  const icon = createPharmacyDivIcon(
                    p.parent_org_name.split(' ')[0],
                    metricLabel,
                    isSelected ? 'selected' : isFresh ? 'fresh' : 'aging'
                  );

                  return (
                    <Marker
                      key={p.id}
                      position={[p.lat!, p.lng!]}
                      icon={icon}
                      eventHandlers={{
                        click: () => setSelectedPharmacyId(p.id),
                      }}
                    >
                      <Popup maxWidth={280}>
                        <div className="space-y-2 text-slate-900 min-w-[220px]">
                          <div>
                            <div className="font-semibold text-sm leading-snug">
                              {p.parent_org_name}
                            </div>
                            <div className="text-xs text-slate-600">{p.branch_name}</div>
                          </div>
                          <div className="text-xs text-slate-600 space-y-1">
                            <div>{formatPharmacyAddress(p)}</div>
                            <div className="font-mono tabular-nums text-[11px] text-slate-700">
                              Reliability {p.reliability_score}/100
                              {p.distance_km !== null && p.distance_km !== undefined
                                ? ` · ${p.distance_km} km`
                                : ''}
                              {' · '}
                              {p.latest_freshness?.label || 'Verified'} (
                              {formatRelativeTime(p.latest_verified_at)})
                            </div>
                            {p.matched_medicine && (
                              <div className="pt-1 border-t border-slate-100 font-medium text-teal-700 font-mono tabular-nums">
                                ${p.matched_medicine.price.toFixed(2)} ·{' '}
                                {p.matched_medicine.available_qty} units unlocked
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectPharmacy(p)}
                            className="w-full py-1.5 px-3 bg-teal-600 text-white text-xs font-medium rounded-md hover:bg-teal-700 transition-colors"
                          >
                            Inspect Stock &amp; Reserve
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-medium text-slate-800">Heatmap Density:</span>
              <span className="text-teal-700 font-medium">High (250+ units)</span>
              <span className="text-sky-700 font-medium">Moderate (80–249)</span>
              <span className="text-amber-700 font-medium">Low (1–79)</span>
              <span className="text-red-700 font-medium">Shortage (0)</span>
            </div>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              {validPharmacies.length} mapped locations
              {unmappedCount > 0 ? ` · ${unmappedCount} without pin` : ''}
            </span>
          </div>
        </div>

        {/* Area-Wise Availability Breakdown Panel */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h4 className="text-sm font-semibold text-slate-900">Area-Wise Availability Index</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Select an area zone to pan the map and inspect StockProof coverage.
              </p>
            </div>

            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {validZones.map((zone) => {
                const isActive = activeZone?.neighborhood === zone.neighborhood;
                const statusColor =
                  zone.availabilityStatus === 'High'
                    ? 'text-teal-700'
                    : zone.availabilityStatus === 'Moderate'
                    ? 'text-sky-700'
                    : zone.availabilityStatus === 'Low'
                    ? 'text-amber-700'
                    : 'text-red-700';

                return (
                  <button
                    key={zone.neighborhood}
                    type="button"
                    onClick={() => {
                      setActiveZone(isActive ? null : zone);
                      if (!isActive) {
                        setFocusTarget({
                          lat: zone.lat,
                          lng: zone.lng,
                          zoom: 14,
                          nonce: Date.now(),
                        });
                      }
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      isActive
                        ? 'border-teal-600 bg-teal-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {zone.neighborhood}
                      </span>
                      <span className={`text-xs font-semibold ${statusColor}`}>
                        {zone.availabilityStatus}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{zone.totalAvailableUnits} units</span>
                      <span aria-hidden="true">·</span>
                      <span>{zone.pharmacyCount} pharmacies</span>
                      <span aria-hidden="true">·</span>
                      <span>{zone.freshCompliancePct}% fresh</span>
                    </div>

                    {isActive && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-1.5">
                        {zone.pharmacies.map((zp) => {
                          const fullPhm = pharmacies.find((p) => p.id === zp.id);
                          return (
                            <div
                              key={zp.id}
                              className="flex items-center justify-between text-xs text-slate-700"
                            >
                              <span className="truncate pr-2">{zp.name}</span>
                              <span className="font-mono tabular-nums shrink-0 text-slate-900">
                                {zp.available} u
                                {fullPhm && (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectPharmacy(fullPhm);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') onSelectPharmacy(fullPhm);
                                    }}
                                    className="inline-flex items-center ml-2 text-teal-700 hover:underline"
                                  >
                                    Open <ArrowUpRight className="w-3 h-3" />
                                  </span>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 mt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              OpenStreetMap + StockProof
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Live synced
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
