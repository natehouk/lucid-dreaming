// The signup journey in a real browser against netlify/dev.mjs. All mocked.
//   node signup.test.cjs [screenshot folder]
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const shots = process.argv[2];
const mp3 = "The-Last-Thing-I-Remember.mp3";
const widths = [360, 768, 1440];

async function axe(p, where) {
  if (!(await p.evaluate(() => "axe" in globalThis)))
    await p.evaluate(fs.readFileSync(require.resolve("axe-core"), "utf8"));
  const { violations } = await p.evaluate(() => axe.run(document));
  assert.deepEqual(
    violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))]),
    [],
    where,
  );
}
async function shot(p, name) {
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

// Every state of the form and the gate, in both themes.
async function looks(browser, { site }, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    bypassCSP: true,
    serviceWorkers: "block",
  });
  const p = await context.newPage();
  for (const theme of ["light", "dark"]) {
    await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
    for (const [name, path] of [
      ["home", "/"],
      ["form", "/book/"],
      ["gate-chapter", "/read/2/"],
      ["gate-file", "/The-Last-Thing-I-Remember.pdf"],
      ["unlock", "/unlock/"],
      ["unsubscribe", "/unsubscribe/"],
      ["library", "/library/"],
      ["course", "/course/"],
      ["about", "/about/"],
    ]) {
      const where = `${name}-${width}-${theme}`;
      await p.goto(site + path);
      await p.evaluate(() => document.fonts.ready);
      if (await p.locator("[data-signup]").count())
        await p.locator("#signup-email").waitFor({ state: "visible" });
      if (name === "unlock") await p.locator("#unlock-email").waitFor({ state: "visible" });
      assert.equal(await p.locator("html").getAttribute("data-theme"), theme);
      assert(await fits(p), where + " overflows");
      assert.equal(await p.locator("h1").count(), 1);
      await axe(p, where);
      await shot(p, where);
    }
  }
  await context.close();
  console.log(width + "px: form, gate and link pages passed layout and axe in both themes");
}

// Signup to reading to unsubscribing, by keyboard only.
async function journey(browser, { site, mock }) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  const focused = () => p.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim());
  const press = async (id) => {
    // Reach the control with Tab, as a keyboard user would.
    for (let i = 0; i < 60; i++) {
      if ((await focused()) === id) return;
      await p.keyboard.press("Tab");
    }
    assert.fail("cannot reach " + id + " with Tab");
  };
  const says = (selector, text) =>
    p.waitForFunction(([s, t]) => document.querySelector(s).textContent.includes(t), [selector, text]);
  const link = (action, kind) =>
    `${site}/${action === "stop" ? "unsubscribe" : "unlock"}/#${action}=${mock.proof(action, "ada@example.invalid", kind).token}`;

  await p.goto(site + "/read/2/");
  await p.locator("#signup-email").waitFor({ state: "visible" });
  assert.equal(await p.isChecked("#signup-course"), false);
  await press("signup-email");
  await p.keyboard.type("not an address");
  await p.keyboard.press("Enter");
  assert.equal(mock.data.size, 0, "the browser stops a bad address");
  await p.fill("#signup-email", "");
  await p.keyboard.type("Ada@example.invalid");
  await press("signup-course");
  await p.keyboard.press("Space");
  assert.equal(await p.isChecked("#signup-course"), true);
  await p.keyboard.press("Space");
  await press("Sign up and get the book");
  assert.notEqual(
    await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle),
    "none",
  );
  await p.keyboard.press("Enter");
  await says(".signup-status", "Check your inbox");
  assert.match(await p.evaluate(() => document.activeElement.className), /signup-status/);
  await axe(p, "signup sent");

  // Opening the link does nothing on its own, so mail scanners cannot confirm.
  await p.goto(link("confirm"));
  assert.equal(new URL(p.url()).hash, "");
  assert.equal(mock.people.size, 0);
  assert.equal((await context.request.get(site + "/read/2/")).status(), 403);
  await press("unlock-go");
  await shot(p, "confirm-page");
  await p.keyboard.press("Enter");
  await says("#unlock-status", "The book is open in this browser.");
  await shot(p, "confirmed-page");
  assert.equal(
    (await context.cookies()).filter((c) => c.name === "__Host-dream_reader" && c.httpOnly && c.secure).length,
    1,
  );
  await p.click("#unlock-done .btn");
  assert.equal(await p.locator("article[data-chapter='2']").count(), 1);
  await p.goto(site + "/read/7/");
  await p.goto(site + "/library/");
  await p.waitForFunction(() => document.querySelector("audio").duration > 15);
  await p.selectOption("#speed", "1.5");
  await p.click("#forward");
  await p.waitForFunction(() => Number(localStorage.getItem("dream.position")) >= 14);
  await p.reload();
  await p.waitForFunction(() => document.querySelector("audio").currentTime >= 14);
  assert.equal(await p.inputValue("#speed"), "1.5");
  assert.equal(await p.evaluate(() => document.querySelector("audio").playbackRate), 1.5);
  for (const href of await p.locator("#book-files ~ .download").evaluateAll((all) => all.map((a) => a.href))) {
    const name = decodeURIComponent(new URL(href).pathname).slice(1);
    const file = await context.request.get(href);
    assert.equal(file.status(), 200, name);
    assert(fs.readFileSync(name).equals(await file.body()), name);
  }
  assert.equal(fs.existsSync("dist/" + mp3), false);
  // The offline cache never keeps a gated chapter.
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const cached = await p.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys())
      for (const request of await (await caches.open(key)).keys()) urls.push(new URL(request.url).pathname);
    return urls;
  });
  assert(cached.includes("/read/1/"));
  assert.deepEqual(cached.filter((path) => /^\/read\/[2-7]|Last-Thing/.test(path)), []);

  // A second device: a used link fails, asking again works, both by the page.
  const other = await browser.newContext();
  const q = await other.newPage();
  await q.goto(link("open", "book"));
  await q.click("#unlock-go");
  await q.locator("#unlock-done").waitFor({ state: "visible" });
  await other.clearCookies();
  await q.goto(site + "/about/");
  await q.goto(link("open", "book"));
  await q.click("#unlock-go");
  await q.waitForFunction(() => document.querySelector("#unlock-status").textContent.includes("already used"));
  assert.equal((await other.request.get(site + "/read/3/")).status(), 403);
  await q.fill("#unlock-email", "ada@example.invalid");
  await q.click("#unlock-form button");
  await q.waitForFunction(() => document.querySelector("#unlock-status").textContent.includes("Check your inbox"));
  await q.goto(link("open", "access"));
  await q.click("#unlock-go");
  await q.locator("#unlock-done").waitFor({ state: "visible" });
  assert.equal((await other.request.get(site + "/read/3/")).status(), 200);
  await other.close();

  // Unsubscribing keeps the book.
  await p.goto(link("stop"));
  await press("stop-go");
  await p.keyboard.press("Enter");
  await says("#stop-status", "You’re unsubscribed");
  assert.deepEqual(mock.tags("ada@example.invalid"), []);
  assert.equal((await context.request.get(site + "/read/2/")).status(), 200);
  assert.deepEqual(errors, []);
  await context.close();
  console.log("keyboard signup, second device, audiobook, downloads and unsubscribe passed");
}

