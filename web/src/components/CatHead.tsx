// A category's heading: its colour square and its name (the user's own words), with anything a view adds after it
// (the Log tab's "3 / 5 done").
import type { ReactNode } from 'react';
import type { CategoryWithSlot } from '../data';
import { CatDot } from './CatDot';

export function CatHead({ cat, children }: { cat: CategoryWithSlot; children?: ReactNode }) {
  return (
    <div className="cathead">
      <CatDot />
      <h2 data-user-text={cat.own || undefined}>{cat.label}</h2>
      {children}
    </div>
  );
}
