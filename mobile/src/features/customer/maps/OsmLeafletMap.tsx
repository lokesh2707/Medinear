import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { Crosshair, LocateFixed, Minus, Plus, RotateCcw } from 'lucide-react-native';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';
import { isValidCoordinatePair } from '../location/locationStore';

export const MAP_MIN_ZOOM = 3;
export const MAP_MAX_ZOOM = 19;
export const MAP_DEFAULT_ZOOM = 14;

export interface MapPharmacyMarker {
  id: string;
  name: string;
  lat: number;
  lng: number;
  reliability_score?: number;
  in_stock_skus?: number;
}

interface OsmLeafletMapProps {
  center: { lat: number; lng: number } | null;
  pharmacies?: MapPharmacyMarker[];
  interactivePinSelect?: boolean;
  height?: number;
  defaultZoom?: number;
  locating?: boolean;
  onRequestCurrentLocation?: () => void;
  onSelectPharmacy?: (pharmacyId: string) => void;
  onPinSelect?: (lat: number, lng: number) => void;
}

type BridgeMessage =
  | { type: 'mapReady'; zoom?: number }
  | { type: 'zoomChanged'; zoom: number }
  | { type: 'mapError'; message: string }
  | { type: 'pharmacySelected'; id: string }
  | { type: 'pinSelected'; lat: number; lng: number };

const NativeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

function buildLeafletHtml(
  initialLat: number,
  initialLng: number,
  initialZoom: number,
  interactivePin: boolean
): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #ECEFF4; touch-action: none; }
    .leaflet-control-attribution { font-size: 10px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      function post(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }
      if (typeof L === 'undefined') {
        post({ type: 'mapError', message: 'Leaflet library failed to load.' });
        return;
      }

      var MIN_ZOOM = ${MAP_MIN_ZOOM};
      var MAX_ZOOM = ${MAP_MAX_ZOOM};
      var DEFAULT_ZOOM = ${initialZoom};

      var map = L.map('map', {
        zoomControl: false,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        touchZoom: true,
        doubleClickZoom: true,
        scrollWheelZoom: true,
        dragging: true,
        zoomAnimation: true
      }).setView([${initialLat}, ${initialLng}], DEFAULT_ZOOM);

      var tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      tileLayer.on('tileerror', function() {
        // Keep map interactive even if individual tiles fail
      });

      var userMarker = null;
      var pharmacyLayer = L.layerGroup().addTo(map);
      var lastCenterKey = '';

      function setSelectedMarker(lat, lng) {
        if (userMarker) {
          userMarker.setLatLng([lat, lng]);
        } else {
          userMarker = L.circleMarker([lat, lng], {
            radius: 8,
            color: '#FFFFFF',
            weight: 3,
            fillColor: '#0F766E',
            fillOpacity: 1
          }).addTo(map).bindPopup('Selected Location');
        }
      }

      window.updateMapState = function(center, markers) {
        if (center && typeof center.lat === 'number' && typeof center.lng === 'number') {
          var nextKey = center.lat.toFixed(6) + ',' + center.lng.toFixed(6);
          setSelectedMarker(center.lat, center.lng);
          if (nextKey !== lastCenterKey) {
            lastCenterKey = nextKey;
            map.setView([center.lat, center.lng], map.getZoom(), { animate: true });
          }
        }
        if (Array.isArray(markers)) {
          pharmacyLayer.clearLayers();
          markers.forEach(function(m) {
            if (typeof m.lat !== 'number' || typeof m.lng !== 'number') return;
            var marker = L.marker([m.lat, m.lng]).addTo(pharmacyLayer);
            var label = String(m.name || 'Pharmacy');
            marker.bindPopup('<strong>' + label.replace(/</g, '&lt;') + '</strong>');
            marker.on('click', function() {
              post({ type: 'pharmacySelected', id: String(m.id) });
            });
          });
        }
      };

      window.zoomIn = function() {
        if (map.getZoom() < MAX_ZOOM) map.zoomIn();
      };

      window.zoomOut = function() {
        if (map.getZoom() > MIN_ZOOM) map.zoomOut();
      };

      window.recenterTo = function(lat, lng) {
        if (typeof lat === 'number' && typeof lng === 'number') {
          map.panTo([lat, lng], { animate: true });
        }
      };

      window.resetZoom = function(lat, lng) {
        if (typeof lat === 'number' && typeof lng === 'number') {
          map.setView([lat, lng], DEFAULT_ZOOM, { animate: true });
        } else {
          map.setZoom(DEFAULT_ZOOM, { animate: true });
        }
      };

      map.on('zoomend', function() {
        post({ type: 'zoomChanged', zoom: map.getZoom() });
      });

      if (${interactivePin ? 'true' : 'false'}) {
        map.on('click', function(e) {
          var lat = Number(e.latlng.lat.toFixed(6));
          var lng = Number(e.latlng.lng.toFixed(6));
          lastCenterKey = lat.toFixed(6) + ',' + lng.toFixed(6);
          setSelectedMarker(lat, lng);
          post({ type: 'pinSelected', lat: lat, lng: lng });
        });
      }

      post({ type: 'mapReady', zoom: map.getZoom() });
    })();
  </script>
