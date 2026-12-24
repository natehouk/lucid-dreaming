# Dream Remnant relaunch — scope, audit and plan

Orca item 906 · owner: Nathaniel Houk · repo: `natehouk/lucid-dreaming` (site directory
`dreamremnant.org`)

Status: **phases 2 and 3 built on PR #12, not merged or deployed to production. Signup is off
until the owner approves the wording and adds the settings.**

### Owner decisions, 24 December 2026

1. The preview design in the classic Epsilon branding is **approved** and now applies to
   the whole site. Newsreader stays for long-form prose.
2. **Chapter 1 is free and open.** The rest of the book is free in exchange for a newsletter
   signup: chapters 2 to 7 online, plus the PDF, EPUB and audiobook. This corrects the
   earlier instruction the same day that the whole book stays ungated.
3. The **€99 course** is the only paid product. Lessons, the 30-day practice and the journal
   stay open.
4. The signup is approved for building, with its own Kit tag and an optional course-interest
   box. The owner sees the form and email text before anything goes live.

The separate `/preview/` page is gone now that the real pages carry the design.

---

## 1. Audit (before the relaunch)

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
- At the time of the audit the whole guide was **free and ungated**, with no paid tier,
  email capture, price or waitlist.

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
  3.4 MB, print PDF 3.2 MB, Keynote 2.7 MB, ePUB 2.6 MB, cover PNG 2.6 MB. The old hero
  image was 304 KB and is no longer used. HTML/CSS/JS are small.

### 1.7 Conversion today

There is no paid offer and no way to hear about one. The book, lessons and recall tools
were not sequenced into a journey.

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
   - sparing highlight for one emphasised word: `#ff5534` on night, `#f04a28` on cream
     because the original is only 2.95:1 there.
   - light is the default; the existing toggle keeps a dark theme on the night ground.
3. **Type**: Space Grotesk for UI and headings, JetBrains Mono for meta and labels,
   Newsreader for lesson and chapter prose. The preview file itself used Space Grotesk for
   its chapter excerpt; the owner decision to keep Newsreader wins.
4. **Mark**: the crescent line mark on a lime chip with a 2px border and hard shadow. The
   night railway hero is not part of the approved design. It remains the social image.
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

- Preserve the existing technical SEO, structured data, redirects and validation gate.
- `/course/` is an ordinary `WebPage`. Add `Offer` markup only once the course is on sale.
- Keep a single canonical origin and the AI-crawler policy.

### 2.4 Performance

- All existing download URLs keep working. The book files show the signup page until unlocked.
- Later option: offer a lighter cover image beside the PNG.
- Budget: HTML+CSS+JS < 100 KB compressed, LCP < 2.0 s on a mid-range phone.

### 2.5 Reader paths

- Home leads to the lessons and chapter 1, then to the signup for the full book and to the
  course page.
- No pop-ups. The only gate is on chapters 2 to 7 and the book files.

---

## 3. Funnel plan

**Chapter 1 and lessons → newsletter signup for the full book, optional course interest → €99 course.**

### 3.1 Open to everyone

Chapter 1, the reading notes, `/learn/`, `/practice/`, `/journal/`, the standalone dream journal,
the slides and the case study.

### 3.2 Newsletter signup for the rest of the book

Built on this site at `/api/v1/dreamremnant`, following the double opt-in used by
`madebyepsilon.com`. Confirming the email opens chapters 2 to 7 and the book files with a signed
cookie. Course interest is a separate, unticked box with its own Kit tag. Unsubscribing keeps the
book. Setup, settings and failure handling are in
[`newsletter/README.md`](../newsletter/README.md).

### 3.3 €99 course

`/course/` says the course is planned at €99 and is not on sale. It has no checkout,
pre-order, curriculum or date, because none of those has been decided.

### 3.4 Validation before production

- Measure only confirmed Kit subscribers and tags. No third-party pixels or analytics.
- The earlier proposal of 300 confirmed subscribers within 60 days as a go-ahead for
  production still needs an owner decision. Pre-orders are not offered.

### 3.5 Copy guardrails

- No efficacy, medical or outcome claims. Keep "education only, sleep comes first".
- No invented curriculum, dates or testimonials.

---

## 4. Phased plan

| Phase | Scope | Status |
| --- | --- | --- |
| **1. Scope** | Audit, plan and design preview | Done, design approved |
| **2. Site** | Epsilon design on every page and a `/course/` page | Built on PR #12 |
| **3. Signup** | Book gate, signup, emails and privacy update | Built on PR #12, off. Needs owner approval and setup |
| **4. Course** | Contents, date, payment and refund terms, then production and sale | Needs owner decisions |

Rollback: every phase is a normal pull request, and Netlify keeps the previous deploy.
After the first signup, use `drain` instead: see [`newsletter/README.md`](../newsletter/README.md).

### 4.1 Local checks

```sh
python3 build.py
python3 validate_seo.py
npm ci && npm test
node netlify/dev.mjs 18743
# In a second terminal, once the server is running and Playwright is available
node test.cjs
node signup.test.cjs
```

`test.cjs` covers every route, the menu, both themes, contrast of the main text pairs,
reduced motion and layouts at 360, 768 and 1440 px.

---

## 5. Open owner decisions

1. **Signup**: approve the form and email copy, create the two Kit tags and add the settings.
   Decide whether the book files and their history stay readable in the public repository.
2. **Course**: contents, opening date, payment provider and refund terms.
3. **Go-ahead threshold** for producing the course.
4. **Audiobook**: keep the synthetic narration or fund a human one.
