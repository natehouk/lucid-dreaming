# Dream Remnant newsletter and book access

Signup on dreamremnant.org, **off by default**. It follows the double opt-in used by madebyepsilon.com, on its own path, storage and Kit tags.

1. A form posts an address to `/api/v1/dreamremnant`. Resend sends one confirmation email with a 12-hour link.
2. The link opens `/unlock/`. Nothing happens until the reader presses the button, so mail scanners cannot confirm.
3. Confirming records consent, sets the reading cookie, tags the person in Kit and sends the book email with a link for another device.

## What is gated

| Open | With the newsletter |
| --- | --- |
| Chapter 1, reading notes, lessons, practice, journal, slides, case study | `/read/2/` to `/read/7/`, both book PDFs, EPUB, MP3, Markdown manuscript |

`build.py` writes gated pages and files to `gated/`. Only `dreamremnant-book.mjs` bundles that folder. It checks the cookie on every request, and without one answers 403 with the signup page at the same address. Previews and any unexpected state keep the book closed.

**With the signup off, new visitors cannot get the gated part of the book at all.** The form is replaced by a line saying signup isn’t open yet. Turn the signup on in the same deploy that publishes the gate.

## The switch

| `DREAMREMNANT_MODE` | Signup form | Signups | Confirmation links already sent | New links for readers | Book links, cookies, unsubscribe |
| --- | --- | --- | --- | --- | --- |
| unset, or anything else | hidden | refused | paused | refused | work |
| `controlled` | hidden | one rehearsal address | that address only | that address only | work |
| `public` | shown | everyone | work | sent | work |
| `drain` | hidden | refused | work | sent | work |

Netlify applies a change after a new production deploy. Deploy previews show the form for review but never accept an address, whatever the variables say.

## Settings

Set these on the Netlify **dream-remnant** project, **Production** context, **Functions** scope. Never put values in the repository, logs or tickets.

| Name | Secret | Value |
| --- | --- | --- |
| `DREAMREMNANT_MODE` | no | See above. |
| `DREAMREMNANT_SIGNUP_SECRET` | yes | 32 random bytes as unpadded base64url (43 characters), used nowhere else. Changing it locks out every reader and breaks unsubscribe links. |
| `DREAMREMNANT_TAG_ID` | no | Numeric ID of the Kit tag for the newsletter. |
| `DREAMREMNANT_COURSE_TAG_ID` | no | Numeric ID of the Kit tag for course interest. Must differ. |
| `DREAMREMNANT_FROM` | no | Sender, at `dreamremnant.org` or `epsilonrecords.com`. Replies go there, so it needs a mailbox. |
| `KIT_API_KEY` | yes | Kit V4 key with `subscribers:read` and `subscribers:write`. |
| `RESEND_API_KEY` | yes | Sending access, limited to the sender’s domain. |
| `DREAMREMNANT_TEST_ADDRESS` | no | `controlled` only. One lowercase address. |
| `DREAMREMNANT_CLEAR_UNTIL` | no | `controlled` only. UTC ISO time, at most one hour ahead. |

Kit tags to create, with these suggested names: **Dream Remnant newsletter** and **Dream Remnant course interest**.

## Access

- **Links** are signed, bound to one action and one reader, and work once. Confirmation links last 12 hours and book links 7 days. The proof sits after the `#`, so it never reaches a server log.
- **Cookie** `__Host-dream_reader` is signed, lasts 180 days and holds only an expiry and a random value. It cannot be revoked for one person, and someone could copy it from their own browser.
- **Another device:** `/unlock/` sends a new link to a confirmed address. The page answers the same for every address, and looks the address up only after replying.
- **Unsubscribe** removes both tags and leaves the cookie and `/unlock/` working. Someone who stops before ever confirming gets no more confirmation emails.
- **Limits** per rolling hour: 100 requests in total, 10 per client and 3 per address.

## Who gets mail

| Kit record at signup | Result |
| --- | --- |
| None, active or inactive | Confirmation, then tag and book. An inactive record is logged as `dreamremnant_inactive_review`, because Kit has no API to activate it. |
| Cancelled | Confirmation and book, no change in Kit. Logged as `dreamremnant_kit_review`. This differs from madebyepsilon.com, which sends nothing. Here that would lock out anyone who ever left another Epsilon list. |
| Bounced or complained | No mail, no changes |

Send the newsletter only to the newsletter tag, never to all subscribers, because the Kit account is shared. Kit’s own unsubscribe is respected.

## Reliability

- The Netlify Blobs store `dreamremnant-readers` holds one encrypted record per reader, named by a keyed hash. Addresses are erased when the work ends. Consent times and choices stay. Never delete the store.
- `dreamremnant-retries` runs every five minutes with backoff up to an hour. If Kit is down, confirmed readers still get the book and enrollment retries for 7 days. After that, signing up again repeats the confirmation. New confirmation emails wait for Kit, for up to 12 hours.
- Logs contain event names only. `dreamremnant_retry` is normal if occasional. `dreamremnant_expired_review` means mail or enrollment did not finish. `dreamremnant_rejected_review` means Resend refused a message. `dreamremnant_unavailable`, `dreamremnant_book_unavailable` and `dreamremnant_retry_unavailable` mean a function failed.

## Going live

Each step needs owner approval.

1. Approve the form and the emails in this folder.
2. Create the two Kit tags. Check that no automation, sequence or incentive email starts from them or from any new subscriber.
3. In Resend, verify the sender’s domain and keep open and click tracking off. Click tracking would expose the private part of the links.
4. Add the settings with `DREAMREMNANT_MODE=public`, then merge PR #12, so the gate and the form go live in one deploy. For a rehearsal first, use `controlled` in a quiet hour: other visitors cannot sign up during it. Post `{"action":"signup","source":"home","address":"SPARE ADDRESS","course":false}` from the browser console on dreamremnant.org.
5. Sign up with a spare address. Check both emails, the tags, chapter 2, the audiobook, `/unlock/` on a second device and unsubscribe.

To stop signups later, use `drain`. Once anyone has signed up, do not restore a deploy from before the signup: unsubscribe links, tag removal and address clean-up would stop. To reopen the book to everyone, open a pull request that makes `dreamremnant-book.mjs` serve every request, and leave the other functions in place.

No live Kit, Resend or Netlify Blobs behaviour has been verified yet. `npm test` and `node signup.test.cjs` run offline with mocks.
