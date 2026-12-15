import React from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme/colors';

export function MediNearLogo({ size = 36 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Rect x={2} y={2} width={60} height={60} rx={14} fill={colors.primary} />
        <Path
          d="M32 12C22.611 12 15 19.611 15 29C15 40.9 28.9 51.1 30.8 52.4C31.5 52.9 32.5 52.9 33.2 52.4C35.1 51.1 49 40.9 49 29C49 19.611 41.389 12 32 12Z"
          fill={colors.white}
        />
        <Rect x={29} y={20} width={6} height={18} rx={2} fill={colors.primary} />
        <Rect x={23} y={26} width={18} height={6} rx={2} fill={colors.primary} />
      </Svg>
    </View>
  );
}
