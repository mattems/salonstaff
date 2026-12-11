# D-56 Turnstile only when a code is asked for

**Status:** Accepted (2026-12-12). Changes where Turnstile is checked (D-41, section 6).

**Problem.** The website ran Turnstile's check as soon as a page with a code form loaded, and again
straight after every use. When Turnstile wanted a tick, people saw an unticked box at the bottom of
the sign-in card, on the screen for entering the code (where it's only needed to send a new code),
and at the bottom of the account page whether or not they changed anything. Pressing "Send me a
code" without ticking it waited 20 seconds, with nothing to say why, then answered "We couldn't
check you're a person". Passing at sign-in carried over nowhere: each token is good once.

## Decision

- **The check runs when the button is pressed** (`useHumanCheck()` in
  `apps/web/src/components/human-check.tsx`), and is taken down as soon as it answers. Each form has
  its own, just above its button. If Turnstile wants a tick, the box shows there with "Tick the box
  to show you're a person.", and the form waits for the person instead of giving up after 20
  seconds (Turnstile gives up itself if they never tick).
- **Signed-in accounts aren't asked.** `POST /v1/me/email` and `POST /v1/me/mobile` no longer need a
  token. Instead one account may ask for 5 codes an hour and 10 a day across the two
  (`LIMITS.accountCodesPerHour`, `accountCodesPerDay`), on top of the per-IP and per-address limits
  and the line-type lookup. The app is held to it too.
- Sign-in codes and Google or Apple sign-in on the website still need a token.

## Why

Matt: the box showed where it wasn't needed and never seemed to know he'd already passed. A signed-in
person has already passed Turnstile and verified a mobile or email to get in. A script could skip
Turnstile by leaving out `Origin` anyway (T-17), so a cap per account stops a signed-in script from
sending code after code better than Turnstile did, whatever addresses it uses.
