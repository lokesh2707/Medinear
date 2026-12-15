import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, { get: () => (props: Record<string, unknown>) => <View {...props} /> });
});

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const mockInjectJavaScript = jest.fn();
let lastOnMessage: ((e: { nativeEvent: { data: string } }) => void) | null = null;

jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    WebView: React.forwardRef(
      (
        props: { onMessage?: (e: { nativeEvent: { data: string } }) => void },
        ref: React.Ref<{ injectJavaScript: (js: string) => void }>
      ) => {
        lastOnMessage = props.onMessage ?? null;
        React.useImperativeHandle(ref, () => ({
          injectJavaScript: mockInjectJavaScript,
        }));
        return <View testID="leaflet-webview" />;
      }
    ),
  };
});

import {
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  OsmLeafletMap,
} from '../src/features/customer/maps/OsmLeafletMap';

describe('Phase 4 Workstream B — Map Zoom & Controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lastOnMessage = null;
  });

  it('executes zoom in, zoom out, recenter, reset zoom, and current location controls via bridge', async () => {
    const onRequestCurrentLocation = jest.fn();
    await render(
      <OsmLeafletMap
        center={{ lat: 17.493084, lng: 78.405441 }}
        pharmacies={[]}
        onRequestCurrentLocation={onRequestCurrentLocation}
      />
    );

    await act(async () => {
      lastOnMessage?.({ nativeEvent: { data: JSON.stringify({ type: 'mapReady', zoom: 14 }) } });
    });

    await fireEvent.press(screen.getByLabelText('Zoom in'));
    expect(mockInjectJavaScript).toHaveBeenCalledWith('window.zoomIn && window.zoomIn(); true;');

    await fireEvent.press(screen.getByLabelText('Zoom out'));
    expect(mockInjectJavaScript).toHaveBeenCalledWith('window.zoomOut && window.zoomOut(); true;');

    await fireEvent.press(screen.getByLabelText('Recenter selected location'));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      'window.recenterTo && window.recenterTo(17.493084, 78.405441); true;'
    );

    await fireEvent.press(screen.getByLabelText('Reset zoom'));
    expect(mockInjectJavaScript).toHaveBeenCalledWith(
      'window.resetZoom && window.resetZoom(17.493084, 78.405441); true;'
    );

    await fireEvent.press(screen.getByLabelText('Use current location'));
    expect(onRequestCurrentLocation).toHaveBeenCalledTimes(1);
  });

  it('enforces minimum and maximum zoom bounds from bridge events', async () => {
    await render(<OsmLeafletMap center={{ lat: 17.449005, lng: 78.383138 }} />);

    await act(async () => {
      lastOnMessage?.({
        nativeEvent: { data: JSON.stringify({ type: 'mapReady', zoom: MAP_MAX_ZOOM }) },
      });
    });
    expect(screen.getByLabelText('Zoom in').props.accessibilityState?.disabled).toBe(true);

    await act(async () => {
      lastOnMessage?.({
        nativeEvent: { data: JSON.stringify({ type: 'zoomChanged', zoom: MAP_MIN_ZOOM }) },
      });
    });
    expect(screen.getByLabelText('Zoom out').props.accessibilityState?.disabled).toBe(true);
  });
});
