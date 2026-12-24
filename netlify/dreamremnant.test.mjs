// Offline only. Storage, clock, Kit and Resend are in memory. Run after build.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import bookHandler, { config as bookConfig } from './functions/dreamremnant-book.mjs';
import apiHandler from './functions/dreamremnant.mjs';
import { files, paths, serve } from './lib/book.mjs';
import { live, origin, path } from './lib/dreamremnant.mjs';
import { cookieDays, mac } from './lib/ledger.mjs';
import { setup } from './mock.mjs';

const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;
const ada = 'ada@example.invalid',
  bob = 'bob@example.invalid';
const signup = (address, course = false) => ({ action: 'signup', source: 'home', address, course });
const access = (address) => ({ action: 'access', address });
const cookieOf = (response) => response.headers.get('set-cookie')?.split(';')[0];
const flip = (value) => value.slice(0, -2) + (value.at(-2) === 'A' ? 'B' : 'A') + value.at(-1);
const writes = (c) => c.calls.filter((call) => !call.startsWith('GET') && call !== 'POST /emails');

test('off by default, and unknown modes, missing settings and previews never send', async () => {
  for (const change of [
    { DREAMREMNANT_MODE: undefined },
    { DREAMREMNANT_MODE: 'on' },
    { DREAMREMNANT_MODE: 'PUBLIC' },
    { DREAMREMNANT_MODE: 'drain' },
    { RESEND_API_KEY: '' },
    { KIT_API_KEY: '' },
    { DREAMREMNANT_TAG_ID: '' },
    { DREAMREMNANT_COURSE_TAG_ID: '' },
    { DREAMREMNANT_COURSE_TAG_ID: '77' },
    { DREAMREMNANT_FROM: '' },
    { DREAMREMNANT_FROM: 'someone@example.com' },
    { DREAMREMNANT_SIGNUP_SECRET: 'short' },
  ]) {
    const c = setup();
    Object.assign(c.env, change);
    assert.equal(await c.post(signup(ada)), 503, JSON.stringify(change));
    assert.equal((await (await c.get()).json()).open, false);
    await c.drain();
    assert.equal(c.calls.length + c.data.size, 0);
  }
  for (const context of [
    undefined,
    {},
    { deploy: { context: 'deploy-preview', published: true } },
    { deploy: { context: 'branch-deploy', published: true } },
    { deploy: { context: 'production', published: false } },
  ]) {
    assert.equal(live(context), false);
    const post = await apiHandler(new Request(origin + path, { method: 'POST' }), context);
    assert.equal(post.status, 503);
    assert.equal(bookHandler(new Request(origin + '/read/2/'), context).status, 403);
  }
  assert.equal(live({ deploy: { context: 'production', published: true } }), true);
});

test('only a same-origin JSON POST with the exact fields is accepted', async () => {
  const c = setup();
  await c.post(signup(ada));
  const proof = c.proof('confirm', ada);
  for (const body of [signup(bob), access(bob), proof]) {
    assert.equal(await c.post(body, { method: 'PUT' }), 405);
    assert.equal(await c.post(body, { from: 'https://epsilonrecords.com' }), 403);
    assert.equal(await c.post(body, { from: 'null' }), 403);
    assert.equal(await c.post(body, { type: 'text/plain' }), 403);
    assert.equal(await c.post(body, { at: 'https://preview--dream-remnant.netlify.app' }), 403);
  }
  for (const body of [
    null,
    {},
    [],
    { ...signup(bob), extra: 1 },
    { ...signup(bob), source: 'other' },
    { ...signup(bob), course: 'yes' },
    { ...access(bob), course: true },
    signup('nope'),
    signup([bob]),
    { ...proof, extra: 1 },
    { action: 'confirm', token: 5 },
  ])
    assert.equal(await c.post(body), 400, JSON.stringify(body));
  assert.equal(await c.post({ ...signup(bob), address: 'x'.repeat(1100) }), 413);
  assert.deepEqual(writes(c), []);
  assert.equal(c.mail(bob).length, 0);
});

