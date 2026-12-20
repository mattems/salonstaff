# Runbook: Cloudflare Access for the admin portal

The admin portal is behind Cloudflare Access: before anyone sees it, Cloudflare has them sign in with Google, and lets in only the addresses on the policy's list. This is free for up to 50 people. Each person needs a Google account for their address: a Gmail address, or a Google account made for another address. Signing in is as strong as that account, so it should use a passkey or security key for 2-Step Verification.

Since 2026-12-20. Before that Cloudflare emailed a one-time PIN, which made the portal only as safe as the inbox.

Access must be in place **before the first deploy of the admin portal**, so the hostname is never reachable without it.

Labels in the Cloudflare and Google dashboards change from time to time; the names below may differ slightly.

## One time: turn on Zero Trust
1. Cloudflare dashboard, your account → **Zero Trust**.
2. Choose a team name, e.g. `salonstaff`, giving the team domain `salonstaff.cloudflareaccess.com`.
3. Choose the **Free** plan. It may ask for a payment method even though the price is $0.

## One time: Google as the login method
1. **Google Cloud console**, the project with the app's Google sign-in → **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.** Name: `Cloudflare Access – admin portal`. Make a new client for this, not one of the app's.
2. **Authorised JavaScript origins:** `https://salonstaff.cloudflareaccess.com`.
   **Authorised redirect URIs:** `https://salonstaff.cloudflareaccess.com/cdn-cgi/access/callback`, exactly: https, no trailing slash.
3. **Zero Trust → Settings → Authentication → Login methods** (in the newer dashboard, **Integrations → Identity providers**) **→ Add → Google.** Paste the client ID and secret straight in; they're kept only there. Leave **Email claim** and **OIDC claims** blank. Turn **PKCE** on if it's offered.
4. Use its **Test** button: it should show your address.

## Per environment: protect the hostname
1. **Access → Applications → Add an application → Self-hosted.**
2. Name: `Admin`. Session duration: 12 hours.
3. Add a public hostname: `admin.salonstaff.com.au`. The hostname does not need to exist yet.
4. **Login methods:** **Google** only (untick **One-time PIN**), with **Instant Auth** on so it goes straight to Google.
5. Add a policy. Name: `Staff`. Action: **Allow**. Include: **Emails**, then each staff member's address. Require: **Login Methods → Google**, so an emailed PIN can't get in even if that method is ticked again. No Exclude.
6. Save.
7. Open the application again and copy its **Application Audience (AUD) tag**.

`Staff` must be the application's **only** policy. Allow policies don't combine: passing any one of them lets someone in, so a second one (Everyone, a whole domain, Bypass, Service Auth) undoes this one.

## Tell the API
The API checks every admin request against two values. Neither is a secret. They go in `apps/api/cloudflare.config.ts`, in `productionVars`:

```jsonc
"ACCESS_TEAM_DOMAIN": "salonstaff.cloudflareaccess.com",
"ACCESS_AUD": "<the AUD tag>"
```

Until both are set, the admin API refuses every request. The API reads only the email address Access verified, not how they signed in, so changing the login method needs no code change.

## Check it works
1. Open the admin hostname in a private window. You should go straight to Google, not Cloudflare's "enter your email" page.
2. Sign in with a Google account whose address is on the list.
3. If the address is on the Staff list, the portal opens. Otherwise it says why not.

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" https://admin.salonstaff.com.au/
```

That should print `302` and an address on the team domain.

## Day to day
- **Let someone in or remove them:** edit the policy's Include list (they need a Google account for that address). Then add or remove them as staff: [add-a-staff-member.md](add-a-staff-member.md).
- **Sign someone out everywhere:** Zero Trust → the application → revoke their session.
  That stops the portal, but a token they already hold keeps working if sent straight to the API
  until it expires (12 hours at most). To cut someone off at once, remove them on the portal's Staff screen (or
  `bun db:staff`): the API checks the staff list on every request.
- **Changed the application or team name?** The AUD tag or team domain changes with it. Update `cloudflare.config.ts`. A new team name also changes the redirect URI: update the Google client.
- **Lost or leaked the client secret?** In the Google client, add a new secret, paste it into the Google login method in Zero Trust, then delete the old one in Google.

## If the portal says…
| Message | Meaning |
|---|---|
| Google: `redirect_uri_mismatch` | The Google client's redirect URI isn't exactly `https://<team domain>/cdn-cgi/access/callback`. |
| Cloudflare refuses after Google sign-in | That Google account's address isn't on the policy's Include list. |
| "This request did not come through Cloudflare Access" | The hostname isn't behind Access, or you called the API directly. |
| "The Cloudflare Access token is not valid for the admin portal" | `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` doesn't match the application. |
| "…@… is not staff" | Their address passed Cloudflare Access but has no staff record. Add them on the portal's Staff screen: [add-a-staff-member.md](add-a-staff-member.md). The address must match exactly the Google account they signed in with. |
| A plain "Something went wrong" on every admin request | The two values above are missing. The API's log says so. |
