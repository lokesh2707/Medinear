import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import markerIcon2xUrl from 'leaflet/dist/images/marker-icon-2x.png';
import markerIconUrl from 'leaflet/dist/images/marker-icon.png';
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png';

// Configure Leaflet default marker asset URLs for Vite bundling
let leafletIconsConfigured = false;
export function ensureLeafletDefaultIcons(): void {
  if (leafletIconsConfigured) return;
  delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2xUrl,
    iconUrl: markerIconUrl,
    shadowUrl: markerShadowUrl,
  });
  leafletIconsConfigured = true;
}

ensureLeafletDefaultIcons();

export const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createPharmacyDivIcon(
  shortName: string,
  metricLabel: string,
  variant: 'selected' | 'fresh' | 'aging'
): L.DivIcon {
  const safeName = escapeHtml(shortName.slice(0, 18));
  const safeMetric = escapeHtml(metricLabel.slice(0, 12));

  const bg =
    variant === 'selected'
      ? '#0F172A'
      : '#FFFFFF';
  const text =
    variant === 'selected'
      ? '#FFFFFF'
      : '#0F172A';
  const border =
    variant === 'selected'
      ? '#0F172A'
      : variant === 'fresh'
      ? '#0D9488'
      : '#D97706';

  return L.divIcon({
    className: 'medinear-div-icon',
    html: `<div style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:8px;background:${bg};color:${text};border:1.5px solid ${border};box-shadow:0 4px 12px rgba(15,23,42,0.16);font-size:12px;font-weight:600;white-space:nowrap;transform:translate(-50%,-100%);">
      <span>${safeName}</span>
      <span style="font-family:'IBM Plex Mono',monospace;font-size:11px;opacity:0.82;font-variant-numeric:tabular-nums;">${safeMetric}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -34],
  });
}

export function createUserLocationDivIcon(): L.DivIcon {
  return L.divIcon({
    className: 'medinear-div-icon',
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(13,148,136,0.28),0 2px 6px rgba(15,23,42,0.35);transform:translate(-50%,-50%);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -12],
  });
}

export function createAddressPinDivIcon(confirmed: boolean): L.DivIcon {
  const fill = confirmed ? '#0D9488' : '#0F172A';
  return L.divIcon({
    className: 'medinear-div-icon',
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" style="filter:drop-shadow(0 3px 5px rgba(15,23,42,0.3));transform:translate(-16px,-38px);">
      <path d="M16 1C7.716 1 1 7.716 1 16c0 10.2 13.1 21.7 14.3 22.7a1.1 1.1 0 0 0 1.4 0C17.9 37.7 31 26.2 31 16 31 7.716 24.284 1 16 1z" fill="${fill}" stroke="#FFFFFF" stroke-width="2"/>
      <circle cx="16" cy="15.5" r="5" fill="#FFFFFF"/>
    </svg>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -38],
  });
}

/**
 * Keeps Leaflet map canvas cleanly sized across tab switches, route navigation,
 * and responsive desktop/mobile viewport changes.
 */
export function MapResizeController() {
  const map = useMap();

  useEffect(() => {
    const refresh = () => {
      map.invalidateSize({ animate: false });
    };

    const rafId = window.requestAnimationFrame(refresh);
    const timerId = window.setTimeout(refresh, 180);

    const container = map.getContainer();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        refresh();
      });
      observer.observe(container);
    }

    window.addEventListener('resize', refresh);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', refresh);
      observer?.disconnect();
    };
  }, [map]);

  return null;
}

/**
 * Smoothly updates map center and zoom when explicit coordinates change.
 */
export function MapViewportController({
  center,
  zoom,
}: {
  center: [number, number] | null;
  zoom?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!center || !isValidCoordinate(center[0], center[1])) return;
    map.setView(center, zoom ?? map.getZoom(), { animate: true });
  }, [map, center?.[0], center?.[1], zoom]);

  return null;
}

/**
 * Crisp accessible zoom-in / zoom-out / street-level zoom control overlay.
 */
export function MapZoomToolbar({
  minZoom = 3,
  maxZoom = 19,
  streetZoom = 17,
}: {
  minZoom?: number;
  maxZoom?: number;
  streetZoom?: number;
}) {
  const map = useMap();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useEffect(() => {
    if (containerRef.current) {
      L.DomEvent.disableClickPropagation(containerRef.current);
      L.DomEvent.disableScrollPropagation(containerRef.current);
    }
    const syncZoom = () => setZoom(Number(map.getZoom().toFixed(1)));
    syncZoom();
    map.on('zoomend', syncZoom);
    return () => {
      map.off('zoomend', syncZoom);
    };
  }, [map]);

  return (
    <div
      ref={containerRef}
      className="leaflet-top leaflet-right"
      style={{ pointerEvents: 'auto', margin: '10px' }}
    >
      <div className="flex flex-col bg-white/95 backdrop-blur border border-slate-200 rounded-xl shadow-md overflow-hidden select-none">
        <button
          type="button"
          onClick={() => map.zoomIn(1)}
          disabled={zoom >= maxZoom}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-9 h-9 flex items-center justify-center text-base font-bold text-slate-800 hover:bg-teal-50 hover:text-[#0f766e] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          +
        </button>
        <div className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-center text-slate-600 bg-slate-50 border-y border-slate-200 tabular-nums">
          {Math.round(zoom)}x
        </div>
        <button
          type="button"
          onClick={() => map.zoomOut(1)}
          disabled={zoom <= minZoom}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-9 h-9 flex items-center justify-center text-base font-bold text-slate-800 hover:bg-teal-50 hover:text-[#0f766e] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => map.setZoom(streetZoom, { animate: true })}
          title={`Zoom to street level (${streetZoom}x)`}
          aria-label="Zoom to street level"
          className="w-9 h-8 border-t border-slate-200 flex items-center justify-center text-[10px] font-semibold text-[#0f766e] hover:bg-teal-50 transition-colors"
        >
          {streetZoom}x
        </button>
      </div>
    </div>
  );
}