test('signup, confirmation and delivery: book opens, one tag, consent stored', async () => {
  const c = setup();
  assert.equal(await c.post(signup(ada)), 200);
  assert.equal(c.people.size, 0, 'nobody reaches Kit before confirming');
  const response = await c.raw(c.proof('confirm', ada));
  assert.equal(response.status, 200);
  assert.equal(c.reads(cookieOf(response)), true);
  const cookie = response.headers.get('set-cookie');
  for (const part of ['__Host-', 'Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/'])
    assert.ok(cookie.includes(part), part);
  assert.deepEqual(c.tags(ada), [77]);
  assert.deepEqual(
    c.mail(ada).map((m) => m.key.split('/').at(-1)),
    ['confirm', 'book'],
  );
  const { consent } = c.record(ada);
  assert.equal(consent.notice, 'dreamremnant-v1');
  assert.equal(consent.course, false);
  assert.ok(consent.requested <= consent.confirmed);
  c.advance(8 * day);
  await c.drain();
  assert.equal(c.accepted.size, 2);
  assert.ok(![...c.data.keys()].some((key) => key.startsWith('due/')), 'no leftover work');
  assert.deepEqual(c.events, []);
});

test('course interest is separate, off unless ticked, and named in the email', async () => {
  const c = setup();
  await c.join(ada, false);
  await c.join(bob, true);
  assert.deepEqual(c.tags(ada), [77]);
  assert.deepEqual(c.tags(bob), [77, 88]);
  assert.doesNotMatch(c.mail(ada, 'confirm')[0].text, /course/);
  assert.match(c.mail(bob, 'confirm')[0].text, /€99 course/);
  // Adding it later needs a new confirmation, so nobody else can add it for you.
  await c.post(signup(ada, true));
  assert.deepEqual(c.tags(ada), [77]);
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  assert.deepEqual(c.tags(ada), [77, 88]);
});

test('forged, swapped, expired and reused links are refused', async () => {
  const c = setup();
  await c.post(signup(ada));
  await c.post(signup(bob));
  const good = c.proof('confirm', ada);
  const [id, token, sign] = good.token.split('.');
  const other = c.proof('confirm', bob).token.split('.');
  for (const value of [
    '',
    'x',
    flip(good.token),
    [other[0], token, sign].join('.'),
    [id, other[1], sign].join('.'),
    [id, token, other[2]].join('.'),
    [id, token, 'A'.repeat(43)].join('.'),
  ])
    assert.equal(await c.post({ action: 'confirm', token: value }), 410, value);
  // A link is bound to its action.
  assert.equal(await c.post({ action: 'open', token: good.token }), 410);
  assert.equal(await c.post({ action: 'stop', token: good.token }), 410);
  assert.equal(await c.post({ ...c.proof('stop', ada), action: 'confirm' }), 410);

  const [first, second] = await Promise.all([c.raw(good), c.raw(good).catch(() => null)]);
  assert.equal([first, second].filter((r) => r?.status === 200).length, 1, 'one winner');
  const again = await c.raw(good);
  assert.equal(again.status, 410);
  assert.equal(again.headers.get('set-cookie'), null);

  const opener = c.proof('open', ada);
  assert.equal(await c.post({ ...opener, token: flip(opener.token) }), 410);
  assert.equal(await c.post(opener), 200);
  const reused = await c.raw(opener);
  assert.equal(reused.status, 410);
  assert.equal(reused.headers.get('set-cookie'), null);

  const late = c.proof('confirm', bob);
  c.advance(12 * hour);
  assert.equal(await c.post(late), 410);
  await c.post(access(ada));
  const expired = c.proof('open', ada);
  c.advance(7 * day);
  assert.equal(await c.post(expired), 410);
});

test('forged, altered and expired cookies do not open the book', async () => {
  const c = setup();
  const good = cookieOf(await c.join(ada));
  const [name, value] = good.split('=');
  assert.equal(c.reads(good), true);
  assert.equal(c.reads('theme=dark; ' + good + '; other=1'), true);
  const [v, until, nonce, sign] = value.split('.');
  const wrong = randomBytes(32).toString('base64url');
  const body = `v1.${c.now() + day}.${nonce}`;
  for (const cookie of [
    null,
    '',
    name + '=',
    name + '=1',
    name + '=' + flip(value),
    `${name}=${v}.${Number(until) + 1000}.${nonce}.${sign}`,
    `${name}=${body}.${mac(wrong, 'pass/' + body)}`,
    `${name}=${body}.${mac(c.env.DREAMREMNANT_SIGNUP_SECRET, 'link/' + body)}`,
    'dream_reader=' + value,
    `${name}=${c.mail(ada, 'book')[0].text.split('#open=')[1].split(/\s/)[0]}`,
  ])
    assert.equal(c.reads(cookie), false, String(cookie));
  c.advance(cookieDays * day - 1);
  assert.equal(c.reads(good), true);
  c.advance(1);
  assert.equal(c.reads(good), false);
  c.env.DREAMREMNANT_SIGNUP_SECRET = '';
  assert.equal(c.reads(good), false);
});

