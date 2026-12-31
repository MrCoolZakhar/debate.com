'use client';

// What the organiser layout shares with its pages. In its own file since 29 Dec 2026: the webpack production build
// refuses a layout.tsx that exports a function. The types stay in layout.tsx.
import { createContext, useContext } from 'react';
import type { ManageContextType } from './layout';

export const ManageContext = createContext<ManageContextType>({
  conference: null,
  financialsReadOnly: false,
  refreshConference: async () => {},
  refreshConferenceQuiet: async () => {},
  verification: null,
  refreshVerification: async () => {},
  money: null,
  canOpen: () => false,
});

export function useManage() {
  return useContext(ManageContext);
}
