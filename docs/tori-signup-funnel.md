# Signup funnel

- Visit: first rendering of the signed-out Tori home in the browser tab session.
- Signup start: first time a visitor chooses the Tori email or Google method in
  the tab session. This also includes returning people who use a signed-out
  browser, so the two anonymous counts are not precise unique visitors or a
  linked cohort.
- Completed profile: only after the first-name onboarding form succeeds. The
  existing authentication session and signed public profile metadata are
  checked transiently. One boolean on the existing account ensures at most
  one count. Email/provider login and signing alone never count as success.

The metrics table contains only Suriname-local day, step and aggregate count.
It does not contain IPs, names, email addresses, referrers, Nostr public keys,
provider IDs, or per-visitor IDs. Two browser markers store only the constant
string "1" for the tab. GPC and DNT are respected. A blocked request or
unavailable database does not block account creation.

## Deploy and read

1. Rebase only these changes onto the exact production source and verify the
   active D1 binding/schema. Do not deploy the old invite-only branch. Reuse the
   live OAuth form and call markToriSignupStep('signup_start') from its submit
   handler without changing auth navigation or Turnstile. This baseline predates
   the newer Google form.
2. Apply the migration to staging. Deploy the updated Pages auth worker and
   app together, enable TORI_FUNNEL_ENABLED=1 only in the intended environment,
   and verify the visitor step, email and Google starts, profile completion once
   across devices, existing sign-in, and the off switch. Configure a Cloudflare
   rate-limit rule against repeated anonymous POSTs to the signup-funnel route
   before production enablement; do not write per-IP analytics data into D1.
   Confirm request-body logging is disabled for auth endpoints including profile
   completion.
3. Read in the private D1 console, not by making an API public:

       SELECT day,
         sum(CASE WHEN step='visit' THEN total ELSE 0 END) AS visits,
         sum(CASE WHEN step='signup_start' THEN total ELSE 0 END) AS starts,
         sum(CASE WHEN step='profile_complete' THEN total ELSE 0 END) AS completed
       FROM tori_signup_funnel
       WHERE day >= date('now', '-3 hours', '-14 days')
       GROUP BY day
       ORDER BY day DESC;

Counters are operational estimates, not advertising attribution. Consent controls,
bots, repeat tabs and offline requests can affect them. Completions are not matched
to individual visits or sources.
