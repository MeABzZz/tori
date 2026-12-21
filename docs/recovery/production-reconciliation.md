# Tori production reconciliation

**Not a deploy branch.** This branch starts from `tori-pilot-launch-prep` at `523a173`. That source does not include the Google login, current directory, or all other behavior on jointori.app. Do not connect this branch to production or roll back the production app to this commit.

## Verified state, December 21, 2026

- Cloudflare Pages deployment `dfadd322-e05e-4ede-92c2-5e05634cf96f` is aliased to jointori.app. Pages lists the deployed static files and Functions routes, not a source download.
- The separate `tori-feed-label` Worker serves the static signup wording and accumulated feed updates. Version `bd06db85` is live. This overlay does not replace the Pages auth handler.
- Production status reports public email sign-in and Google enabled. The authoritative auth table has two active identities at this checkpoint. Identities are not necessarily completed profiles. No records or credentials were copied.
- The tested aggregate funnel patch is in this directory. It has not been applied to production. Its acceptance criteria and rollout checks are included in the patch.

## Restore source parity before changing production login

1. Locate the original production checkout (or CI artifacts and the matching uncommitted source) for the Pages deployment. A compiled upload bundle may help validate staging, but does not by itself restore editable source to GitHub. Do not export secrets or production database contents.
2. Put recovered source on a separate branch. Reconcile the live static changes, then reproduce the current production behavior in a preview: Google, email code, existing-session recovery, profile setup, directory, updates and follows.
3. Rebase the funnel onto that source. Validate the actual Google submit handler and the production schema on a staging database. Verify the completion counter on first profile creation only, reload and sign-in do not double count, and the app is functional when metrics fail. Enable the counters in production only after those checks.
4. Adopt a GitHub-owned release branch and build from a recorded commit for every release, including partial static overlays. Keep a preview and rollback reference with each deployment. Treat the recovered live build, not this reconciliation PR, as the parity reference.

## Recovery candidate and release rule

This branch now contains a reconstructed Pages backend, not the original source
identified above. A production replacement remains blocked until the recovered
build meets parity. GitHub Actions can package a **preview only** archive. Use
the run matching the reviewed commit, not a ZIP built from a laptop or cloud
workspace. The archive includes the runtime Worker, routes and a commit/payload
manifest. Validate the unmodified artifact by running:

    node scripts/tori-release-source.mjs verify DIST REVIEWED_COMMIT_SHA

The comparison detects payload changes, not a forged artifact from an untrusted
source. Download only from the matching successful run in this repository.

Staging uses only isolated credentials and a fresh D1 database, with all
migrations applied in order. Set `TORI_AUTH_ORIGIN` to the exact HTTPS preview
origin and allowlist its `/api/tori-auth/oauth/callback` on the staging Supabase
project. Use the configured Turnstile site key and verify that Supabase Attack Protection is on. Supabase verifies OTP CAPTCHA tokens once; do not store the widget secret in Cloudflare.
Enable the released flags only in staging: `TORI_AUTH_ENABLED=1`,
`TORI_PUBLIC_SIGNUP=1`, `TORI_GOOGLE_ENABLED=1`, and
`TORI_FUNNEL_ENABLED=1`. Keep secret values out of GitHub source and logs.

Before promoting any recovery build, independently check public signup by email
and Google end to end, an existing user's account on another device, the
Tori-only directory, follow list persistence and follow notifications, the news
and events overlays, and iOS PWA refresh. Do not substitute the mock provider
tests for real staging sign-in. The follow routes, in-app inbox and existing news/event cards have been rebuilt.
Real relays, providers, styling, and iOS refresh are still staging checks.

A later production cutover must use the reviewed commit through a protected
GitHub production environment with the only CI deployment credential; retain
an immutable release tag, preview result, and prior Cloudflare release for
rollback. Disable ad-hoc dashboard uploads for normal deployers during that
cutover. Cloudflare account admins can still bypass CI until account permissions
are changed; the packaging check alone does not prevent manual Cloudflare
uploads. No Cloudflare permissions or production routes are changed in this PR.