test('every old chapter and file address shows the signup page until unlocked', async () => {
  assert.deepEqual(bookConfig.path, paths);
  const manuscript = readFileSync('The-Last-Thing-I-Remember.md', 'utf8').split('\n## ').slice(2, 8);
  for (const at of paths) {
    assert.equal(existsSync('dist' + at.replace(/\/$/, '/index.html')) && !/\/\d$/.test(at), false, at);
    for (const suffix of ['', '?reader=1']) {
      const response = serve(new Request(origin + at + suffix), false);
      assert.equal(response.status, 403);
      assert.match(response.headers.get('content-type'), /html/);
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.match(response.headers.get('x-robots-tag'), /noindex/);
      const page = await response.text();
      assert.match(page, /data-signup="gate"/);
      for (const chapter of manuscript)
        for (const part of chapter.split('\n\n').slice(1))
          assert.ok(!page.includes(part.slice(0, 60)), at);
    }
    const head = serve(new Request(origin + at, { method: 'HEAD' }), false);
    assert.equal(head.status, 403);
    assert.equal(await head.text(), '');
    assert.equal(serve(new Request(origin + at, { method: 'POST' }), true).status, 405);
  }
  for (const n of [2, 3, 4, 5, 6, 7]) {
    const page = await serve(new Request(`${origin}/read/${n}/`), true).text();
    assert.ok(page.includes(manuscript[n - 2].split('\n')[0]));
    assert.match(page, new RegExp(`data-chapter="${n}"`));
  }
  for (const at of ['/read/1/', '/read/8/', '/read/22/', '/gated/files/x', '/read/2/../../package.json'])
    assert.equal(serve(new Request(origin + at), true).status, 404);
});

test('unlocked files are byte-identical and support seeking', async () => {
  for (const name of files) {
    const expected = readFileSync(name);
    const get = (range) =>
      serve(new Request(`${origin}/${name}`, { headers: range ? { range } : {} }), true);
    const full = get();
    assert.equal(full.status, 200);
    assert.ok(full.body instanceof ReadableStream, 'streamed: Netlify buffers only 6 MB');
    assert.ok(expected.equals(Buffer.from(await full.arrayBuffer())), name);
    const part = get('bytes=100-199');
    assert.equal(part.status, 206);
    assert.equal(part.headers.get('content-range'), `bytes 100-199/${expected.length}`);
    assert.ok(expected.subarray(100, 200).equals(Buffer.from(await part.arrayBuffer())));
    const tail = Buffer.from(await get('bytes=-50').arrayBuffer());
    assert.ok(expected.subarray(-50).equals(tail));
    assert.equal(get(`bytes=${expected.length}-`).status, 416);
    const locked = serve(
      new Request(`${origin}/${name}`, { headers: { range: 'bytes=0-9' } }),
      false,
    );
    assert.equal(locked.status, 403);
  }
});

test('the reply never reveals whether an address is known', async () => {
  const c = setup();
  await c.join(ada);
  await c.post(signup('waiting@example.invalid'));
  c.person('gone@example.invalid', 'cancelled');
  c.person('bounce@example.invalid', 'bounced');
  c.advance(2 * hour);
  const seen = new Set();
  for (const make of [signup, access])
    for (const address of [
      ada,
      'waiting@example.invalid',
      'gone@example.invalid',
      'bounce@example.invalid',
      'new-' + make.name + '@example.invalid',
    ]) {
      c.ip = '192.0.2.' + (seen.size + address.length);
      c.ops.length = 0;
      let later;
      const response = await c.raw(make(address), {}, (run) => void (later = run));
      // Same status, body, headers and storage steps, and no provider call, before the reply.
      seen.add(
        JSON.stringify([
          response.status,
          await response.text(),
          [...response.headers],
          c.ops.map((op) => op.split('/')[0]),
        ]),
      );
      await later();
    }
  assert.equal(seen.size, 1, [...seen].join('\n'));
});