</body>
</html>`;
}

export function OsmLeafletMap({
  center,
  pharmacies = [],
  interactivePinSelect = false,
  height = 260,
  defaultZoom = MAP_DEFAULT_ZOOM,
  locating = false,
  onRequestCurrentLocation,
  onSelectPharmacy,
  onPinSelect,
}: OsmLeafletMapProps) {
  const webViewRef = useRef<WebView | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(defaultZoom);
  const [reloadKey, setReloadKey] = useState(0);

  const hasValidCenter = Boolean(center && isValidCoordinatePair(center.lat, center.lng));
  const initialLat = hasValidCenter ? center!.lat : 20.5937;
  const initialLng = hasValidCenter ? center!.lng : 78.9629;

  const html = useMemo(
    () => buildLeafletHtml(initialLat, initialLng, defaultZoom, interactivePinSelect),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interactivePinSelect, reloadKey, defaultZoom]
  );

  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    const validMarkers = pharmacies.filter((p) => isValidCoordinatePair(p.lat, p.lng));
    const safeCenter = hasValidCenter ? center : null;
    const js = `window.updateMapState && window.updateMapState(${JSON.stringify(
      safeCenter
    )}, ${JSON.stringify(validMarkers)}); true;`;
    webViewRef.current.injectJavaScript(js);
  }, [mapReady, hasValidCenter, center, pharmacies]);

  const runMapCommand = (js: string) => {
    if (!mapReady || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(`${js}; true;`);
  };

  const handleZoomIn = () => {
    if (currentZoom >= MAP_MAX_ZOOM) return;
    setCurrentZoom((z) => Math.min(MAP_MAX_ZOOM, z + 1));
    runMapCommand('window.zoomIn && window.zoomIn()');
  };

  const handleZoomOut = () => {
    if (currentZoom <= MAP_MIN_ZOOM) return;
    setCurrentZoom((z) => Math.max(MAP_MIN_ZOOM, z - 1));
    runMapCommand('window.zoomOut && window.zoomOut()');
  };

  const handleRecenter = () => {
    if (!hasValidCenter) return;
    runMapCommand(`window.recenterTo && window.recenterTo(${center!.lat}, ${center!.lng})`);
  };

  const handleResetZoom = () => {
    setCurrentZoom(defaultZoom);
    if (hasValidCenter) {
      runMapCommand(`window.resetZoom && window.resetZoom(${center!.lat}, ${center!.lng})`);
    } else {
      runMapCommand('window.resetZoom && window.resetZoom(null, null)');
    }
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as BridgeMessage;
      if (parsed.type === 'mapReady') {
        setMapReady(true);
        setMapError(null);
        if (typeof parsed.zoom === 'number') setCurrentZoom(parsed.zoom);
      } else if (parsed.type === 'zoomChanged' && typeof parsed.zoom === 'number') {
        setCurrentZoom(parsed.zoom);
      } else if (parsed.type === 'mapError') {
        setMapError(parsed.message || 'Unable to load OpenStreetMap.');
      } else if (parsed.type === 'pharmacySelected' && parsed.id) {
        onSelectPharmacy?.(parsed.id);
      } else if (
        parsed.type === 'pinSelected' &&
        isValidCoordinatePair(parsed.lat, parsed.lng)
      ) {
        onPinSelect?.(parsed.lat, parsed.lng);
      }
    } catch {
      // Ignore malformed bridge messages
    }
  };

  if (mapError) {
    return (
      <View style={[styles.errorBox, { height }]}>
        <Text style={styles.errorTitle}>Map unavailable</Text>
        <Text style={styles.errorCopy}>{mapError}</Text>
        <PrimaryButton
          title="Retry Map"
          variant="outline"
          onPress={() => {
            setMapError(null);
            setMapReady(false);
            setReloadKey((k) => k + 1);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <NativeWebView
        key={reloadKey}
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        onError={() => setMapError('Could not load OpenStreetMap tiles. Check network connection.')}
        javaScriptEnabled
        domStorageEnabled
        style={styles.webview}
      />

      {mapReady ? (
        <View style={styles.controlsOverlay} pointerEvents="box-none">
          <View style={styles.zoomGroup}>
            <Pressable
              onPress={handleZoomIn}
              disabled={currentZoom >= MAP_MAX_ZOOM}
              style={[styles.ctrlBtn, currentZoom >= MAP_MAX_ZOOM && styles.ctrlBtnDisabled]}
              accessibilityLabel="Zoom in"
              hitSlop={4}
            >
              <Plus size={18} color={colors.text} />
            </Pressable>
            <View style={styles.ctrlDivider} />
            <Pressable
              onPress={handleZoomOut}
              disabled={currentZoom <= MAP_MIN_ZOOM}
              style={[styles.ctrlBtn, currentZoom <= MAP_MIN_ZOOM && styles.ctrlBtnDisabled]}
              accessibilityLabel="Zoom out"
              hitSlop={4}
            >
              <Minus size={18} color={colors.text} />
            </Pressable>
            <View style={styles.ctrlDivider} />
            <Pressable
              onPress={handleResetZoom}
              style={styles.ctrlBtn}
              accessibilityLabel="Reset zoom"
              hitSlop={4}
            >
              <RotateCcw size={16} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.locationGroup}>
            {hasValidCenter ? (
              <Pressable
                onPress={handleRecenter}
                style={styles.roundCtrlBtn}
                accessibilityLabel="Recenter selected location"
                hitSlop={4}
              >
                <Crosshair size={18} color={colors.primaryDark} />
              </Pressable>
            ) : null}
            {onRequestCurrentLocation ? (
              <Pressable
                onPress={onRequestCurrentLocation}
                disabled={locating}
                style={styles.roundCtrlBtn}
                accessibilityLabel="Use current location"
                hitSlop={4}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <LocateFixed size={18} color={colors.primaryDark} />
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Loading OpenStreetMap…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.raisedSurface,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  controlsOverlay: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    bottom: spacing.xl,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  zoomGroup: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  ctrlBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnDisabled: {
    opacity: 0.4,
  },
  ctrlDivider: {
    height: 1,
    backgroundColor: colors.hairline,
  },
  locationGroup: {
    gap: spacing.xs,
  },
  roundCtrlBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.raisedSurface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBox: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  errorTitle: {
    ...typography.h3,
    color: colors.text,
  },
  errorCopy: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
