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
