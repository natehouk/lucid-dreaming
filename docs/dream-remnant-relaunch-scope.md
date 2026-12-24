# Dream Remnant relaunch — scope, audit and plan

Orca item 906 · owner: Nathaniel Houk · repo: `natehouk/lucid-dreaming` (site directory
`dreamremnant.org`)

Status: **scope only**. This document plans the relaunch. It does not publish marketing
claims or deploy to production. The companion design preview
([`web/preview/`](../web/preview/), route `/preview/`, `noindex`) is a sketch for owner
review and uses draft, placeholder copy.

---

## 1. Audit

### 1.1 Framework and build

- A hand-written Python **standard-library static site generator**: `build.py` renders
  every page from an inline template, `lessons.py` holds course content, and
  `The-Last-Thing-I-Remember.md` is split at `##` headings into the online book.
- No framework, no `package.json`, no build dependencies. `python3 build.py` writes
  `dist/`; only `dist/` is published.
- Hosting: **Netlify**, build command `python3 build.py`, publish `dist/`, driven by
  `netlify.toml`. `www` 301s to the apex `dreamremnant.org`.
- `web/` is copied verbatim into `dist/` (fonts, CSS, JS, icons, service worker).
- Continuous checks: `python3 validate_seo.py` (metadata, JSON-LD, sitemap, robots,
  `llms.txt`, `llms-full.txt`, `humans.txt`, Netlify headers) and `test.cjs`
  (Playwright browser journeys at 1440px and 375px).

### 1.2 Current structure (23 indexable pages, 2 `noindex` tools)

| Area | Routes | Notes |
| --- | --- | --- |
| Home | `/` | Hero + first three lessons + book feature + safety aside |
| Course | `/learn/`, `/learn/1..8/` | 8 lessons, each with an exercise, a quiz and sources |
| Practice | `/practice/` | 30-day checklist, `.ics` export |
| Library | `/library/` | Book, audio and 11 downloads |
| Book (online) | `/read/1..8/` | Manuscript split into 8 chapters |
| Local tools | `/journal/`, `/progress/` | Browser-only, `noindex` |
| About | `/about/` | Author, privacy, educational-use note |
| 404 | `/404.html` | Branded, `noindex` |

### 1.3 Content and book/course material present

- **The Last Thing I Remember** in six editions already in the repo: combined
  book+journal PDF, print PDF, ePUB, MP3 narration, Markdown manuscript, cover PNG.
- **Dream Journal** (fillable PDF + Markdown), the source **Lucid Dreaming** PPTX and
  Keynote, and the **The Single Halting Code** case-study PDF.
- 8 written lessons and a 30-day practice.
- The whole guide is currently **free and ungated**; there is no paid tier, no email
  capture, no price, and no waitlist anywhere on the site.

### 1.4 Newsletter, Kit and analytics

- **No newsletter form, Kit integration or analytics on dreamremnant.org.** The privacy
  page explicitly states: *no tracking pixels, no third-party analytics, no journal
  uploads*.
- The wider Epsilon estate already runs a newsletter: `madebyepsilon.com` posts to a
  shared endpoint `/api/v1/epsilon`, backed by **Kit** (list + confirmation) and
  **Resend** (double opt-in email); `epsilonrecords.com` links the same Kit flow. This is
  the obvious integration to reuse rather than standing up a new list.
- Consequence for the funnel: measurement must be **privacy-preserving** (Kit subscriber
  and tag counts, Netlify request logs, optional self-hosted analytics only after a
  privacy-policy update). No third-party pixels without an owner decision.

### 1.5 Branding — Dream Remnant today vs. classic Epsilon

