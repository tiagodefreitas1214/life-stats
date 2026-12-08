// @vitest-environment jsdom
// The section a tab opens: the tab panel of its tab, hidden while another tab is open.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Panel } from './Panel';

afterEach(cleanup);

test('the section is the tab panel of its tab, with its view inside', () => {
  render(
    <Panel view="records" hidden={false}>
      <div id="records-list" />
    </Panel>,
  );
  const panel = screen.getByRole('tabpanel');
  expect(panel.id).toBe('view-records');
  expect(panel.getAttribute('aria-labelledby')).toBe('tab-records');
  expect(panel.querySelector('#records-list')).not.toBeNull();
});

test('a hidden section keeps what is inside it', () => {
  const { rerender, container } = render(
    <Panel view="records" hidden={false}>
      <div id="records-list" />
    </Panel>,
  );
  const list = container.querySelector('#records-list');
  rerender(
    <Panel view="records" hidden={true}>
      <div id="records-list" />
    </Panel>,
  );
  expect(container.querySelector('section')?.hidden).toBe(true);
  expect(container.querySelector('#records-list')).toBe(list);
});
