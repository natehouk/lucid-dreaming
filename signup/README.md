# Signup markup (not published)

`newsletter.html` and `course-interest.html` are ready to place, but nothing on the site can deliver a signup yet. `build.py` does not read this folder, and `validate_seo.py` fails if a rendered page contains an email field or a reference to the endpoint.

## Why it cannot go live yet

The fleet endpoint `/api/v1/epsilon` exists in the `madebyepsilon` repository (`netlify/functions/epsilon.mjs`). As written, it cannot serve Dream Remnant:

- It answers only same-origin requests on `https://madebyepsilon.com`. A post from `dreamremnant.org` gets 403.
- It accepts only `source: "homepage"`. Unknown fields are rejected with 400.
- It applies one Kit tag, `EPSILON_TAG_ID`, and its emails are sent as Made by Epsilon.
- Dream Remnant is a static Netlify site with no functions, so the path does not exist here.

## What it needs

1. **Kit tags**, created by the owner: one for the Dream Remnant newsletter and one for course interest. Check that no automation starts from them.
2. **Endpoint support.** Either extend the shared function to accept this origin and the two sources, mapping each to its tag, or deploy the same function on this site. The first option also needs CORS handling and `connect-src https://madebyepsilon.com` in the `netlify.toml` Content-Security-Policy. The second keeps the request same-origin and needs no policy change, but adds functions, storage and secrets to this project.
3. **Server-side settings** held in Netlify, never in this repository: the Kit key, the Resend key, the signup secret and the tag IDs. The full list is in `madebyepsilon/newsletter/README.md`.
4. **Confirmation and welcome emails** in Dream Remnant wording, a verified sender, and the confirm and unsubscribe page those emails link to.
5. **A small script** that shows the form, posts JSON, and writes the result to the status line. The site policy has `form-action 'none'`, so a plain form post is blocked by design. The current request body is:

   ```json
   { "action": "signup", "source": "homepage", "address": "reader@example.com", "locale": "en" }
   ```

   The `data-signup` values in the markup are proposed new `source` names. They do not work today.
6. **A privacy update** on `/about/` naming Kit and Resend, and owner approval of the form copy.

## Publishing

Complete the list, test a signup, confirmation and unsubscribe with a spare address, then insert the markup from `build.py` and change the validator guard in the same pull request. Keep the book ungated: no download or chapter may depend on a signup.
