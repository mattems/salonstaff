# D-59 Finding and deleting Google Play's test accounts

**Status:** Accepted (2026-12-12). Replaces "keep them and ignore them" (2026-12-09). Google
sign-in now makes a salon's account, so the rule looks for salon accounts with no salon (D-61).

**Problem.** Every Android upload to a Play testing track runs Google's pre-launch report: a robot
uses the app on Google's test phones, signs in with Google (a made-up Gmail address such as
`bessiepratt.48213@gmail.com`) and leaves an account behind, Not set up, sometimes with a profile
started in Melbourne VIC 3000. The reports stay on (free crash and accessibility testing), so the
accounts keep coming. Staff deleted them one at a time from each person's page.

## Decision

- **The admin portal lists them on Play test accounts** (`GET /admin/v1/play-test-accounts`) and
  deletes the ones staff tick in one go (`DELETE /admin/v1/play-test-accounts`, `users:delete`, a
  passkey for action `user.delete_play_test`). Before the passkey, the dialog lists every account
  that will go (email, joined, profile state, last sign-in address and user agent), not a count.
  Each is deleted as deleting a person is and audited as `user.deleted` with the reason and
  `play_test_account: true`.
- **An account is the robot's only if every sign is there** (`playTestAccountOf` in
  `packages/shared/src/play-test-accounts.ts`):
  - a Gmail address, signing in with Google and nothing else;
  - Not set up: no verified mobile (so it can't apply, D-08), not on a salon's team, no
    applications, no verification checks;
  - every session still on record from the Android app (`okhttp/…`);
  - at least one address on record, and every one of them in a block Google publishes for its own
    machines: Firebase Test Lab's (pre-launch reports run on Test Lab), Google's fetchers for its
    own products (`user-triggered-fetchers-google.json`) and Google's crawlers (66.249.64.0/19).
    Once deployed, the first version knew only Test Lab and the crawlers, and missed ten robots
    from 9–12 Dec 2026 that came from the fetchers' blocks (74.125.209–214.x, 192.178.15.x). Addresses come from the sessions and from the audit log, which
    keeps the address of everything someone does for good (sessions go 60 days after they end).
- **The address is what decides.** `okhttp` is every Android user, and Gmail with Google sign-in is
  most people. A real job seeker connects from their own internet or phone company, so a single
  address outside the blocks rules an account out. An account with no address on record isn't
  listed.
- **Delete checks again**, in the same transaction, with the accounts locked: if any is gone or no
  longer fits, nothing is deleted (404 or 409, with the reason). The passkey is for exactly those
  accounts (the target is their count and a SHA-256 of their sorted IDs, which stays under the
  600-character limit however many there are).

## Why

Matt wanted staff to clear them without the risk of catching a real person. Missing a robot costs
nothing (delete it from its page, as before); deleting a real job seeker is what must never happen,
so every sign has to agree. The blocks are only the ones Google publishes for its own machines,
never all of Google's addresses: a Pixel's VPN by Google or a Googler's office could be a real
person. The lists change: when a robot isn't listed, compare its addresses (its page's Sign-in and
History) with Google's lists and update `PLAY_TEST_IP_BLOCKS` (the list says where each came from).
