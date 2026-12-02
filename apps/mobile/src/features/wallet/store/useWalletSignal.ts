import { create } from 'zustand';

/** Raised when the server says the wallet changed (an admin decided about a transfer): the screens read it again. */
export const useWalletSignal = create<{ version: number; changed: () => void }>((set) => ({
  version: 0,
  changed: () => set((s) => ({ version: s.version + 1 })),
}));
