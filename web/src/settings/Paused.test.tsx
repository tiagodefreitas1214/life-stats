// @vitest-environment jsdom
// Settings → Paused: what a pause covers today, until when, and Resume; and a pause of everything.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { setDefinitions } from '../data';
import { EditorHost } from '../editor/EditorHost';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { Paused } from './Paused';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
});
afterEach(() => act(() => closeNotice()));

const draw = async () => {
  setDefinitions(await repo.getDefinitions());
  render(
    <>
      <Paused />
      <EditorHost />
      <NoticeBar />
    </>,
  );
};
const rows = () => [...document.querySelectorAll('#setting-paused .set-words')].map((r) => r.children);
const said = () => rows().map((r) => [...r].map((x) => x.textContent));

test('only what is paused today, and in use, until its day or until it is resumed', async () => {
  await repo.pause({ metric: metricId('gym') }, '2026-12-08', '2026-12-10');
  await repo.pause({ metric: metricId('sleep') }, '2026-12-01', null);
  await repo.pause({ metric: metricId('happy') }, '2026-12-01', '2026-12-07'); // over
  await repo.pause({ metric: metricId('coffee') }, '2026-12-08', null);
  await repo.setArchived(metricId('coffee'), true);
  await draw();
  expect(said()).toEqual([
    ['Sleep', 'Paused until you resume it'],
    ['Gym', 'Paused until 10 Dec'],
  ]);
});

test('Resume brings it back at once, and its Undo pauses it again', async () => {
  await repo.pause({ metric: metricId('gym') }, '2026-12-08', '2026-12-10');
  await draw();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Resume Gym' })));
  expect(screen.getByText(/^Nothing is paused\./)).toBeTruthy();
  const undo = within(document.querySelector<HTMLElement>('.noticebar')!).getByRole('button', { name: /^Undo/ });
  await act(async () => fireEvent.click(undo));
  expect(said()).toEqual([['Gym', 'Paused until 10 Dec']]);
  // On the next frame, once its row is drawn.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Resume Gym' })));
});

test('with nothing paused it says so, and everything can be', async () => {
  await draw();
  expect(screen.getByText(/^Nothing is paused\./)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pause everything…' }));
  await act(async () => {});
  expect(screen.getByRole('dialog')).toBeTruthy();
});