| Token | Dream Remnant (current) | Classic Epsilon (`epsilonrecords.com`, `madebyepsilon.com`) |
| --- | --- | --- |
| Ground | Night `#081524` (dark default) | Warm cream `#fff6df`; label site tints ground from the accent |
| Accent | Moon gold `#f3c47d` | Lime `#c6f432` (label) / `#cafe38` (studio); highlight red `#ff5534` |
| Ink | Cream `#fff5e3` | Near-black `#101110` / `#19152b` |
| Type | Newsreader (serif) + DM Sans | Space Grotesk + JetBrains Mono |
| Borders | 1px hairlines | 2px solid black, everywhere |
| Depth | Soft shadows, dark image hero | Hard offset shadows (`5px 5px 0`), flat panels |
| Mark | Crescent moon + gold spark, night scene | Lime chip with black border, moon mark on the studio site |

The classic Epsilon system is a **token block** (shared design source) plus one accent per
product; ground, type, borders and shadows are family-wide. Dream Remnant is already
listed as a product on `madebyepsilon.com` under Research, so the relaunch should plug
into that family system rather than invent a parallel one.

### 1.6 SEO, accessibility and performance

- **SEO is already strong**: canonical URLs, Open Graph/Twitter cards, `@graph` JSON-LD,
  sitemap, `robots.txt` that explicitly allows AI crawlers, and both `llms.txt` and
  `llms-full.txt`. Validation enforces one `<h1>`, no skipped heading levels, alt text
  with dimensions, unique titles/descriptions.
- **Accessibility baseline is good**: skip link, visible focus, semantic landmarks,
  `prefers-reduced-motion`, a light/dark toggle, ARIA on the menu and status messages.
  Gaps to close in the redesign are contrast (lime is not text-safe; gold on night needs
  checking), a transcript for the audio, and larger hit targets.
- **Performance**: `dist/` is ~24 MB, dominated by media — MP3 6.7 MB, combined PDF
  3.4 MB, print PDF 3.2 MB, Keynote 2.7 MB, ePUB 2.6 MB, cover PNG 2.6 MB. The hero
  `railway.webp` is 304 KB. The **Keynote/PPTX source files do not belong in the public
  download set**; the cover PNG should ship as WebP/AVIF. HTML/CSS/JS are small.

### 1.7 Conversion today

There is essentially no funnel: every visitor is offered everything for free, with no
next step to capture, warm or monetise. The strongest existing assets (the finished book,
the 8-lesson course, the recall tools) are not sequenced into a journey.

---

## 2. Redesign plan — classic Epsilon branding, Dream Remnant identity

Goal: keep the Dream Remnant voice, night-sky subject and moon mark, but express them in
the classic Epsilon neobrutalist system so the site looks and feels like the rest of the
studio.

### 2.1 Design system

1. **Adopt the Epsilon token block** rather than a bespoke palette. Set a Dream Remnant
   product accent; change nothing else about the family chrome (borders, shadows, radii,
   spacing, focus ring `#8040ff`).
