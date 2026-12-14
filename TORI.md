# Tori web pilot

A mobile-first public social feed for Suriname, forked from Jumble (MIT; see LICENSE).
Mijn mensen uses Jumble's Nostr following feed. Discovery is separate. Posts are public.
No private circles or chat in the pilot. Public relays may retain copies after delete requests.

Run locally with Node 24.24: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`, then `npm run dev`.
Run `npm run build` and `npm test` before deploying. On Netlify, deploy from Git using the
included configuration. No production domain or search indexing in this preview.

Before opening the pilot: verify signing, post creation and following with two disposable
accounts on a designated test relay; supply a curated local discovery feed, verify reporting
and moderation, and test per-post WhatsApp link cards. Default HTML has generic Tori
metadata; it is not a verified per-post WhatsApp preview. Do not test with private content.
