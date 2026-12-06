# Арсенал рыбака 0.9.5 (25)

The production candidate keeps the existing Android application ID and publisher key.
Normal builds have no checkout. The named release CI additionally builds the
production client with the existing HostiMan HTTPS endpoint; it refuses to even
request a new live invoice unless a fresh, successful, non-redirected health.php
responds with the JSON booleans ok=true and live_enabled=true. The order endpoint
must independently reject live orders while the switch is off. Do not edit the
merchant dashboard or change these server switches simply to test an APK.

## Verification to record before distributing
- Verify signature fingerprint against the previous signed release; update over
  an existing Android installation after exporting a backup. Compare count,
  photos, kits and trophy history, as well as native and browser dialogs.
- In the separate TEST build test cancel, success, restore on a fresh install,
  loss of network, and a bad code. The success-page redirect alone never grants
  PRO. Check all banner/interstitial placements; after activation old photos
  must remain and new cards may contain up to five. Do not enter a real card.
- As long as health.php reports live disabled, check that the signed release
  says buying is unavailable and that free features still work. Do not submit a
  debug or TEST package.

## Not included in the APK
- Robokassa merchant activation and a public listing/terms approved by the
  seller. Current linked pro.html is a preview, not a public offer. Attach
  final privacy/support, seller, price, order/payment, delivery, and refund
  information and verify the link on mobile. Do not put keys in the APK.
- Release backend verification: preserve existing merchant invoice namespace
  and SQLite ledger; keep test/live keys and records separate; verify provider
  result, amount, invoice, duplicate callback, and full-refund status. The
  repository Python service is a tested reference, not the existing PHP server.
  Do not advertise 199 ₽ / first 100 until the production reservation and
  payment counters are verified. No paid-checkout functionality is enabled by
  the new APK alone.
- Confirm with RuStore how they want to review the external checkout when
  purchases are disabled for the public. Declare the real provider and ads,
  describe how to review transparently, and keep publication manual. Approval
  of this payment-review arrangement has not been confirmed.
- After moderation and merchant activation, launch only with authorization.
  Then verify one legitimate live payment, one correctly issued receipt,
  recovery, and a full refund/revocation on the matching original operation.
