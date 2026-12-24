import { randomUUID } from 'node:crypto';
import { admit } from './admission.mjs';
import { render } from './email.mjs';
import {
  admitted,
  cookieDays,
  cookieName,
  ledger,
  open,
  pass,
  proof,
  reader,
  seal,
  strong,
  verify,
} from './ledger.mjs';
import { providers } from './providers.mjs';

export const origin = 'https://dreamremnant.org';
export const path = '/api/v1/dreamremnant';
export const sources = ['home', 'book', 'gate'];
export const notice = 'dreamremnant-v1';
const minute = 60000;
const hour = 60 * minute;
const day = 24 * hour;
export const confirmFor = 12 * hour;
export const openFor = 7 * day;

const answer = (status, body = { ok: status === 200 }, headers = {}) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      ...headers,
    },
  });
const valid = (address) =>
  typeof address === 'string' &&
  address.length <= 254 &&
  /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(address);
const numeric = (value) => /^[1-9]\d*$/.test(value ?? '');

// Previews, branch deploys and unpublished production deploys never run.
export const live = (context) =>
  context?.deploy?.context === 'production' && context.deploy.published === true;

// A signup, access, stop or enrollment is one encrypted job blob named
// due/<time>/<reader>/<job>. The worker deletes it when the work is finished.
export function service({
  env,
  store,
  fetch,
  now = Date.now,
  report = console.warn,
  site = origin,
}) {
  const secret = env.DREAMREMNANT_SIGNUP_SECRET;
  const ctx = { store, secret, now };
  const newsletter = env.DREAMREMNANT_TAG_ID;
  const course = env.DREAMREMNANT_COURSE_TAG_ID;
  const api = providers(env, fetch);
  // Reading, opening a link and unsubscribing need only the first line.
  const keyed = strong(secret);
  const ready =
    keyed &&
    numeric(newsletter) &&
    numeric(course) &&
    newsletter !== course &&
    !!env.KIT_API_KEY &&
    !!env.RESEND_API_KEY &&
    /^[a-z0-9._+-]+@(dreamremnant\.org|epsilonrecords\.com)$/.test(env.DREAMREMNANT_FROM ?? '');

  // public: everyone. drain: no new signups, everything else continues.
  // controlled: one rehearsal address for at most an hour. Anything else is off.
  function permitted(address) {
    if (!ready) return false;
    if (env.DREAMREMNANT_MODE === 'controlled') {
      const until = Date.parse(env.DREAMREMNANT_CLEAR_UNTIL);
      return address === env.DREAMREMNANT_TEST_ADDRESS && until > now() && until <= now() + hour;
    }
    return ['public', 'drain'].includes(env.DREAMREMNANT_MODE);
  }

  async function add(id, job, due = now()) {
    const name = 'due/' + String(due).padStart(15, '0') + '/' + id + '/' + job.id;
    await store.set(name, seal(secret, name, job));
    return name;
  }
  const stopping = async (id) => (await store.get('stop/' + id)) !== null;

  function mail(kind, id, state, job, token) {
    const link = (page, action, value) =>
      site + page + '#' + action + '=' + proof(secret, action, id, value);
    const message = render(
      kind,
      {
        site,
        confirm: token && link('/unlock/', 'confirm', token),
        open: token && link('/unlock/', 'open', token),
        stop: link('/unsubscribe/', 'stop', state.stop),
      },
      job.course,
    );
    return api.send(
      { from: 'Dream Remnant <' + env.DREAMREMNANT_FROM + '>', to: [job.address], ...message },
      'dreamremnant/' + job.id + '/' + kind,
    );
  }

  // A link to the book that works once. Up to five can be waiting at a time.
  async function invite(kind, id, state, save, job) {
    const links = (state.links ?? []).filter((link) => link.until > now());
    const mine = links.find((link) => link.token === job.id);
    // The email arrived and was used although its answer got lost. Do not reopen it.
    if (mine?.used) return;
    if (!mine) links.push({ token: job.id, until: job.at + openFor });
    const waiting = links.filter((link) => !link.used).slice(-5);
    state.links = links.filter((link) => link.used || waiting.includes(link));
    await save();
    if (!(await mail(kind, id, state, job, job.id))) report('dreamremnant_rejected_review');
  }

  const jobs = {
    async signup(id, state, save, job) {
      if (state.blocked || (await stopping(id))) return;
      // A late retry must not undo a newer signup, confirmation or unsubscribe.
      if (
        state.request?.requested > job.at ||
        state.consent?.token === job.id ||
        state.consent?.requested > job.at ||
        state.stopped > job.at
      )
        return;
      // A confirmed reader who changes nothing just needs a way back in.
      if (state.subscribed && (!job.course || state.course))
        return invite('access', id, state, save, { ...job, course: false });
      const waiting = state.request;
      if (waiting?.sent && waiting.until > now() && waiting.course === job.course) return;
      const row = await api.lookup(job.address);
      if (row && ['bounced', 'complained'].includes(row.state)) return;
      state.stop ??= randomUUID();
      state.request = {
        token: job.id,
        address: job.address,
        course: job.course,
        source: job.source,
        requested: job.at,
        until: job.at + confirmFor,
      };
      // The clean-up job erases the address of anyone who never confirms.
      await add(id, { id: job.id, kind: 'expire' }, state.request.until);
      await save();
      if (!(await mail('confirm', id, state, job, job.id)))
        return report('dreamremnant_rejected_review');
      state.request.sent = true;
      await save();
    },
    async access(id, state, save, job) {
      if (state.confirmed) await invite('access', id, state, save, job);
    },
    async expire(_id, state, save, job) {
      if (state.request?.token !== job.id) return;
      delete state.request;
      await save();
    },
    async book(id, state, save, job) {
      if (state.consent?.token === job.token) await invite('book', id, state, save, job);
    },
    // Kit can fail for hours without delaying the book.
    async enroll(id, state, save, job) {
      const current = async () =>
        state.subscribed && state.consent?.token === job.token && !(await stopping(id));
      if (!(await current())) return;
      const row = (await api.lookup(job.address)) ?? (await api.create(job.address));
      state.kitId = row.id;
      // Kit has no API to reactivate anyone, and this flow never tries.
      if (!['active', 'inactive'].includes(row.state)) return report('dreamremnant_kit_review');
      for (const tag of job.course ? [newsletter, course] : [newsletter]) {
        if (!(await current())) return;
        // Record the intent first so a stop can always undo an unanswered request.
        state.tags = [...new Set([...(state.tags ?? []), tag])];
        await save();
        await api.tag(row.id, tag);
      }
      if (row.state === 'inactive') report('dreamremnant_inactive_review');
    },
    // Ends the newsletter and course emails. The book stays open.
    async stop(id, state, save, job) {
      // Left over from before a newer confirmation.
      if (state.consent?.confirmed > job.at) return;
      if (!state.confirmed) state.blocked = true;
      state.stopped = now();
      state.subscribed = false;
      state.course = false;
      delete state.request;
      await save();
      while (state.tags?.length) {
        await api.untag(state.kitId, state.tags[0]);
        state.tags.shift();
        await save();
      }
      await store.delete('stop/' + id);
    },
  };

  async function work(name) {
    const id = name.split('/')[2];
    await ledger(ctx, id, async (state, save) => {
      // Another worker may have finished this job while we waited.
      const sealed = await store.get(name);
      if (sealed === null) return;
      const job = open(secret, name, sealed);
      const mails = !['stop', 'expire'].includes(job.kind);
      let next;
      if (mails && now() >= job.until) {
        // Signing up again then asks for a confirmation and tries Kit afresh.
        if (job.kind === 'enroll' && state.consent?.token === job.token) state.subscribed = false;
        report('dreamremnant_expired_review');
      } else if (mails && !permitted(job.address)) next = await add(id, job, now() + 5 * minute);
      else
        try {
          await jobs[job.kind](id, state, save, job);
        } catch {
          // Resend keeps a key for 24 hours and every mail job ends sooner.
          job.failures = (job.failures ?? 0) + 1;
          next = await add(id, job, now() + Math.min(hour, minute * 2 ** (job.failures - 1)));
          report('dreamremnant_retry');
        }
      if (next !== name) await store.delete(name);
      await save();
    });
  }
  const attempt = (name) => work(name).catch(() => report('dreamremnant_retry'));

  const cookie = () => ({
    'Set-Cookie': `${cookieName}=${pass(secret, now())}; Path=/; Max-Age=${cookieDays * 86400}; Secure; HttpOnly; SameSite=Lax`,
  });

  async function begin(body, ip, defer) {
    const { action, address, source, course: wanted } = body;
    const signup = action === 'signup';
    const keys = signup ? ['action', 'address', 'source', 'course'] : ['action', 'address'];
    if (
      !ip ||
      !valid(address) ||
      Object.keys(body).some((key) => !keys.includes(key)) ||
      (signup && (!sources.includes(source) || typeof wanted !== 'boolean'))
    )
      return answer(400);
    const lower = address.toLowerCase();
    if (!permitted(lower) || (signup && env.DREAMREMNANT_MODE === 'drain')) return answer(503);
    const id = reader(secret, lower);
    if (!(await admit(ctx, ip, id))) return answer(429);
    // Everyone gets the same work and the same answer up to here. What we know
    // about the address is only looked up after the reply.
    const at = now();
    const job = { id: randomUUID(), kind: action, address: lower, at, until: at + confirmFor };
    if (signup) Object.assign(job, { source, course: wanted });
    const name = await add(id, job);
    await defer(() => attempt(name));
    return answer(200);
  }

  async function follow({ action, token: value }, defer) {
    const checked = verify(secret, action, value);
    if (!checked) return answer(410);
    const { id, token } = checked;
    if (action === 'stop') {
      // Never wait for a worker's lease. Works in every mode, including off.
      // The job comes first, so a marker never exists without work to clear it,
      // and is due later, so the scheduled worker cannot run in between.
      const job = await add(id, { id: randomUUID(), kind: 'stop', at: now() }, now() + minute);
      await store.set('stop/' + id, '1');
      await defer(() => attempt(job));
      return answer(200);
    }
    const added = [];
    const found = await ledger(ctx, id, async (state, save) => {
      const at = now();
      if (action === 'open') {
        const link = state.links?.find((item) => item.token === token && !item.used && item.until > at);
        if (!link) return false;
        link.used = true;
        await save();
        return true;
      }
      const { request } = state;
      if (request?.token !== token || at >= request.until || (await stopping(id))) return false;
      const { address, course: wanted, source, requested } = request;
      // Never record a consent that nothing may act on yet.
      if (!permitted(address)) return null;
      const job = { address, course: wanted, token, at, until: at + 23 * hour };
      // Both jobs check the consent below, so a crash here enrolls nobody.
      added.push(await add(id, { ...job, id: randomUUID(), kind: 'book' }));
      // No email depends on Kit, so enrollment can keep trying for longer.
      added.push(await add(id, { ...job, id: randomUUID(), kind: 'enroll', until: at + 7 * day }));
      state.consent = { token, requested, confirmed: at, source, course: wanted, notice };
      state.confirmed ??= at;
      state.subscribed = true;
      state.course = wanted || !!state.course;
      delete state.request;
      await save();
      return true;
    });
    if (found === null) return answer(503);
    if (!found) return answer(410);
    if (added.length)
      await defer(async () => {
        for (const job of added) await attempt(job);
      });
    return answer(200, { ok: true }, cookie());
  }

  return {
    // Whether this browser may read the book. Needs no storage.
    reads: (request) => admitted(secret, now(), request.headers.get('cookie')),

    async request(request, ip, defer = (run) => run()) {
      const url = new URL(request.url);
      if (url.pathname !== path) return answer(404);
      if (request.method === 'GET')
        return answer(200, {
          open: env.DREAMREMNANT_MODE === 'public' && ready,
          reader: this.reads(request),
        });
      if (request.method !== 'POST') return answer(405);
      if (
        request.headers.get('origin') !== site ||
        url.origin !== site ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json'
      )
        return answer(403);
      if (!keyed) return answer(503);
      if (Number(request.headers.get('content-length')) > 1024) return answer(413);
      const raw = await request.text();
      if (raw.length > 1024) return answer(413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return answer(400);
      }
      if (['signup', 'access'].includes(body?.action)) return begin(body, ip, defer);
      if (
        !['confirm', 'open', 'stop'].includes(body?.action) ||
        typeof body.token !== 'string' ||
        Object.keys(body).length !== 2
      )
        return answer(400);
      return follow(body, defer);
    },

    // Runs every five minutes. Leave room for one slow job in the 30-second limit.
    async retry() {
      if (!keyed) return;
      const started = now();
      const { blobs } = await store.list({ prefix: 'due/' });
      for (const { key } of blobs.sort((a, b) => (a.key < b.key ? -1 : 1))) {
        if (Number(key.split('/')[1]) > started || now() > started + 5000) break;
        await attempt(key);
      }
    },
  };
}
