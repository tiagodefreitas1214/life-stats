import { expect, test } from './fixtures';

test('this one fails on purpose, to see the check e2e turn red (it goes in the next commit)', () => {
  expect(1).toBe(2);
});
