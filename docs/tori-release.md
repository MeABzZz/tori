# Tori release and rollback guide

**Production:** [jointori.app](https://jointori.app/) on Cloudflare Pages. GitHub is the source of record. Netlify and the historical pilot instructions are not production targets.

## Development and checks

Use the Node version pinned in `.nvmrc`. Run `npm ci`, `npm run lint`, `npm test`, `npm run build`, `npx --no-install tsc -p tsconfig.tori-auth.json`, and `node --test scripts/tori-release-source.test.mjs`.

Keep real credentials out of the repo. Start with the example env files and use disposable accounts and separate D1 state for auth tests. Staging must use its own callback origin and database. If it shares an auth provider project with production, test only with designated accounts and do not change shared provider settings as part of testing.

## Ship a GitHub artifact, not a local build

1. Review changes in a PR against the default branch. Wait for lint, tests, and the web build to pass. The commit-bound preview package runs on eligible same-repository PRs and on pushes to the default branch. PR artifacts are for review only, never production.
2. After merging, find the successful **Commit-bound Tori preview package** job for the exact default-branch commit you intend to ship. Download its artifact, extract to an empty folder and verify it against the reviewed SHA: `node scripts/tori-release-source.mjs verify DIST SHA`. Do not edit the archive or replace it with a local build.
3. Deploy that artifact to isolated Cloudflare staging. Check the database and migration state before applying anything. Never replay the initial migration against production just because a migration ledger is absent.
4. Smoke-test both email and Google sign-in, returning accounts, profile completion, Tori-only search, follow/unfollow and in-app notifications, profile photo uploads, feed and news cards, and reload/update on an installed iPhone app. Use test accounts. Leave anonymous funnel analytics off in production unless separately approved and checked.
5. With release approval, promote the same verified artifact. Merging a PR does **not** publish it. Record the GitHub SHA, successful workflow run, current Cloudflare deployment and prior rollback deployment. An approved manual promotion of the exact CI artifact is currently supported. A protected production deployment environment and restricted Cloudflare credentials are the target, not a gate currently enforced by this workflow.
6. Check the live homepage, `/tori-release.json`, public auth status, directory, service worker, and the `/api/tori-update/` refresh shortcut. Confirm that any legacy routing overlays do not replace the new worker or callback.

## Rollback

On a confirmed regression, use the previously recorded Cloudflare deployment, not a fresh local ZIP. Re-check the app, public auth status, and release manifest. Treat database changes and legacy overlays as separate rollback decisions: do not rerun migrations, change bindings, or restore an overlay blindly.

## Additional references

- [Signup measurement](tori-signup-funnel.md)
- [Historical production reconciliation](recovery/production-reconciliation.md), a checkpoint, not current rollout authority
- [Historical web pilot](recovery/web-pilot.md), not current deployment or login instructions