// Off is the default, and a deploy preview shows the form without sending.
async function closed(browser, off, preview) {
  const context = await browser.newContext();
  const p = await context.newPage();
  await p.goto(off.site + "/book/");
  await p.waitForFunction(() => document.querySelector(".signup-status").textContent.includes("isn’t open yet"));
  assert(!(await p.locator("#signup-email").isVisible()));
  await p.goto(preview.site + "/book/");
  await p.fill("#signup-email", "ada@example.invalid");
  await p.click(".signup button");
  await p.waitForFunction(() => document.querySelector(".signup-status").textContent.includes("Nothing was sent"));
  assert.equal(preview.mock.data.size + off.mock.data.size, 0);
  await context.close();
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const q = await plain.newPage();
  await q.goto(off.site + "/read/2/");
  assert.match(await q.innerText(".signup-status"), /needs JavaScript/);
  await plain.close();
  console.log("signup off, deploy preview and no-script states passed");
}

async function emails(browser, { mock }) {
  await mock.join("bob@example.invalid", true);
  await mock.post({ action: "access", address: "bob@example.invalid" });
  await Promise.all(
    [360, 700].map(async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      const p = await context.newPage();
      for (const kind of ["confirm", "book", "access"]) {
        await p.setContent(mock.mail("bob@example.invalid", kind)[0].html);
        assert(await fits(p), kind + " email overflows at " + width);
        await axe(p, kind + " email");
        await shot(p, `email-${kind}-${width}`);
      }
      await context.close();
    }),
  );
  console.log("emails fit phone and desktop widths and passed axe");
}

(async () => {
  const { start } = await import("./netlify/dev.mjs");
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const { setup } = await import("./netlify/mock.mjs");
  const mailer = { mock: setup() };
  const [view, live, off, preview] = await Promise.all(
    ["public", "public", "off", "preview"].map((mode) => start({ mode })),
  );
  const browser = await chromium.launch();
  try {
    const results = await Promise.allSettled([
      ...widths.map((width) => looks(browser, view, width)),
      journey(browser, live),
      closed(browser, off, preview),
      emails(browser, mailer),
    ]);
    const failures = results.filter((r) => r.status === "rejected").map((r) => r.reason);
    if (failures.length) throw new AggregateError(failures, failures.length + " parts failed");
  } finally {
    await browser.close();
    await Promise.all([view, live, off, preview].map((s) => s.close()));
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
