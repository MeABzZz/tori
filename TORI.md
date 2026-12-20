# Tori web pilot source

A mobile-first public social feed for Suriname, forked from Jumble (MIT; see LICENSE).
Mijn mensen uses Jumble's Nostr following feed. Discovery is separate. Posts are public.
No private circles or chat in the pilot. Public relays may retain copies after delete requests.

Run locally with Node 24.24: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`, then `npm run dev`.
Run `npm run build` and `npm test` before deploying. On Netlify, deploy from Git using the
included configuration. This branch is the web pilot source, not a mirror of the live Cloudflare deployment. The public app is [jointori.app](https://jointori.app/).

Before opening the pilot: verify signing, post creation and following with two disposable
accounts on a designated test relay; supply a curated local discovery feed, verify reporting
and moderation, and test per-post WhatsApp link cards. Default HTML has generic Tori
metadata; it is not a verified per-post WhatsApp preview. Do not test with private content.

## Everyday accounts
- The preview puts the existing Google option first and moves key, extension and remote-signer choices under advanced sign-in. The inherited Google route runs through the upstream signer service; new accounts still require a key-backup step. This is not Tori-managed email signup.
- Launch target: verified email plus one-time code, username, and session recovery on a new device. Keep guest reading public and place existing Nostr keys under advanced sign-in. No passwords or raw signing keys should be collected by the static preview.
- Account recovery must recover the same Nostr identity, not generate a fresh public key at each login. Select an audited signer and document custody/trust, recovery, export, and revocation before enabling signups. Test two people and two devices against a staging relay before opening it up.

## Brand system
- Use the approved centered-dot wordmark. Use self-hosted Sora Bold for key headings and Inter for body and controls. See [Brand Guide v1.1](brand/05-Guidelines/Tori-Brand-Guide.pdf).
- Light surfaces: warm cream `#F4F3EC` and soft white `#FCFBF5`. Dark surfaces: charcoal `#151519` and raised `#242429`. Use lime `#C6F94A` on charcoal and dark green `#518000` on light for contrast.
- Tab accents, buttons, and focus rings use one shared palette. Do not restore the upstream custom accent picker or override the tokens from browser storage. Light/dark/system preferences still work.

## Inviting friends
- Home surfaces “Nodig vrienden uit” before the feed and in the signed-out welcome. People
  can share the current preview link through WhatsApp, their phone's share sheet, or copy.
  Tori neither requests contacts nor sends messages directly.
- This is preview sharing, not an account invitation. Local pilot access and revocable,
  single-use signup invites belong to the future authenticated flow. Keep public viewing separate.
