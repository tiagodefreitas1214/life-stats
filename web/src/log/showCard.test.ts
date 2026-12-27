// @vitest-environment jsdom
// After a save, the focus goes to the card's control once the card is drawn, even some frames later (the first metric
// on the welcome screen brings the tabs first); never to what opens its menu; and not to a hidden card.
import { afterEach, expect, test, vi } from 'vitest';
import { showCard } from './showCard';

const CARD = `
  <div class="metric" id="card-walks">
    <div class="words"><button type="button" class="namebtn">Walks</button></div>
    <span class="dots"><button type="button">…</button></span>
    <div class="answer"><button type="button" aria-label="Add: Walks">Add</button></div>
  </div>`;

afterEach(() => (document.body.innerHTML = ''));

test('a card drawn some frames after the save takes the focus on its control, not on its menu', async () => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has neither of these
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
  document.body.innerHTML = '<main id="log"></main>';
  showCard('walks');
  await new Promise((done) => setTimeout(done, 150)); // several frames, as the Log takes to draw a first metric
  expect(document.activeElement).toBe(document.body);
  document.getElementById('log')!.innerHTML = CARD;
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Add: Walks'));
});

test('a press or a key before the card is drawn wins: the focus stays where it was put', async () => {
  for (const done of ['pointerdown', 'keydown']) {
    document.body.innerHTML = '<button id="menu">Options</button><main id="log"></main>';
    showCard('walks');
    await new Promise((next) => setTimeout(next, 50));
    document.getElementById('menu')!.focus();
    document.dispatchEvent(new Event(done, { bubbles: true }));
    document.getElementById('log')!.innerHTML = CARD;
    await new Promise((next) => setTimeout(next, 100));
    expect(document.activeElement?.id, done).toBe('menu');
  }
});

test('a card the Log draws hidden (another tab open) is left alone', async () => {
  document.body.innerHTML = `<section hidden>${CARD}</section>`;
  showCard('walks');
  await new Promise((done) => setTimeout(done, 100));
  expect(document.activeElement).toBe(document.body);
});
