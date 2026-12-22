> Historical pilot snapshot. Do not use this page for current sign-in or deployment. See the [release guide](../tori-release.md).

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

## Everyday accounts
- The preview puts the existing Google option first and moves key, extension and remote-signer choices under advanced sign-in. The inherited Google route runs through the upstream signer service; new accounts still require a key-backup step. This is not Tori-managed email signup.
- Launch target: verified email plus one-time code, username, and session recovery on a new device. Keep guest reading public and place existing Nostr keys under advanced sign-in. No passwords or raw signing keys should be collected by the static preview.
- Account recovery must recover the same Nostr identity, not generate a fresh public key at each login. Select an audited signer and document custody/trust, recovery, export, and revocation before enabling signups. Test two people and two devices against a staging relay before opening it up.

## Brand system
- Use the approved A wordmark. Interface typography: Inter Variable (self-hosted, SIL OFL); the wordmark is custom artwork, not live text.
- Light surfaces: warm cream `#F4F3EC` and soft white `#FCFBF5`. Dark surfaces: charcoal `#151519` and raised `#242429`. Use lime `#C6F94A` on charcoal and dark green `#518000` on light for contrast.
- Tab accents, buttons, and focus rings use one shared palette. Do not restore the upstream custom accent picker or override the tokens from browser storage. Light/dark/system preferences still work.

## Inviting friends
- Home surfaces “Nodig vrienden uit” before the feed and in the signed-out welcome. People
  can share the current preview link through WhatsApp, their phone's share sheet, or copy.
  Tori neither requests contacts nor sends messages directly.
- This is preview sharing, not an account invitation. Local pilot access and revocable,
  single-use signup invites belong to the future authenticated flow. Keep public viewing separate.

## Invite-only email pilot (staging)

This uses Cloudflare Pages Functions and D1, with Supabase Auth delivering and
verifying email codes via configured SMTP (e.g. Resend). Do not deploy this as
a ZIP in the Pages dashboard: establish a staging build with Pages Functions,
using Git integration or Wrangler. Do **not** replace the existing public
direct-upload demo with this branch; it does not contain its later artwork.

1. Create a dedicated pilot Supabase project. Disable public user creation,
   keep email auth enabled, set six-digit codes with a short lifetime, and
   edit the Magic Link email template to include `{{ .Token }}` (no link).
   Configure SMTP and a verified Tori-controlled From address. Provision each
   approved tester under Authentication → Users with their consent, using
   administrative Create user rather than Send invitation; don't send them a
   password. The app always submits `create_user: false`. Test a rejected
   address with the live provider before inviting anyone.
2. Apply `migrations/0001_tori_auth.sql` to an isolated D1 database and bind it
   as `TORI_DB`. For each tester, insert into `tori_invites.email_hash` the lowercase
   hex SHA-256 of their trimmed lowercase email address, with no trailing newline.
   Hashes are private allowlist data, not anonymous identifiers. Set `TORI_AUTH_ORIGIN` to the exact staging HTTPS origin
   (no trailing slash), `TORI_SUPABASE_URL` to the dedicated project URL,
   `TORI_SUPABASE_PUBLIC_KEY` to its publishable key, and set
   `TORI_KEY_ENCRYPTION_KEY` as a server-only Pages secret (a random base64
   encoded 32-byte key, not the Supabase API key). Keep an encrypted backup of
   this key apart from the D1 backups. Never put any secret in a VITE_ variable.
3. Build with `VITE_TORI_EMAIL_AUTH=1` and enable `TORI_AUTH_ENABLED=1` at
   runtime only on staging. Confirm ordinary guest reading still works;
   confirm a code is actually delivered, a separate browser recovers the
   same public key, a follow and a text post propagate to a second account on a
   designated test relay, and logout prevents signing from that browser.
4. Invite a small cohort only after that check. This pilot provisions users by
   email, not by country, so only approve addresses from known local testers.
   Before any public release, implement fresh-auth key export and account
   deletion, add automated expiry cleanup for `tori_sessions` and `tori_rate`,
   and run an independent security review and backup/restore drill. For a
   pilot takedown, revoke the invite, set the identity's `disabled` flag and revoke its sessions.
   For a pilot email change, keep the same Supabase UUID; deleting and
   re-creating the provider user generates a new identity.

Tori hosts the Nostr signing key and can sign on the user's behalf. This is
not self-custody. The isolated backend holds encrypted keys and only returns
signed social events, never private keys. An expiring random cookie ties the
browser to the verified account; only its hash is stored. Email accounts in
this pilot support public profile/follow/text/reply features, not encrypted DMs,
private lists, zaps, or uploads that require non-pilot signing kinds. Existing
advanced Jumble signers are unchanged. Social posts and profiles go to Nostr
relays; the email address does not.

### Pre-invite acceptance checklist

Keep email sign-in off on the public origin until the staging checks pass. The staging
sign-in dialog makes a live availability check; a green status only proves the app
can access its configuration and D1 migration, not that inbox delivery works.

- Build with `VITE_TORI_EMAIL_AUTH=1` on the staging target only. Check
  `GET /api/tori-auth/status` returns HTTP 200 and `{"enabled":true}`. Confirm
  the regular preview does not expose the email entry point.
- With two test mailboxes you control, request codes, see the branded From address
  and six digits, then sign in. Try an unapproved address, wrong code and previously
  used code. A request should not disclose who was invited.
- Use made-up nicknames only. Complete “Profielnaam opslaan” and confirm the
  name is visible on the other account. Check an email cannot be saved as the
  first public display name. No invite should imply that posts stay private.
- Test A posts and follows B; B sees, replies and can report A's synthetic test
  post. Use synthetic content only on the designated test relay and inspect relay
  destinations before broadcasting. Record where reports go and who handles them.
- Recover A from a clean second browser using email, compare the public key and
  verify that the saved name and follows are still present. Sign out on A's
  first browser, confirm that browser can no longer publish and that the new
  session still works. Revoke a disposable user in D1 and verify an existing
  session immediately stops signing.
- Share a disposable post to WhatsApp and open it signed out. Confirm guest
  reading, recovery and supported install paths on real iOS and Android.
  Do not count a preview card for the homepage as proof of per-post cards.

This build keeps existing advanced Nostr login for people who already control a
key; it does not make the underlying public relays a private invite-only network.
The email pilot does not offer public signup, Google-created accounts or local
account creation from its sign-in dialog.
