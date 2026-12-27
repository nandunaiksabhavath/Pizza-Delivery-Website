# Test report — Oven & Crust

Date: 27 December 2026

## Verified in this environment

| Check | Result |
|---|---|
| npm dependency installation | PASS |
| Vite production build | PASS |
| Catalog and pricing validation | PASS |
| JSON persistence and concurrent commits | PASS |
| HTTP auth, registration/verification/login/logout/reset, authorization and ownership | PASS |
| End-to-end simulated checkout and duplicate confirmation | PASS |
| Stock reservation, decrement, out-of-stock rejection, cancellation and negative stock validation | PASS |
| Admin status transitions and customer order lookup | PASS |
| Low-stock notification, deduplication, restart of alert after restock | PASS |
| Connected config refuses live Razorpay keys and forged payment signature | PASS |
| Real MongoDB adapter, concurrent update and reconnect persistence | PASS |
| Chromium browser smoke test (desktop + mobile) | PASS |

Automated Node test result: **4 tests passed, 0 failed**; the end-to-end test contains many individual assertions. MongoDB integration test: **1 passed, 0 failed** (temporary MongoDB instance). Browser: **registration → verification → login → four-step build → review → simulated payment → admin status updates → automatically updated customer timeline → stock update → alert log → password reset → mobile viewport**, with no uncaught page errors. Ten screenshots taken from the actual running demo are included in docs/screenshots.

Run the tests yourself using npm.cmd test; npm.cmd run test:mongo runs the separate Mongo adapter check. See Windows setup for the optional browser test.

## What still needs your service credentials and review

- Actual Razorpay test checkout requires your own test key pair; its live API transaction was not performed because no account credentials were supplied. The real SDK/order creation/signature/amount/capture implementation is included; signature rejection tests ran without network access.
- Actual SMTP delivery to a real inbox requires your authorized SMTP account. Demo verification/reset links and stock notification log were exercised, rather than external mail delivery.
- Node/Linux test environment was used instead of a Windows machine. The provided Windows commands and launcher have not been executed on Windows.
- The app uses a single MongoDB aggregate for a single-shop prototype. A real business requires separate scalable collections, durable alert delivery, webhooks/reconciliation and refunds for captured payments whose browser callback is lost or whose reservation expires. Pending checkout expires after 15 minutes; in test mode, contact the operator if a late captured payment cannot be fulfilled. No live funds should be involved.
- Demo mode uses a local JSON file and a simulated payment/email inbox by design. Do not claim these are real Razorpay or SMTP demonstrations. Run the connected mode acceptance procedure in WINDOWS_SETUP.md before submission.

There is no guarantee of zero errors on every machine or external service. No actual user data, production email credentials or payment secrets are packaged.