test('a confirmed reader gets back in, and nobody else gets mail', async () => {
  const c = setup();
  await c.join(ada);
  await c.post(signup(bob));
  assert.equal(await c.post(access(ada)), 200);
  assert.equal(await c.post(access(bob)), 200);
  assert.equal(await c.post(access('new@example.invalid')), 200);
  assert.equal(c.mail(ada, 'access').length, 1);
  assert.equal(c.mail(bob).length, 1);
  assert.equal(c.mail('new@example.invalid').length, 0);
  // The delivery email's own link still works next to the new one.
  const [book, fresh] = ['book', 'access'].map((kind) => c.proof('open', ada, kind));
  for (const link of [fresh, book]) assert.equal(c.reads(cookieOf(await c.raw(link))), true);
  // Signing up again also just sends a link.
  c.advance(2 * hour);
  assert.equal(await c.post(signup(ada.toUpperCase())), 200);
  assert.equal(c.mail(ada, 'confirm').length, 1);
  assert.equal(c.mail(ada, 'access').length, 2);
  c.env.DREAMREMNANT_MODE = 'drain';
  assert.equal(await c.post(access(ada)), 200);
  assert.equal(await c.post(signup(ada)), 503);
});

test('unsubscribing ends the emails and keeps the book', async () => {
  const c = setup();
  const cookie = cookieOf(await c.join(ada, true));
  assert.deepEqual(c.tags(ada), [77, 88]);
  c.status = (call) => (call.startsWith('DELETE') ? 500 : 0);
  assert.equal(await c.post(c.proof('stop', ada)), 200);
  assert.deepEqual(c.tags(ada), [77, 88]);
  c.status = null;
  c.advance(hour);
  await c.drain();
  assert.deepEqual(c.tags(ada), []);
  assert.equal(c.reads(cookie), true);
  assert.equal(await c.post(access(ada)), 200);
  assert.equal(await c.post(c.proof('open', ada, 'access')), 200);
  assert.deepEqual(c.tags(ada), []);
  // Joining again takes a new confirmation.
  c.advance(2 * hour);
  await c.post(signup(ada));
  assert.deepEqual(c.tags(ada), []);
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  assert.deepEqual(c.tags(ada), [77]);
  // Works with signups off.
  c.env.DREAMREMNANT_MODE = undefined;
  assert.equal(await c.post(c.proof('stop', ada)), 200);
  assert.deepEqual(c.tags(ada), []);
});

test('stopping before confirming blocks further confirmation emails', async () => {
  const c = setup();
  await c.post(signup(ada));
  const confirm = c.proof('confirm', ada);
  assert.equal(await c.post(c.proof('stop', ada)), 200);
  assert.equal(await c.post(confirm), 410);
  c.advance(13 * hour);
  assert.equal(await c.post(signup(ada)), 200);
  assert.equal(c.mail(ada).length, 1);
  assert.equal(c.people.size, 0);
});

test('an unsubscribe during enrollment wins', async () => {
  const c = setup();
  await c.post(signup(ada));
  const stop = c.proof('stop', ada);
  c.after = async (call) => {
    if (call.startsWith('POST /tags/')) {
      c.after = null;
      assert.equal(await c.post(stop), 200);
    }
  };
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  c.advance(hour);
  await c.drain();
  assert.deepEqual(c.tags(ada), []);
});

test('Kit being down delays enrollment but not the book', async () => {
  const c = setup();
  await c.post(signup(ada));
  c.status = (call) => (call.includes('/emails') ? 0 : 503);
  const response = await c.raw(c.proof('confirm', ada));
  assert.equal(c.reads(cookieOf(response)), true);
  assert.equal(c.mail(ada, 'book').length, 1);
  assert.equal(c.people.size, 0);
  for (let i = 0; i < 30; i++) {
    c.advance(hour);
    await c.drain();
  }
  c.status = null;
  c.advance(hour);
  await c.drain();
  assert.deepEqual(c.tags(ada), [77]);
  assert.equal(c.mail(ada).length, 2);
  // Down before the confirmation: the email goes out when Kit is back.
  c.status = (call) => (call.includes('/emails') ? 0 : 500);
  assert.equal(await c.post(signup(bob)), 200);
  assert.equal(c.mail(bob).length, 0);
  c.status = null;
  c.advance(2 * minute);
  await c.drain();
  assert.equal(await c.post(c.proof('confirm', bob)), 200);
});

