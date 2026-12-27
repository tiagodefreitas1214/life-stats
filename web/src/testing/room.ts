// The room a drawing has in its card (charts/useRoom.ts), which jsdom never measures: here a test says how large it is.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

let tell: ((entries: { target: Element; contentRect: { width: number; height: number } }[]) => void) | null = null;

/** Before each test: a place can be measured. The page makes one observer and keeps it. */
export function fakeRoom() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: typeof tell) {
        tell = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}

/** The browser has laid the page out, and this place is so large. */
export const measured = (place: Element, room: { width: number; height: number }) =>
  act(() => tell!([{ target: place, contentRect: room }]));
