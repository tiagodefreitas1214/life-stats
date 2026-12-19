// Ids (ADR 0013): text UUIDs made on the device, never changed.
// - newId(): a random UUID, for a row that is new in the world (an event, a +1, a goal).
// - derivedId(kind, ...parts): a UUID (version 5) computed from stable parts, for a row two devices must agree on
//   without talking: a metric's value on a day, a setting, a tag on an event. Both devices write the same id, so
//   sync merges them into one row instead of keeping two.
// Both are valid Postgres uuids. SHA-1 is written out here, synchronous, so building rows never has to wait.

/** The namespace of every derived id: fixed forever, or every derived id would change. */
const NAMESPACE = '7d4f2c1e-9b3a-4e8d-a6f0-5c2b1e9d8a37';

export function newId(): string {
  return crypto.randomUUID();
}

/** The id of the row `kind` names by `parts` ('value', metricId, day). Parts must not contain U+001F. */
export function derivedId(kind: string, ...parts: string[]): string {
  return uuidV5([kind, ...parts].join('\u001f'), NAMESPACE);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuid(text: unknown): boolean {
  return typeof text === 'string' && UUID.test(text);
}

/** RFC 9562 version 5: SHA-1 of the namespace's 16 bytes then the name's UTF-8, cut to 16 bytes, version and variant set. */
export function uuidV5(name: string, namespace: string): string {
  const ns = namespace.replace(/-/g, '');
  const nsBytes = Uint8Array.from({ length: 16 }, (_, i) => parseInt(ns.slice(i * 2, i * 2 + 2), 16));
  const nameBytes = new TextEncoder().encode(name);
  const input = new Uint8Array(16 + nameBytes.length);
  input.set(nsBytes);
  input.set(nameBytes, 16);
  const b = sha1(input).slice(0, 16);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x50;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** SHA-1 (FIPS 180-4). Only for derived ids, never for anything secret. */
export function sha1(bytes: Uint8Array): Uint8Array {
  const length = (((bytes.length + 9 + 63) >> 6) << 6) >>> 0;
  const m = new Uint8Array(length);
  m.set(bytes);
  m[bytes.length] = 0x80;
  const view = new DataView(m.buffer);
  const bits = bytes.length * 8;
  view.setUint32(length - 8, Math.floor(bits / 2 ** 32));
  view.setUint32(length - 4, bits >>> 0);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w: number[] = new Array<number>(80).fill(0);
  const at = (i: number) => w[i] ?? 0;
  for (let offset = 0; offset < length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 80; i++) {
      const x = at(i - 3) ^ at(i - 8) ^ at(i - 14) ^ at(i - 16);
      w[i] = ((x << 1) | (x >>> 31)) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6];
      const t = (((a << 5) | (a >>> 27)) + f + e + k + at(i)) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = t;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((x, i) => outView.setUint32(i * 4, x));
  return out;
}
