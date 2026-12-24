import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const scope = 'dreamremnant';
export const strong = (secret) =>
  /^[\w-]{43}$/.test(secret ?? '') &&
  Buffer.from(secret, 'base64url').toString('base64url') === secret;
export const mac = (secret, value) =>
  createHmac('sha256', secret)
    .update(scope + '/' + value)
    .digest('base64url');
// A keyed hash names each reader, so blob keys and links hold no address.
export const reader = (secret, address) => mac(secret, 'reader/' + address);

const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Links carry a reader, a random token and a proof bound to one action.
export const proof = (secret, action, id, token) =>
  id + '.' + token + '.' + mac(secret, 'link/' + action + '/' + id + '/' + token);
export function verify(secret, action, value) {
  if (!/^[\w-]{43}\.[a-f0-9-]{36}\.[\w-]{43}$/.test(value)) return null;
  const [id, token] = value.split('.');
  return same(proof(secret, action, id, token), value) ? { id, token } : null;
}

// The reading cookie holds an expiry and a random value. It names nobody.
export const cookieName = '__Host-dream_reader';
export const cookieDays = 180;
export function pass(secret, now) {
  const body = 'v1.' + (now + cookieDays * 86400000) + '.' + randomBytes(12).toString('base64url');
  return body + '.' + mac(secret, 'pass/' + body);
}
export function admitted(secret, now, header) {
  if (!strong(secret)) return false;
  for (const part of String(header ?? '').split(';')) {
    const [name, value = ''] = part.trim().split('=');
    if (name !== cookieName) continue;
    const match = /^(v1\.(\d{13})\.[\w-]{16})\.([\w-]{43})$/.exec(value);
    if (match && same(mac(secret, 'pass/' + match[1]), match[3]) && Number(match[2]) > now)
      return true;
  }
  return false;
}

// Everything stored about a reader is AES-256-GCM encrypted and bound to its key.
export function seal(secret, name, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'base64url'), iv);
  cipher.setAAD(Buffer.from(scope + '/' + name));
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(value)),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64');
}
export function open(secret, name, value) {
  const data = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'base64url'), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(scope + '/' + name));
  decipher.setAuthTag(data.subarray(-16));
  return JSON.parse(
    Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString(),
  );
}

// One record per reader, changed only under a 90-second lease with conditional
// writes. A crashed worker's lease simply expires.
export async function ledger({ store, secret, now }, id, run) {
  const name = 'readers/' + id;
  const row = await store.getWithMetadata(name, { type: 'json' });
  if (row && row.data.lease > now()) throw Error('busy');
  const state = row ? open(secret, name, row.data.payload) : {};
  let etag = row?.etag;
  let latest;
  async function write(next, lease) {
    const result = await store.setJSON(
      name,
      { lease, payload: seal(secret, name, next) },
      etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
    );
    if (!result.modified || !result.etag) throw Error('busy');
    etag = result.etag;
    latest = structuredClone(next);
  }
  const save = () => write(state, now() + 90000);
  await save();
  try {
    return await run(state, save);
  } finally {
    await write(latest, 0);
  }
}
