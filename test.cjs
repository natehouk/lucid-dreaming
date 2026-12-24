// Run with Playwright and a Chromium browser installed. Only synthetic data.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const base = process.argv[2] || "http://127.0.0.1:18743";
const routes = [
  ...fs.readFileSync("dist/sitemap.xml", "utf8").matchAll(/<loc>(.*?)<\/loc>/g),
].map((m) => new URL(m[1]).pathname);
async function run(browser, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(7500);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("dialog", (d) => d.accept());
  const visit = async (path) => {
    const r = await p.goto(base + path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200, path);
    await p.evaluate(() => document.fonts.ready);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path + " overflow at " + width,
    );
    assert.equal(await p.locator("h1").count(), 1);
    const canonical = "https://dreamremnant.org" + path;
    assert.equal(await p.locator('link[rel="canonical"]').getAttribute("href"), canonical);
    assert.equal(await p.locator('meta[property="og:url"]').getAttribute("content"), canonical);
  };
  assert.equal(routes.length, 17);
  for (const path of routes) await visit(path);
  for (const path of ["/journal/", "/progress/", "/unlock/", "/unsubscribe/"]) {
    await visit(path);
    assert.match(await p.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
  }
  await p.click("#theme");
  await visit("/");
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  if (width <= 1080) {
    await p.click("#menu");
    assert.equal(await p.getAttribute("#menu", "aria-expanded"), "true");
    await p.keyboard.press("Escape");
    assert.equal(await p.getAttribute("#menu", "aria-expanded"), "false");
    assert.equal(await p.evaluate(() => document.activeElement.id), "menu");
    await p.keyboard.press("Enter");
  }
  await p.click("nav a");
  await p.click(".row");
  await p.click('[data-answer="0"]');
  await p.click('[data-answer="1"]');
  await visit("/practice/");
  assert.equal(await p.locator(".day").count(), 30);
  await p.check(".day input >> nth=0");
  const getFile = async (selector) => {
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.click(selector),
    ]);
    return fs.readFileSync(await file.path());
  };
  assert.match((await getFile("#calendar")).toString(), /COUNT=30/);
  await visit("/read/8/");
  await p.click("#bookmark");
  await visit("/progress/");
  assert.match(await p.innerText("#progress"), /1 \/ 8 lessons · 1 \/ 30 days/);
  assert.match(await p.innerText("#progress"), /Saved section 8/);
  await visit("/library/");
  if (width > 900) {
    const files = await p
      .locator("[download]")
      .evaluateAll((els) => els.map((e) => e.href));
    assert.equal(files.length, 6);
    for (const url of files) {
      const path = decodeURIComponent(new URL(url).pathname).slice(1);
      const response = await context.request.get(url);
      assert.equal(response.status(), 200);
      assert(fs.readFileSync(path).equals(await response.body()), path);
    }
  }
  // Without the reading cookie every gated address shows the signup page.
  assert(!(await p.locator("#player").isVisible()));
  for (const path of [
    ...[2, 3, 4, 5, 6, 7].map((n) => `/read/${n}/`),
    "/read/2",
    "/The-Last-Thing-I-Remember-and-Dream-Journal.pdf",
    ...["pdf", "epub", "mp3", "md"].map((x) => "/The-Last-Thing-I-Remember." + x),
  ]) {
    const response = await context.request.get(base + path);
    assert.equal(response.status(), 403, path);
    assert.match(await response.text(), /data-signup="gate"/, path);
  }
  await visit("/journal/");
  for (const date of ["2026-01-01", "2026-01-02"]) {
    await p.click("#new");
    await p.fill("[name=date]", date);
    await p.fill("[name=title]", "<svg onload=alert(1)>");
    await p.fill("[name=tags]", "rain, Rain");
    await p.selectOption("[name=lucid]", "Yes");
    await p.click("form .btn");
  }
  assert.equal(await p.locator("#entries svg").count(), 0);
  assert.match(await p.innerText("#stats"), /rain × 2/);
  assert.match(await p.innerText("#stats"), /Lucid · 2 of 2/);
  await p.click("summary");
  await p.click("text=Edit");
  await p.fill("[name=title]", "Edited");
  await p.click("form .btn");
  const backup = await getFile("#export");
  await p.click("summary");
  await p.click("text=Delete");
  assert.equal(await p.locator("details").count(), 1);
  for (const buffer of [Buffer.from('{"version":1,"entries":[{}]}'), backup]) {
    await p.setInputFiles("#file", {
      name: "backup.json",
      mimeType: "application/json",
      buffer,
    });
    await p.waitForTimeout(150);
    if (buffer !== backup)
      assert.match(await p.innerText("#notice"), /Invalid/);
  }
  await p.fill("#search", "Edited");
  assert.equal(await p.locator("details").count(), 1);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await visit("/read/8/");
  assert.deepEqual(errors, []);
  await context.close();
  console.log(
    width + "px passed all routes, interactive journeys and offline reading",
  );
}
// The page must work and stay navigable before or without the scripts.
async function noScript(browser) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    javaScriptEnabled: false,
  });
  const p = await context.newPage();
  await p.goto(base + "/");
  assert(await p.locator("nav a").first().isVisible());
  assert(!(await p.locator("#menu").isVisible()));
  await context.close();
}
// Contrast of the main text pairs in both themes, plus motion preferences.
async function themes(browser) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const p = await context.newPage();
  await p.goto(base + "/");
  for (const theme of ["light", "dark"]) {
    const ratios = await p.evaluate((name) => {
      document.documentElement.dataset.theme = name;
      const css = getComputedStyle(document.documentElement);
      const light = (token) => {
        let hex = css.getPropertyValue(token).trim().slice(1);
        if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
        const [r, g, b] = [0, 2, 4].map((i) => {
          const v = parseInt(hex.slice(i, i + 2), 16) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a, b) => {
        const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      return [
        ["--ink", "--ground", 4.5],
        ["--ink", "--surface", 4.5],
        ["--soft", "--ground", 4.5],
        ["--soft", "--surface", 4.5],
        ["--on-accent", "--accent", 4.5],
        ["--moon", "--night", 4.5],
        ["--pop", "--ground", 3],
        ["--focus", "--ground", 3],
        ["--line", "--ground", 3],
      ].map(([a, b, min]) => [a, b, min, ratio(a, b)]);
    }, theme);
    for (const [a, b, min, value] of ratios)
      assert(value >= min, `${theme} ${a} on ${b}: ${value.toFixed(2)}`);
  }
  assert.equal(
    await p.locator(".btn").first().evaluate((el) => getComputedStyle(el).transitionDuration),
    "0s",
  );
  await context.close();
  console.log("contrast, reduced motion and no-script navigation passed");
}
(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all([
      ...[1440, 768, 360].map((width) => run(browser, width)),
      noScript(browser),
      themes(browser),
    ]);
  } finally {
    await browser.close();
  }
})();
