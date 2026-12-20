# Dream Remnant

[Production](https://dreamremnant.netlify.app/) · [Netlify deploys](https://app.netlify.com/projects/dreamremnant/deploys) · [Team billing](https://app.netlify.com/teams/epsilon-records/billing)

## Develop and verify

Use Python 3.11+ with its standard library. Run from a clean checkout. Only `dist/` is published. Use a range-capable HTTP server to test MP3 seeking. Node.js and Playwright are needed only for browser tests.

```sh
python3 build.py
npx --yes http-server@14.1.1 dist -a 127.0.0.1 -p 18743 -c-1
# In another terminal, with Playwright available
node test.cjs
node test.cjs https://dreamremnant.netlify.app
```

For isolated test dependencies, install `playwright@1.66.1` with npm into a temporary directory, run its `node_modules/.bin/playwright install chromium` and set NODE_PATH to that directory’s node_modules. Tests use disposable profiles and synthetic entries. They compare downloads byte for byte with this checkout, so test production against the deployed commit.

## Edit and release

- Edit lesson copy, quiz answers, sources and daily prompts in `lessons.py`. Check claims against primary research and health guidance. Preserve the separation between evidence, anecdotes and optional exercises.
- Edit page templates and the download allowlist in `build.py`. The reader uses the published Markdown manuscript split at level-two headings. Treat repository copy as trusted input. Keep all private notes, backups and drafts outside the repository and publish directory.
- Edit styles and interactions in `web/`. The illustration is an optimized edition of the supplied generated railway scene. Fontsource DM Sans and Newsreader are self-hosted with their OFL licenses. The public reading cache gets a new version from content hashes. Close old tabs to activate updates. Audio and downloads require a connection.
- Journal version 1 uses one date per entry in localStorage. Keep schema validation and migration tests together. Never collect entries, tags or text in telemetry. Browser storage may disappear. Export before resets. Imports skip existing dates.
- Review a pull request, test, then merge into master. Netlify builds from GitHub using `netlify.toml`. Verify HTTPS, downloads and browser tests after publication. If necessary restore the last working deploy in Netlify and revert the offending commit by PR. Keep auto recharge off. Check remaining included team credits before merges and pause publishing if exhausted. No paid extras, secrets or custom DNS are required.
