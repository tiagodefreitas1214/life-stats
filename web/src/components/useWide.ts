// How much room the window has, in the two steps the screens are drawn for. One place for the widths, so what a screen
// draws in two columns and what the header holds change together.
import { useSyncExternalStore } from 'react';

/** Null where the browser can't say (a test without it): neither wide nor a phone. */
const mediaHook = (condition: string) => {
  const query = () => (typeof matchMedia === 'function' ? matchMedia(condition) : null);
  const subscribe = (listener: () => void): (() => void) => {
    const media = query();
    media?.addEventListener?.('change', listener);
    return () => media?.removeEventListener?.('change', listener);
  };
  return (): boolean => useSyncExternalStore(subscribe, () => query()?.matches ?? false);
};

/** Room for two columns side by side: a laptop, or a tablet on its side. */
export const useWide = mediaHook('(min-width: 1000px)');
/** Room for two months of the calendar side by side (stats/DatesWindow.tsx). */
export const useTwoMonths = mediaHook('(min-width: 700px)');
/** A phone's width, where the bar is at the bottom (styles/base.css). */
export const usePhone = mediaHook('(max-width: 640px)');
