import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { MediNearLogo } from './MediNearLogo';

const SPLASH_BG = '#0F766E';

export function SplashScreenView() {
  const opacity = useRef(new Animated.Value(0.85)).current;
  const scale = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 7,
        tension: 65,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, scale]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Animated.View style={[styles.brandBlock, { opacity, transform: [{ scale }] }]}>
        <View style={styles.logoFrame}>
          <MediNearLogo size={64} />
        </View>
        <Text style={styles.title}>MediNear</Text>
        <Text style={styles.tagline}>Verified Pharmacy Stock & QR Pickup</Text>
      </Animated.View>

      <View style={styles.footer}>
        <ActivityIndicator size="small" color="#CCFBF1" />
        <Text style={styles.footerText}>Preparing nearby pharmacies…</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SPLASH_BG,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  brandBlock: {
    alignItems: 'center',
  },
  logoFrame: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 20,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
    color: '#CCFBF1',
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#CCFBF1',
  },
});
