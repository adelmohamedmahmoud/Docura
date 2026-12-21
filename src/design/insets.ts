import React, { createContext, useContext } from 'react';

export type Insets = { top: number; bottom: number };

/**
 * The real app feeds live safe-area values in from `SafeAreaProvider` (native only).
 * The preview harness supplies a realistic iPhone-class inset so screenshots match.
 */
const InsetsContext = createContext<Insets>({ top: 54, bottom: 30 });

export const InsetsProvider = InsetsContext.Provider;
export const useInsets = () => useContext(InsetsContext);
