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
