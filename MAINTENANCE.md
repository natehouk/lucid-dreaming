# Dream Remnant

[Production](https://dreamremnant.org/) · [Netlify deploys](https://app.netlify.com/projects/dream-remnant/deploys) · [Team billing](https://app.netlify.com/teams/epsilon-records/billing)

## Develop and verify

Use Python 3.11+ with its standard library. Run from a clean checkout. Only `dist/` is published. Use a range-capable HTTP server to test MP3 seeking. Node.js and Playwright are needed only for browser tests.

```sh
python3 build.py
npx --yes http-server@14.1.1 dist -a 127.0.0.1 -p 18743 -c-1
# In another terminal, with Playwright available
node test.cjs
node test.cjs https://dreamremnant.org
```

For isolated test dependencies, install `playwright@1.66.1` with npm into a temporary directory, run its `node_modules/.bin/playwright install chromium` and set NODE_PATH to that directory’s node_modules. Tests use disposable profiles and synthetic entries. They compare downloads byte for byte with this checkout, so test production against the deployed commit.

## Edit and release

- Edit lesson copy, quiz answers, sources and daily prompts in `lessons.py`. Check claims against primary research and health guidance. Preserve the separation between evidence, anecdotes and optional exercises.
- Edit page templates and the download allowlist in `build.py`. The reader uses the published Markdown manuscript split at level-two headings. Treat repository copy as trusted input. Keep all private notes, backups and drafts outside the repository and publish directory.
- Edit styles and interactions in `web/`. The site uses the classic Epsilon design language, with Space Grotesk and JetBrains Mono for the interface and Newsreader for long-form prose. All fonts are self-hosted with their OFL licenses. The light theme is the default and the toggle stores a dark preference. The public reading cache gets a new version from content hashes. Close old tabs to activate updates. Audio and downloads require a connection.
- The full book is free. Keep every chapter and download open at its current URL. Only the planned €99 course is paid. The signup forms in `signup/` are not published. Read `signup/README.md` first.
- Journal version 1 uses one date per entry in localStorage. Keep schema validation and migration tests together. Never collect entries, tags or text in telemetry. Browser storage may disappear. Export before resets. Imports skip existing dates.
- Review a pull request, test, then merge into master. Netlify builds from GitHub using `netlify.toml`. Verify HTTPS, downloads and browser tests after publication. If necessary restore the last working deploy in Netlify and revert the offending commit by PR. Keep auto recharge off. Check remaining included team credits before merges and pause publishing if exhausted. No paid extras or repository secrets are required.

## Domain and HTTPS

The production project is [dream-remnant](https://app.netlify.com/projects/dream-remnant/domain-management). Its primary hostname is `dreamremnant.org`. Keep the existing nameservers. Once the registrar confirms activation and delegation, configure external DNS using [Netlify’s instructions](https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/).

- Point `@` to `apex-loadbalancer.netlify.com` using ALIAS, ANAME or flattened CNAME. If unsupported, use **only** an A record to `75.2.60.5` for the apex web target.
- Point `www` by CNAME to `dream-remnant.netlify.app`. Preserve email, verification and unrelated records.
- In Domain management, verify both hosts and check automatic certificate issuance. Confirm HTTPS enforcement once the certificate covers both names. Netlify pairs the apex and www domains and redirects to the primary. Check that `https://www.dreamremnant.org/library/` reaches `https://dreamremnant.org/library/` and that HTTP upgrades to HTTPS.
- If the team has reached its credit limit, wait for the next included allowance. Confirm the balance before triggering one master deploy. Check the live sitemap and run the production tests above. Browser storage is origin-specific, so export a journal before changing hosts.
