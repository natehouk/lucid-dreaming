# Dream Remnant

[Production](https://dreamremnant.org/) · [Netlify deploys](https://app.netlify.com/projects/dream-remnant/deploys) · [Team billing](https://app.netlify.com/teams/epsilon-records/billing)

## Develop and verify

Use Python 3.11+ with its standard library. Run from a clean checkout. Only `dist/` is published. The signup and the gated part of the book run as Netlify functions, which need Node.js 22.12+ and `@netlify/blobs`. Playwright and axe-core are needed only for browser tests.

```sh
python3 build.py
python3 validate_seo.py
npm ci && npm test
# The site with the real functions and mocked Kit, Resend and storage. Prints emails, sends nothing.
node netlify/dev.mjs 18743
# In another terminal, with Playwright and axe-core available
node test.cjs
node signup.test.cjs
node test.cjs https://dreamremnant.org
```

For isolated test dependencies, install `playwright@1.66.1` and `axe-core` with npm into a temporary directory, run its `node_modules/.bin/playwright install chromium` and set NODE_PATH to that directory’s node_modules. Tests use disposable profiles and synthetic entries. They compare downloads byte for byte with this checkout, so test production against the deployed commit.

## Edit and release

- Edit lesson copy, quiz answers, sources and daily prompts in `lessons.py`. Check claims against primary research and health guidance. Preserve the separation between evidence, anecdotes and optional exercises.
- Edit page templates and the download allowlist in `build.py`. The reader uses the published Markdown manuscript split at level-two headings. Treat repository copy as trusted input. Keep all private notes, backups and drafts outside the repository and publish directory.
- Edit styles and interactions in `web/`. The site uses the classic Epsilon design language, with Space Grotesk and JetBrains Mono for the interface and Newsreader for long-form prose. All fonts are self-hosted with their OFL licenses. The light theme is the default and the toggle stores a dark preference. The public reading cache gets a new version from content hashes. Close old tabs to activate updates. Audio and downloads require a connection.
- Chapter 1, the reading notes, lessons, practice, journal and archive downloads are open. Chapters 2 to 7, the PDFs, EPUB, MP3 and manuscript are free with the newsletter. `build.py` writes them to `gated/`, never to `dist/`, and `dreamremnant-book.mjs` checks access. `validate_seo.py` fails if gated text or files reach `dist/`. Read [newsletter/README.md](newsletter/README.md) before changing the signup. Only the planned €99 course is paid. Gated chapters are not available offline.
- Journal version 1 uses one date per entry in localStorage. Keep schema validation and migration tests together. Never collect entries, tags or text in telemetry. Browser storage may disappear. Export before resets. Imports skip existing dates.
- Review a pull request, test, then merge into master. Netlify builds from GitHub using `netlify.toml`. Verify HTTPS, downloads and browser tests after publication. If necessary restore the last working deploy in Netlify and revert the offending commit by PR. Keep auto recharge off. Check remaining included team credits before merges and pause publishing if exhausted. No repository secrets are required. The signup needs the Netlify settings listed in `newsletter/README.md`.

## Domain and HTTPS

The production project is [dream-remnant](https://app.netlify.com/projects/dream-remnant/domain-management). Its primary hostname is `dreamremnant.org`. Keep the existing nameservers. Once the registrar confirms activation and delegation, configure external DNS using [Netlify’s instructions](https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/).

- Point `@` to `apex-loadbalancer.netlify.com` using ALIAS, ANAME or flattened CNAME. If unsupported, use **only** an A record to `75.2.60.5` for the apex web target.
- Point `www` by CNAME to `dream-remnant.netlify.app`. Preserve email, verification and unrelated records.
- In Domain management, verify both hosts and check automatic certificate issuance. Confirm HTTPS enforcement once the certificate covers both names. Netlify pairs the apex and www domains and redirects to the primary. Check that `https://www.dreamremnant.org/library/` reaches `https://dreamremnant.org/library/` and that HTTP upgrades to HTTPS.
- If the team has reached its credit limit, wait for the next included allowance. Confirm the balance before triggering one master deploy. Check the live sitemap and run the production tests above. Browser storage is origin-specific, so export a journal before changing hosts.
