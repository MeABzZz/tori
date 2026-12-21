# Tori release checklist

Tori is the Suriname-first, Dutch-language social app at https://jointori.app/.
This is a fork of [Jumble](https://github.com/CodyTseng/jumble), built on Nostr.
Upstream license and attributions remain in place.

## Local checks

Use the version pinned in `.nvmrc`. Run `npm ci`, `npm run lint`,
`npm test`, `npx --no-install tsc -p tsconfig.tori-auth.json`, and
`node --test scripts/tori-release-source.test.mjs`.
With browser auth off, `npm run dev` can exercise the signed-out app without
calling a provider. Use isolated test accounts and a fresh D1 database for
signup tests; do not test with a production identity or a real user's OTP.

## Ship from the reviewed GitHub commit

1. Open a PR, run local checks, then inspect GitHub checks for the exact commit.
   Keep existing Cloudflare production serving while verification runs.
2. Use the **Commit-bound Tori preview package** for source-backed testing.
   Download the artifact associated with that commit, unzip into an empty
   directory, and verify it: `node scripts/tori-release-source.mjs verify DIST SHA`.
   Do not edit the archive or use a manually compiled substitute.
3. Deploy the verified artifact to a separate preview environment, with
   preview D1 and a test identity. Verify Supabase CAPTCHA settings and the exact callback allowlist before enabling public signup. Apply numbered migrations
   to a fresh staging database only; inspect the existing ledger and schema
   before planning any production migration. Never rerun 0001 against
   production by assuming Cloudflare migrations were tracked.
4. Verify email and Google signup and return sign-in, profile completion once,
   roster-scoped search, concurrent follow/unfollow, notifications, public profile
   photo upload, feed/news cards, install and reload on iPhone Safari, and rollback.
   Check that the legacy `/api/tori-update/` refresh page and its script return
   the expected content, not the app shell or a redirect loop. Use the exact
   reviewed archive for all evidence.
5. Only after parity is demonstrated: use the protected production release
   flow, record commit, preview, deployment and rollback IDs, and smoke test
   both sign-in methods without changing credentials. Confirm any legacy Worker
   overlay on `/sw.js` serves the updated offline worker; API callbacks must go
   to the network, including from an installed app with an older cache. Treat exact GitHub
   provenance as a release requirement. See [recovery notes](recovery/production-reconciliation.md)
   for the remaining Cloudflare permission setup and the current restriction
   against promoting this candidate.

Analytics are aggregate-only and off by default. See [signup measurement](tori-signup-funnel.md).
News and event cards link to original public sources and do not claim to be
official publisher accounts. Logos identify the sources; the archived dataset
contains only public titles, links and dates, not article bodies.
