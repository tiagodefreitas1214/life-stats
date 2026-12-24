// What setup.ts undoes after each test, checked across two tests in order: the first leaves the page in Spanish, as a
// test that fails before switching back would, and the second finds it in English again.
import { expect, test } from 'vitest';
import { language, setLanguage, t } from '../i18n';

test('a test leaves the page in Spanish', () => {
  setLanguage('es');
  expect(language()).toBe('es');
});

test('the next one finds it in English again', () => {
  expect(language()).toBe('en');
  expect(t('common.cancel')).toBe('Cancel');
});