test('Resend failures are retried without duplicates, and refusals are final', async () => {
  const c = setup();
  // Accepted by Resend, but the answer never arrives.
  c.after = (call) => {
    if (call === 'POST /emails') throw Error('timeout');
  };
  assert.equal(await c.post(signup(ada)), 200);
  c.after = null;
  c.advance(2 * minute);
  await c.drain();
  assert.equal(c.mail(ada).length, 1);
  c.status = (call) => (call === 'POST /emails' ? 500 : 0);
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  assert.deepEqual(c.tags(ada), [77]);
  c.advance(24 * hour);
  await c.drain();
  assert.ok(c.events.includes('dreamremnant_expired_review'));
  c.status = null;
  await c.post(access(ada));
  assert.equal(c.mail(ada, 'access').length, 1, 'a reader can still ask for a link');
  c.status = (call) => (call === 'POST /emails' ? 422 : 0);
  await c.post(signup(bob));
  assert.ok(c.events.includes('dreamremnant_rejected_review'));
  c.status = null;
  c.advance(hour);
  await c.drain();
  assert.equal(c.mail(bob).length, 0);
  await c.post(signup(bob));
  assert.equal(c.mail(bob).length, 1, 'and can try again');
});

test('a late retry never revives a used link or replaces a newer signup', async () => {
  const lose = (call) => {
    if (call === 'POST /emails') throw Error('timeout');
  };
  let c = setup();
  await c.join(ada);
  c.after = lose;
  await c.post(access(ada));
  c.after = null;
  const link = c.proof('open', ada, 'access');
  assert.equal(await c.post(link), 200);
  c.advance(2 * minute);
  await c.drain();
  assert.equal(await c.post(link), 410);

  c = setup();
  c.after = lose;
  await c.post(signup(ada, false));
  c.after = null;
  c.advance(1000);
  await c.post(signup(ada, true));
  c.advance(2 * minute);
  await c.drain();
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  assert.deepEqual(c.tags(ada), [77, 88]);

  // Confirmed, then unsubscribed, before the first email's retry.
  c = setup();
  c.after = lose;
  await c.post(signup(ada));
  c.after = null;
  await c.post(c.proof('confirm', ada));
  await c.post(c.proof('stop', ada));
  const sent = c.mail(ada).length;
  c.advance(2 * minute);
  await c.drain();
  assert.equal(c.mail(ada).length, sent);
});

test('an unsubscribe that is only half stored is still carried out', async () => {
  const c = setup();
  await c.join(ada);
  const { set } = c.store;
  c.store.set = async (key, value) => {
    if (key.startsWith('stop/')) throw Error('storage');
    return set(key, value);
  };
  await assert.rejects(c.post(c.proof('stop', ada)));
  c.store.set = set;
  c.advance(2 * minute);
  await c.drain();
  assert.deepEqual(c.tags(ada), []);
});

test('an old unsubscribe cannot undo a newer confirmation', async () => {
  const c = setup();
  await c.join(ada);
  const { delete: remove } = c.store;
  let fail = true;
  c.store.delete = async (key) => {
    if (fail && key.startsWith('due/')) throw Error('storage');
    return remove(key);
  };
  await c.post(c.proof('stop', ada));
  fail = false;
  c.advance(1000);
  await c.post(signup(ada));
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  c.advance(2 * minute);
  await c.drain();
  assert.deepEqual(c.tags(ada), [77]);
});

test('a confirmation waits while signups are off, and expired enrollment can be repeated', async () => {
  const c = setup();
  await c.post(signup(ada));
  const proof = c.proof('confirm', ada);
  c.env.DREAMREMNANT_MODE = undefined;
  const paused = await c.raw(proof);
  assert.equal(paused.status, 503);
  assert.equal(paused.headers.get('set-cookie'), null);
  c.env.DREAMREMNANT_MODE = 'drain';
  c.status = (call) => (call.includes('/emails') ? 0 : 500);
  assert.equal(await c.post(proof), 200);
  c.advance(7 * day);
  await c.drain();
  c.status = null;
  c.env.DREAMREMNANT_MODE = 'public';
  await c.post(signup(ada));
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
  assert.deepEqual(c.tags(ada), [77]);
});

