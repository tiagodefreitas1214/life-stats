// Ids: random ones are UUIDs, derived ones are the same on every device for the same parts and differ for any other,
// and the SHA-1 under them agrees with the standard's test vectors and the browser's own.
import { expect, test } from 'vitest';
import { derivedId, isUuid, newId, sha1, uuidV5 } from './ids';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (s: string) => new TextEncoder().encode(s);

test("SHA-1 gives the standard's answers", () => {
  expect(hex(sha1(bytes('')))).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
  expect(hex(sha1(bytes('abc')))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  expect(hex(sha1(bytes('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
    '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
  );
});

test("SHA-1 agrees with the platform's for every length around the block edges", async () => {
  for (let n = 0; n <= 200; n++) {
    const input = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 0xff);
    const theirs = new Uint8Array(await crypto.subtle.digest('SHA-1', input));
    expect(hex(sha1(input)), `length ${n}`).toBe(hex(theirs));
  }
});

test("a version 5 UUID matches the RFC's example", () => {
  // Python's uuid.uuid5(uuid.NAMESPACE_DNS, 'python.org'), the example in its documentation.
  expect(uuidV5('python.org', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe('886313e1-3b8a-5372-9b90-0c9aee199e5d');
});

test('a derived id is a UUID, the same for the same parts, and different for any other', () => {
  const a = derivedId('value', '0b9c6c8e-3c1a-4c5e-9a43-2a6c3e1d7f10', '2026-12-19');
  expect(isUuid(a)).toBe(true);
  expect(derivedId('value', '0b9c6c8e-3c1a-4c5e-9a43-2a6c3e1d7f10', '2026-12-19')).toBe(a);
  expect(derivedId('value', '0b9c6c8e-3c1a-4c5e-9a43-2a6c3e1d7f10', '2026-12-20')).not.toBe(a);
  expect(derivedId('mark', '0b9c6c8e-3c1a-4c5e-9a43-2a6c3e1d7f10', '2026-12-19')).not.toBe(a);
  // The parts are kept apart, so ('ab', 'c') and ('a', 'bc') never meet.
  expect(derivedId('x', 'ab', 'c')).not.toBe(derivedId('x', 'a', 'bc'));
});

test('derived ids never change: they are what every device and the cloud will compute, forever', () => {
  // If this fails, the namespace or the joining changed: every derived id would change with it. Don't.
  expect(derivedId('user_setting', 'profile-1', 'language')).toMatchInlineSnapshot(
    `"49dc1c35-4e89-5a3b-afb1-69676b10aa2d"`,
  );
});

test('new ids are random UUIDs', () => {
  const ids = new Set(Array.from({ length: 1000 }, newId));
  expect(ids.size).toBe(1000);
  for (const id of ids) expect(isUuid(id)).toBe(true);
  expect(isUuid('database')).toBe(false);
  expect(isUuid(42)).toBe(false);
});
