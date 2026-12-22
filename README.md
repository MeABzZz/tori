# Tori

Tori is a Dutch-language social app for Suriname. Follow your people, share a tori, and choose which news and event sources appear in your feed.

**[Open Tori](https://jointori.app/)** · [Release and rollback guide](docs/tori-release.md) · [Brand assets](brand/)

The web app is the supported product, including installation to your phone’s Home Screen. Posts are public Nostr events; public relays can keep copies. Tori’s directory and in-app search are scoped to Tori.

## Run locally

Use the Node version pinned in [`.nvmrc`](.nvmrc).

```sh
git clone https://github.com/MeABzZz/tori.git
cd tori
ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
npm run dev
```

The local app can run signed out without a production auth provider. See the [release guide](docs/tori-release.md) for the full checks, isolated Cloudflare staging setup, and deployment steps.

## Repository map

| Path | What lives here |
| --- | --- |
| `src/` | Web UI, feed, search and client-side app logic |
| `server/` and `functions/` | Tori’s server logic and Cloudflare request handlers |
| `migrations/` | D1 database migrations |
| `public/` and `brand/` | Runtime assets and reusable brand files |
| `scripts/` and `.github/workflows/` | Build, test and release tooling |
| `docs/` | Current release guide and historical records |

Cloudflare Pages serves production. The Netlify config is for a legacy static preview, not a production deployment target. The inherited desktop and Android tooling is retained for upstream compatibility, not a separate Tori launch.

## Contribute

Open PRs against the default branch. Run `npm run lint`, `npm test`, and `npm run build`. Never commit real credentials or use production accounts or data for local tests.

Tori is an MIT-licensed fork of [Jumble](https://github.com/CodyTseng/jumble). See [LICENSE](LICENSE) and [the original Jumble documentation](docs/upstream-jumble.md) for upstream credits and tooling.