2. **Palette** (proposal, see the preview):
   - ground `#fff6df` warm cream; surface `#ffffff`; ink `#19152b` (Dream Remnant night,
     barely purple-shifted from the studio's `#101110`);
   - primary accent **lime `#c6f432`** (Epsilon classic);
   - secondary accent **moon gold `#f3c47d`** retained on night panels, keeping the Dream
     Remnant signature;
   - sparing highlight `#ff5534` for one emphasised word.
3. **Type**: Space Grotesk for UI and headings, JetBrains Mono for meta/labels. Decision
   needed: keep **Newsreader for long-form chapter prose** (better reading comfort, retains
   the guide's editorial character) or go fully Epsilon. The preview uses Space Grotesk
   throughout to show the most "Epsilon" version.
4. **Mark**: keep the crescent/moon line mark, placed on a lime chip with a 2px black
   border and hard shadow (the Epsilon product-mark pattern). The night railway hero can
   stay as an inner panel, framed like a poster rather than a full-bleed background.
5. **Components**: 2px black borders, hard offset shadows, flat cards, uppercase mono
   eyebrows, one primary CTA per screen, night "panel" blocks for course and signup.

### 2.2 Accessibility (WCAG 2.2 AA)

- Never set lime as text on cream; use ink on lime, or lime text only on night.
- Verify gold-on-night and ink-on-cream contrast, and keep the purple focus ring.
- 44px minimum targets; keyboard-operable menu and theme toggle; visible state on the
  active nav item.
- Add a **transcript** for the narration and captions/notes for audio controls.
- Keep reduced-motion handling and one `<h1>` per page; the validator already enforces
  heading order and alt dimensions.

### 2.3 SEO

- Preserve the existing technical SEO and validation gate; do not regress it.
- Extend `llms.txt`/`llms-full.txt` to describe only **shipped** pages (free chapter,
  book delivery, course) once they exist. The preview stays out of both.
- Add `Book`/`Offer` schema when pricing is approved, an FAQ block on the course page
  using **approved** copy only, and stronger internal linking between chapters, lessons
  and the free-chapter landing page.
- Keep a single canonical origin and the AI-crawler policy.

### 2.4 Performance

- Remove `Lucid Dreaming.pptx` and `.key` from the published downloads (they are source
  material, not reader editions) or move them to a separate archive repo.
- Re-encode the cover PNG to WebP/AVIF with explicit dimensions; keep the WebP hero and
  lazy-load media; consider `preload="none"` on the audio element.
- Budget: HTML+CSS+JS < 100 KB compressed, LCP < 2.0 s on a mid-range phone.

### 2.5 Conversion paths

- One primary action per page. Home → free chapter → book signup → course waitlist.
- Persistent but unobtrusive "Get the book" CTA; footer newsletter field;
  no aggressive pop-ups or exit-intent dark patterns.

---

## 3. Funnel plan

Value ladder: **free chapter → newsletter-gated limited book → €99 course**, with a
validation gate before any expensive production (full course, audiobook).

### 3.1 Step 1 — Free chapter (acquisition)

- Keep chapter 1 of *The Last Thing I Remember* free, public and indexable, on a focused
  landing page (`/start/`) with the existing chapter readable in place.
- Primary CTA: "Get the full guide" (email). Secondary: read the next lesson.
- No email required to read, exactly as today.

### 3.2 Step 2 — Newsletter-gated limited book (list + lead magnet)

- Visitor submits email to the **shared Epsilon/Kit endpoint** (`/api/v1/epsilon` pattern
  already used by `madebyepsilon.com`), with double opt-in via Resend.
- On confirmation, deliver the **limited edition of the full book in HTML, PDF and ePUB**.
  Open decision: define "limited" precisely. Two sensible readings:
  1. the complete guide without the course's expanded exercises and reading notes; or
  2. the complete guide but without the private journal / recall tooling.
  The owner should choose one before build; either keeps the course as the upgrade.
- Delivery options, cheapest first: Kit's built-in email delivery; a thank-you page
  (`/book/`) with direct downloads; or a tokenised link. Do not rely on hiding URLs alone.
- The limited edition is generated from the existing manuscript and editions, so this is
  a packaging and permissions job, not new writing.

### 3.3 Step 3 — €99 course (revenue)

- Course page sells the full, structured version: expanded lessons, checkpoints,
  feedback, and the deep material already hinted at in the lessons.
- Price: **€99 one-time** (owner-set). Consider an early-bird price for pre-orders.
- No full course production before validation (below).

### 3.4 Validation before production

- Instrument only what is needed: Kit subscriber counts and tags, plus a pre-order or
  refundable-reservation signal. No third-party pixels unless the owner approves a
  privacy-policy change.
- Proposed gate (owner to confirm numbers and window):
  - **Course**: 300 confirmed subscribers **and** 30 refundable pre-orders / deposits
    (or 60 explicit "would pay €99" responses) within 60 days.
  - **Audiobook**: only if 25+ listeners pre-order, else stay synthetic (Piper) or skip.
- On signup, ask two questions: willingness to pay (€49 / €79 / €99 / €149) and the top
  expected outcome. Record answers as Kit tags/fields.
- If the gate fails, keep the free chapter + newsletter book running and revisit the
  course later. Nothing expensive is produced.

### 3.5 Copy guardrails

- No efficacy, medical or outcome claims. Keep the existing "education only, sleep comes
  first" framing.
- All funnel copy is draft until the owner approves it; the preview marks every offer as
  planned/placeholder.

---

## 4. Phased plan

| Phase | Scope | Output | Gate |
| --- | --- | --- | --- |
| **0 — this PR** | Audit + plan + design preview | `docs/dream-remnant-relaunch-scope.md`, `/preview/` (`noindex`) | Owner reviews design and funnel |
| **1 — Brand shell** | Adopt Epsilon tokens across home + shared chrome; keep content | Design migration on a branch, deploy preview | Owner approves branding + type decision |
| **2 — Free chapter + list** | `/start/` landing; Kit/Resend double opt-in; limited book delivery; privacy update; `llms.txt` update | Working capture + delivery | Kit endpoint access; "limited edition" definition |
| **3 — Course page** | Course sales page + waitlist / refundable pre-order; validation dashboard (Kit counts) | Validated intent | 60-day gate met |
| **4 — Production** | Build course and limited editions; audiobook decision | Paid course live | Owner sign-off on claims and price |

Rollback: every phase is a normal pull request; Netlify keeps the previous deploy, and the
current stylesheet/chrome can stay behind the branch until the owner is happy.

### 4.1 First PR (this one) — design preview

Small, isolated and safe:

- `web/preview/index.html`, `preview.css`, `preview.js` — a self-contained, `noindex`
  preview at `/preview/`, **not linked from any production page, nav or sitemap**.
- `web/preview/fonts/` — OFL-licensed Space Grotesk and JetBrains Mono (licence included).
- `docs/dream-remnant-relaunch-scope.md` — this document.
- `validate_seo.py` — adds `/preview/` to `NOINDEX_PATHS` so the preview is explicitly
  `noindex` and excluded from the sitemap.

### 4.2 Local checks for the first PR

```sh
python3 build.py            # regenerate dist/
python3 validate_seo.py     # 24 HTML pages must pass
node test.cjs               # existing browser journeys (Playwright)
```

Preview-specific check (Playwright, no horizontal overflow, one `<h1>`, mock form):

```sh
npx --yes http-server@14.1.1 dist -a 127.0.0.1 -p 18744 -c-1
# in another shell, with Playwright available:
node /path/to/preview-check.cjs
```

Run all checks **before** pushing. Do not merge to `master` without owner review; Netlify
deploy previews are fine, production is not.

---

## 5. Decisions and blockers for the owner

1. **Branding**: approve the classic Epsilon direction (cream + lime + 2px black borders)
   and decide whether Newsreader stays for long-form chapter prose.
2. **"Limited edition" definition**: which of the two readings in §3.2 is intended, and
   does any currently free chapter become gated? This affects trust and SEO.
3. **Kit / Resend**: access to the shared endpoint, the Dream Remnant list/segment, the
   confirmation sender, and who owns sending. Verify double opt-in and GDPR wording.
4. **Analytics stance**: the privacy page currently forbids third-party analytics. Confirm
   that Kit counts + Netlify logs are enough, or approve a self-hosted option and a
   privacy-policy update.
5. **Validation thresholds and mechanism**: confirm the numbers in §3.4 and the
   pre-order/payment path (Stripe vs. Kit commerce), including refunds.
6. **Audiobook**: budget and whether to keep the synthetic Piper narration.
7. **Claims**: approve all funnel copy; none is published by this scope.

Until 2–5 are answered, Phases 2–4 stay blocked. Phase 1 (brand shell) can proceed on
owner approval of 1.