test('people Kit cannot mail are never reactivated', async () => {
  for (const state of ['bounced', 'complained']) {
    const c = setup();
    c.person(ada, state);
    await c.post(signup(ada));
    assert.equal(c.accepted.size, 0);
    assert.deepEqual(writes(c), []);
  }
  // Someone who left every Epsilon list can still have the book.
  const c = setup();
  c.person(ada, 'cancelled');
  assert.equal(c.reads(cookieOf(await c.join(ada))), true);
  assert.deepEqual(writes(c), []);
  assert.deepEqual(c.events, ['dreamremnant_kit_review']);
});

test('rate limits: 3 per address, 10 per client, 100 in total each hour', async () => {
  let c = setup();
  for (let i = 0; i < 3; i++) assert.equal(await c.post(i ? access(ada) : signup(ada)), 200);
  assert.equal(await c.post(signup(ada)), 429);
  assert.equal(await c.post(access(ada)), 429);
  c.advance(hour + 1);
  assert.equal(await c.post(access(ada)), 200);
  c = setup();
  for (let i = 0; i < 10; i++) assert.equal(await c.post(signup(i + ada)), 200);
  assert.equal(await c.post(signup(bob)), 429);
  c.ip = '192.0.2.99';
  assert.equal(await c.post(signup(bob)), 200);
  c = setup();
  for (let i = 0; i < 100; i++) {
    c.ip = '198.51.100.' + i;
    assert.equal(await c.post(access(i + ada)), 200);
  }
  c.ip = '192.0.2.50';
  assert.equal(await c.post(signup(bob)), 429);
});

test('stored data never shows an address, and finished records drop it', async () => {
  const c = setup();
  await c.join(ada);
  await c.post(signup(bob));
  assert.doesNotMatch(JSON.stringify([...c.data]), /example|192\.0\.2/);
  assert.doesNotMatch(JSON.stringify(c.record(ada)), /example/);
  assert.equal(c.record(bob).request.address, bob);
  c.advance(13 * hour);
  await c.drain();
  assert.doesNotMatch(JSON.stringify(c.record(bob)), /example/);
  assert.deepEqual(c.events, []);
});

test('a controlled rehearsal reaches one address for at most an hour', async () => {
  const c = setup('controlled');
  c.env.DREAMREMNANT_TEST_ADDRESS = ada;
  c.env.DREAMREMNANT_CLEAR_UNTIL = new Date(c.now() + 2 * hour).toISOString();
  assert.equal(await c.post(signup(ada)), 503);
  c.env.DREAMREMNANT_CLEAR_UNTIL = new Date(c.now() + hour).toISOString();
  assert.equal(await c.post(signup(bob)), 503);
  assert.equal(await c.post(signup(ada)), 200);
  assert.equal((await (await c.get()).json()).open, false);
  assert.equal(await c.post(c.proof('confirm', ada)), 200);
});

test('every email is complete, says the same in both formats and holds no trackers', async () => {
  assert.deepEqual(readdirSync('newsletter').sort(), [
    'README.md',
    ...['access', 'book', 'confirm'].flatMap((kind) => [kind + '.html', kind + '.txt']),
  ]);
  const c = setup();
  await c.join(ada, true);
  await c.post(access(ada));
  assert.equal(c.mail(ada).length, 3);
  for (const message of c.mail(ada)) {
    assert.equal(message.from, 'Dream Remnant <book@dreamremnant.org>');
    assert.doesNotMatch(message.text + message.html, /\{\{|undefined|<img|<script/);
    assert.match(message.text, /unsubscribe\/#stop=/);
    assert.match(message.text, /about\/#email-privacy/);
    const plain = (value) =>
      value
        .replace(/<title>.*?<\/title>/s, '')
        .replace(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
    const html = plain(message.html);
    for (const line of message.text.split('\n').filter((l) => l && !l.includes('https://')))
      assert.ok(html.includes(line), line);
  }
});
