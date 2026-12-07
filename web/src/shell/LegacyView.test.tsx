// @vitest-environment jsdom
// A section that an old view module still draws into: React sets its markup once and never touches what is inside.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { LegacyView } from './LegacyView';

afterEach(cleanup);

const MARKUP = '<div id="records-list"></div>';

test('the section is the tab panel of its tab, with its markup inside', () => {
  render(<LegacyView view="records" markup={MARKUP} hidden={false} />);
  const panel = screen.getByRole('tabpanel');
  expect(panel.id).toBe('view-records');
  expect(panel.getAttribute('aria-labelledby')).toBe('tab-records');
  expect(panel.querySelector('#records-list')).not.toBeNull();
});

test('what the old module draws stays when React hides and shows the section again', () => {
  const { rerender, container } = render(<LegacyView view="records" markup={MARKUP} hidden={false} />);
  const list = container.querySelector('#records-list');
  list?.append(Object.assign(document.createElement('p'), { textContent: 'Best week: 7 days' }));

  rerender(<LegacyView view="records" markup={MARKUP} hidden={true} />);
  const panel = container.querySelector('section');
  expect(panel?.hidden).toBe(true);
  rerender(<LegacyView view="records" markup={MARKUP} hidden={false} />);
  expect(panel?.hidden).toBe(false);
  expect(container.querySelector('#records-list')).toBe(list);
  expect(list?.textContent).toBe('Best week: 7 days');
});
