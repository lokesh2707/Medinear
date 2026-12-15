import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../store/auth.store';
import type { PharmacyBranch } from '../../../types/auth.types';

interface PharmacyBranchContextValue {
  branches: PharmacyBranch[];
  selectedBranchId: string | null;
  activeBranch: PharmacyBranch | null;
  selectBranch: (branchId: string) => boolean;
}

const PharmacyBranchContext = createContext<PharmacyBranchContextValue | null>(null);

export function PharmacyBranchProvider({ children }: { children: React.ReactNode }) {
  const { pharmacies } = useAuth();
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(
    pharmacies[0]?.id ?? null
  );

  useEffect(() => {
    if (pharmacies.length === 0) {
      setSelectedBranchId(null);
      return;
    }
    const stillOwned = pharmacies.some((b) => b.id === selectedBranchId);
    if (!stillOwned) {
      setSelectedBranchId(pharmacies[0].id);
    }
  }, [pharmacies, selectedBranchId]);

  const selectBranch = useCallback(
    (branchId: string): boolean => {
      const owned = pharmacies.some((b) => b.id === branchId);
      if (!owned) return false;
      setSelectedBranchId(branchId);
      return true;
    },
    [pharmacies]
  );

  const activeBranch = useMemo(
    () => pharmacies.find((b) => b.id === selectedBranchId) ?? pharmacies[0] ?? null,
    [pharmacies, selectedBranchId]
  );

  const value = useMemo<PharmacyBranchContextValue>(
    () => ({
      branches: pharmacies,
      selectedBranchId: activeBranch?.id ?? null,
      activeBranch,
      selectBranch,
    }),
    [pharmacies, activeBranch, selectBranch]
  );

  return (
    <PharmacyBranchContext.Provider value={value}>
      {children}
    </PharmacyBranchContext.Provider>
  );
}

export function usePharmacyBranch(): PharmacyBranchContextValue {
  const ctx = useContext(PharmacyBranchContext);
  if (!ctx) {
    throw new Error('usePharmacyBranch must be used within PharmacyBranchProvider');
  }
  return ctx;
}
