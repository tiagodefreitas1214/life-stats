// Types the page needs beyond TypeScript's own: what index.html's inline script adds to window, and CSS custom
// properties in React's style objects.
import 'react';

declare global {
  interface Window {
    /** Set by index.html before the first paint: resolves "Match system" and the palette in use onto <html>. */
    applyMode?: () => void;
  }
}

declare module 'react' {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
