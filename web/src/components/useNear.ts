// True once an element is close to being seen, and from then on: a long list draws its heavy part only where someone
// is about to read it. Where the browser can't say (the tests' page), everything is near.
import { useEffect, useState, type RefCallback } from 'react';

const waiting = new WeakMap<Element, () => void>();
let watcher: IntersectionObserver | null = null;

/** One observer for every element: 200 rows ask the browser one question, not 200. */
function watch(el: Element, seen: () => void): () => void {
  watcher ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) waiting.get(e.target)?.();
    },
    { rootMargin: '600px 0px' },
  );
  waiting.set(el, seen);
  watcher.observe(el);
  return () => {
    waiting.delete(el);
    watcher?.unobserve(el);
  };
}

export function useNear<T extends Element>(): [RefCallback<T>, boolean] {
  const [el, setEl] = useState<T | null>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => (el && !near ? watch(el, () => setNear(true)) : undefined), [el, near]);
  return [setEl, near];
}
