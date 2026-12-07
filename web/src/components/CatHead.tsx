// A category's heading: its colour square and its name (the user's own words).
import type { CategoryWithSlot } from '../data';
import { CatDot } from './CatDot';

export function CatHead({ cat }: { cat: CategoryWithSlot }) {
  return (
    <div className="cathead">
      <CatDot />
      <h2 data-user-text>{cat.label}</h2>
    </div>
  );
}
