import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Link2 } from 'lucide-react-native';
import { extractApiErrorMessage } from '../api/client';
import {
  resolveMapLinkOrCoords,
  type ResolvedMapLocation,
} from '../features/customer/location/mapLinkHelper';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { FormInput } from './FormInput';
import { PrimaryButton } from './PrimaryButton';
import { StatusBanner } from './StatusBanner';

interface MapLinkResolverBoxProps {
  title?: string;
  onResolved: (result: ResolvedMapLocation) => void;
}

export function MapLinkResolverBox({
  title = 'Locate from Google Maps Link',
  onResolved,
}: MapLinkResolverBoxProps) {
  const [mapLink, setMapLink] = useState('');
  const [resolving, setResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleResolve = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setResolving(true);
    try {
      const resolved = await resolveMapLinkOrCoords(mapLink);
      onResolved(resolved);
      setSuccessMsg(
        `Pinned: ${resolved.displayName} (${resolved.lat.toFixed(4)}, ${resolved.lng.toFixed(4)})`
      );
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not resolve that map link.'));
    } finally {
      setResolving(false);
    }
  };

  return (
    <View style={styles.box}>
      <FormInput
        label={title}
        leftIcon={<Link2 size={16} color={colors.textMuted} />}
        placeholder="https://maps.app.goo.gl/... or 17.4849, 78.4138"
        autoCapitalize="none"
        autoCorrect={false}
        value={mapLink}
        onChangeText={setMapLink}
      />
      <PrimaryButton
        title="Pin from Map Link"
        variant="secondary"
        onPress={() => void handleResolve()}
        loading={resolving}
      />
      {errorMsg ? (
        <View style={styles.bannerGap}>
          <StatusBanner variant="error" message={errorMsg} />
        </View>
      ) : null}
      {successMsg ? (
        <Text style={styles.successText} numberOfLines={2}>
          {successMsg}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.raisedSurface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerGap: {
    marginTop: spacing.sm,
  },
  successText: {
    ...typography.caption,
    color: colors.primaryDark,
    marginTop: spacing.sm,
    fontWeight: '600',
  },
});
