import React, { useEffect } from 'react';
import { Pressable } from 'react-native';
import { useAuth } from '../store/auth.store';
import { StatusBanner } from './StatusBanner';

export function LogoutNotice() {
  const { sessionNotice, clearSessionNotice } = useAuth();

  useEffect(() => {
    if (!sessionNotice) return;
    const timer = setTimeout(() => {
      clearSessionNotice?.();
    }, 4000);
    return () => clearTimeout(timer);
  }, [sessionNotice, clearSessionNotice]);

  if (!sessionNotice) return null;

  return (
    <Pressable onPress={() => clearSessionNotice?.()} accessibilityRole="button">
      <StatusBanner variant="success" message={sessionNotice} />
    </Pressable>
  );
}
