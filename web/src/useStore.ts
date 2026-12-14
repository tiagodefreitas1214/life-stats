// How a React view reads the store (data.ts): it draws again after every change, whoever made it (another view, a
// save, a reload).
import { useSyncExternalStore } from 'react';
import { storeVersion, subscribe } from './data';

/** Draw this component again whenever the store changes. Returns the store's version. */
export const useStore = (): number => useSyncExternalStore(subscribe, storeVersion);
