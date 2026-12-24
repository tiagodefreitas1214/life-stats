// @vitest-environment jsdom
// What a section of the bar opens: a tab panel with a name, hidden while another view is open.
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Panel } from './Panel';

test('the section is the tab panel of its button, with its view inside', () => {
  render(
    <Panel view="timeline" hidden={false}>
      <div id="months" />
    </Panel>,
  );
  const panel = screen.getByRole('tabpanel');
  expect(panel.id).toBe('view-timeline');
  expect(panel.getAttribute('aria-labelledby')).toBe('tab-timeline');
  expect(panel.querySelector('#months')).not.toBeNull();
});

test('a view without a button in the bar says its own name', () => {
  render(<Panel view="records" hidden={false} />);
  const panel = screen.getByRole('tabpanel', { name: 'Records' });
  expect(panel.id).toBe('view-records');
  expect(panel.hasAttribute('aria-labelledby')).toBe(false);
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
