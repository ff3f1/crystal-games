# Арсенал PRO — 0.9.3 candidate, design and launch checks

This branch is not deployed. A default release build is non-paying; do not upload
a test APK to RuStore. Provider test keys, production keys and signing credentials
are not in this project. The Android test app has a separate package suffix
`.test`, its own catalog and license storage, and test ad blocks. Never migrate
a test entitlement into the real app.

## Owner: try Robokassa without a real charge
1. Install the separate signed debug package without deleting the regular Arsenal.
2. Open Settings → PRO → buy → privately save the recovery code. Continue to
   the 399 ₽ checkout **only in the visible Robokassa test interface**. It must
   have `IsTest=1`; stop if a genuine card charge is offered. Test the simulated
   cancel/failure first. Confirm the app remains Free.
3. Reopen purchase and simulate success. Return to the app and use «Проверить
   оплату». The browser return alone must not grant anything. Check that PRO is
   active, both visible ad placements disappear, and a card accepts photos 2–5.
4. Force close and relaunch. Reopening retains verified PRO without network.
   Restore with the same code in a clean TEST profile/device. Don't uninstall a
   copy with data to test, and don't paste the code into chat. An unknown code
   must not replace the valid license.
5. The public PHP backend, not the reference here, must actually receive the
   gateway callback. If it stays pending, inspect response/delivery in the
   merchant dashboard/server logs before retrying or contacting support. No
   test payment is guaranteed until this succeeds on a real device.

## Release gate — kept disabled
Before building production with live checkout: merchant approval, separate
working technical passwords and HTTPS callback routing; permitted payment
method for this developer's RuStore account; required declaration and seller
details, offer/support, self-employed receipt flow and a real end-to-end refund
plan. Complete the physical sandbox QA above first. The HostiMan PHP backend
must pass the same contract tests and show correct refund status; the Python
service is a separate reference and is NOT its data store. Keep promo off unless
the seller explicitly approves price and limits.

Only after authorization and all gates, pass both explicit Gradle properties
`ARSENAL_PRO_LIVE_RELEASE=verified` and `ARSENAL_LIVE_LICENSE_URL`, with the
approved HTTPS endpoint. Plain release still compiles without checkout.
Keep the existing publisher key and next version code. Test mode never uses
live keys. Verify package certificate and mark third-party payment in listing
if RuStore requires and has confirmed eligibility.

## Refunds: technical runbook
Use the original transaction in the provider dashboard or official refund API;
wait for a confirmed full refund, track the refund receipt and avoid any duplicate
payment. After confirmed full refund, record provider refund reference in the
same license ledger; accounts become Free after successful online status
refresh. Never delete or rewrite user catalog or photos. The existing offline
entitlement remains until a confirmed status refresh (transient outages do not
remove paid access). The Python reference's local `refund.py` records this audit
transition atomically; it cannot move money and is not public HTTP. It requires the
invoice, currency minor units, mode, and verified provider refund reference.
Do not use it against an unverified/mismatched PHP database. Partial refunds or
chargebacks need an explicit operating process; not treated as full refunds.

Primary references: https://docs.robokassa.ru/ru/testing-mode
https://docs.robokassa.ru/ru/notifications-and-redirects
https://docs.robokassa.ru/ru/refund-api
https://www.rustore.ru/help/developers/publishing-and-verifying-apps/requirement-apps

## Provenance and default behavior
The baseline for this candidate is Arsenal 0.9.2, commit 29557e05dd16a296a916766e475e6ff21be66c62. The dedicated sandbox workflow uses no release signing credentials and checks that the default release cannot open the known test endpoint. Neither building locally nor this workflow deploys a payment server or publishes an app.
