// In-memory storage, clock, Kit and Resend for the tests. Never deployed.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { origin, path as api, service } from './lib/dreamremnant.mjs';
import { open, reader } from './lib/ledger.mjs';

export function setup(mode = 'public', { site = origin, clock } = {}) {
  let time = Date.UTC(2027, 0, 5, 12),
    version = 0;
  const now = clock ?? (() => time);
  const env = {
    DREAMREMNANT_MODE: mode,
    DREAMREMNANT_SIGNUP_SECRET: randomBytes(32).toString('base64url'),
    DREAMREMNANT_TAG_ID: '77',
    DREAMREMNANT_COURSE_TAG_ID: '88',
    DREAMREMNANT_FROM: 'book@dreamremnant.org',
    KIT_API_KEY: 'mock-kit',
    RESEND_API_KEY: 'mock-resend',
  };
  const data = new Map(),
    people = new Map(),
    accepted = new Map(),
    calls = [],
    ops = [],
    events = [];
  const store = {
    async get(key) {
      ops.push('get ' + key);
      return data.get(key)?.data ?? null;
    },
    async set(key, value) {
      ops.push('set ' + key);
      data.set(key, { data: value, etag: String(++version) });
    },
    async delete(key) {
      data.delete(key);
    },
    list: async ({ prefix }) => ({
      blobs: [...data.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })),
    }),
    async getWithMetadata(key) {
      ops.push('get ' + key);
      return structuredClone(data.get(key) ?? null);
    },
    async setJSON(key, value, { onlyIfMatch, onlyIfNew }) {
      ops.push('set ' + key);
      const row = data.get(key);
      if (row ? row.etag !== onlyIfMatch : !onlyIfNew) return { modified: false };
      const etag = String(++version);
      data.set(key, { data: structuredClone(value), etag });
      return { modified: true, etag };
    },
  };
  /** @type {any} */
  const c = { env, data, store, people, accepted, calls, ops, events, now, ip: '192.0.2.1' };
  c.advance = (ms) => (time += ms);
  c.person = (address, state) => {
    const row = { id: 100 + people.size, email_address: address, state, tags: [] };
    people.set(address, row);
    return row;
  };
  function answer(url, method, headers, body) {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === 'api.resend.com') {
      assert.equal(headers.Authorization, 'Bearer mock-resend');
      const key = headers['Idempotency-Key'],
        payload = JSON.stringify(body);
      if (accepted.has(key) && accepted.get(key).payload !== payload)
        return Response.json({ name: 'invalid_idempotent_request' }, { status: 409 });
      if (!accepted.has(key)) accepted.set(key, { key, payload, ...body });
      return Response.json({ id: key });
    }
    assert.equal(hostname, 'api.kit.com');
    assert.equal(headers['X-Kit-Api-Key'], 'mock-kit');
    if (pathname === '/v4/subscribers' && method === 'GET') {
      assert.equal(searchParams.get('status'), 'all');
      const row = people.get(searchParams.get('email_address'));
      return Response.json({
        subscribers: row ? [row] : [],
        pagination: { has_next_page: false },
      });
    }
    if (pathname === '/v4/subscribers')
      return Response.json({
        subscriber: people.get(body.email_address) ?? c.person(body.email_address, body.state),
      });
    const tag = /^\/v4\/tags\/(\d+)\/subscribers\/(\d+)$/.exec(pathname);
    assert.ok(tag, 'undocumented call ' + method + ' ' + pathname);
    const row = [...people.values()].find((item) => item.id === Number(tag[2]));
    const id = Number(tag[1]);
    row.tags = row.tags.filter((item) => item !== id);
    if (method === 'DELETE') return new Response(null, { status: 204 });
    row.tags.push(id);
    return Response.json({ subscriber: row });
  }
  async function fetch(url, { method, headers, body, redirect }) {
    assert.equal(redirect, 'error');
    const call = method + ' ' + new URL(url).pathname.replace(/^\/v4/, '');
    calls.push(call);
    const failure = c.status?.(call);
    if (failure) return Response.json({}, { status: failure });
    const response = answer(url, method, headers, body && JSON.parse(body));
    await c.after?.(call);
    return response;
  }
  c.service = () =>
    service({ env, store, fetch, now, site, report: (event) => events.push(event) });
  c.raw = (
    body,
    { from = site, method = 'POST', type = 'application/json', at = site } = {},
    defer,
  ) =>
    c.service().request(
      new Request(at + api, {
        method,
        headers: { origin: from, 'Content-Type': type },
        body: JSON.stringify(body),
      }),
      c.ip,
      defer,
    );
  c.post = async (...args) => (await c.raw(...args)).status;
  c.get = () => c.service().request(new Request(site + api), c.ip);
  c.drain = () => c.service().retry();
  c.reads = (cookie) =>
    c.service().reads(new Request(site, { headers: cookie ? { cookie } : {} }));
  c.mail = (address, kind) =>
    [...accepted.values()].filter(
      (message) => message.to[0] === address && (!kind || message.key.endsWith('/' + kind)),
    );
  c.proof = (action, address, kind) => ({
    action,
    token: c
      .mail(address, kind)
      .filter((message) => message.text.includes('#' + action + '='))
      .at(-1)
      .text.split('#' + action + '=')[1]
      .split(/\s/)[0],
  });
  c.join = async (address, course = false) => {
    const signup = { action: 'signup', source: 'home', address, course };
    assert.equal(await c.post(signup), 200);
    const response = await c.raw(c.proof('confirm', address));
    assert.equal(response.status, 200);
    return response;
  };
  c.tags = (address) => people.get(address)?.tags ?? [];
  c.record = (address) => {
    const name = 'readers/' + reader(env.DREAMREMNANT_SIGNUP_SECRET, address);
    return open(env.DREAMREMNANT_SIGNUP_SECRET, name, data.get(name).data.payload);
  };
  return c;
}
