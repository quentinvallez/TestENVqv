# Domain: unbird.be

The marketing website runs on Netlify at `unbird.be`; the app runs on Vercel at `app.unbird.be`.
`testenvqv.vercel.app` keeps working: widgets already installed on agency sites, the Mailgun
routes and webhooks, the WhatsApp webhook and Outlook lead subscriptions still point there.

DNS is at Combell. Never remove the MX, SPF (`TXT v=spf1 …`), DKIM or autodiscover records:
they carry `info@unbird.be`.

| Name | Type | Value | For |
|---|---|---|---|
| `@` | A | `75.2.60.5` | website (Netlify) |
| `www` | CNAME | `unbird.netlify.app` | website (Netlify) |
| `app` | CNAME | the value Vercel shows under Settings → Domains (e.g. `cname.vercel-dns.com`) | app (Vercel) |

## Moving the app to app.unbird.be

1. Vercel → project → Settings → Domains → add `app.unbird.be`; add the CNAME above at Combell and wait for "Valid configuration".
2. Google Cloud → Credentials → the OAuth client: add `https://app.unbird.be/api/calendar/google/callback`
   (keep the old one). On the consent screen, add `unbird.be` to the authorised domains.
3. Microsoft Entra → App registrations → Authentication → Web redirect URIs: add
   `https://app.unbird.be/api/calendar/microsoft/callback` (keep the old one).
4. Vercel → Environment Variables (Production): `APP_URL=https://app.unbird.be`,
   `TRUSTED_ORIGINS=https://testenvqv.vercel.app`, then redeploy.

From then on links in client messages, booking links, short links (`/l/<code>`), invitations and the
widget install line use `app.unbird.be`. Old links keep working on `testenvqv.vercel.app`.

## Moving the agency email to mail.unbird.be

Agencies without a connected mailbox send from `<alias>@MAILGUN_DOMAIN`, and agencies forward portal
leads to that address. Use a subdomain so the Combell records of `info@unbird.be` stay untouched.

1. Mailgun (EU) → Sending → Domains → **Add new domain** `mail.unbird.be`, region EU. Add the SPF, DKIM and
   two MX records it shows at Combell for `mail` (not for `@`), then **Verify**.
2. Receiving → **Create route**: match recipient `.*@mail.unbird.be`, forward to
   `https://app.unbird.be/api/channels/email/inbound`. Keep the route for `mail.encore-plus.be`.
3. Sending → Webhooks (domain `mail.unbird.be`): **Permanent failure** →
   `https://app.unbird.be/api/channels/email/events`.
4. Vercel (Production): `MAILGUN_DOMAIN=mail.unbird.be`, `MAILGUN_OLD_DOMAINS=mail.encore-plus.be`, redeploy.

New emails then leave from `@mail.unbird.be` and Settings shows the new inbox address; mail to the old
`@mail.encore-plus.be` addresses still reaches the right agency. Ask agencies that forward to the old
address to switch, then drop it from `MAILGUN_OLD_DOMAINS` and Mailgun.
