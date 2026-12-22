// @vitest-environment jsdom
// One card's error boundary: a card that throws says so in its place while the others draw, and it tries again once
// the data changes (not on every redraw of the same data).
import { render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { setEvents } from '../data';
import { t } from '../i18n';
import { CardBoundary } from './CardBoundary';

let broken = true;

function Card({ name }: { name: string }) {
  if (broken && name === 'bad') throw new Error('a card that cannot be drawn');
  return <p>{name} drawn</p>;
}

const page = () => (
  <>
    <CardBoundary name="stats">
      <Card name="good" />
    </CardBoundary>
    <CardBoundary name="stats">
      <Card name="bad" />
    </CardBoundary>
  </>
);

afterEach(() => {
  vi.restoreAllMocks();
  broken = true;
});

test('the card that throws says so in its place; the one next to it draws', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(page());
  expect(screen.getByText('good drawn')).toBeTruthy();
  const alert = screen.getByRole('alert');
  expect(alert.dataset.boundary).toBe('stats');
  expect(alert.textContent).toBe(t('app.cardFailed'));
  expect(logged).toHaveBeenCalled();
});

test('it tries again once the data changes, and only then', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { rerender } = render(page());
  broken = false;
  rerender(page());
  expect(screen.queryByText('bad drawn')).toBeNull();
  setEvents([]);
  rerender(page());
  expect(screen.getByText('bad drawn')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});
