# Architecture and API reference

## Request flow

    React UI (Vite :5173 or Express :4000)
      | JSON API + HttpOnly JWT cookie
      v
    Express server (:4000)
      |-- Auth: bcrypt, verification/reset tokens, JWT role check
      |-- Pizza: catalogue, validation, server-side quotes
      |-- Order: reservation, payment verification, stock deduction
      |-- Admin: stock changes, order status, alerts
      |-- Cron: low-stock check -> Nodemailer SMTP
      +-- MongoDB connected mode (versioned shop_state document)
          OR local JSON demo
      |
      +-- Razorpay test Orders and Checkout (connected)
          OR clearly labeled simulated payment (demo)

MongoDB keeps users, orders, inventory and notification history in one versioned small-shop aggregate. The store uses compare-and-swap on the version so concurrent updates are atomic. A pending checkout reserves quantities for 15 minutes; actual stock is decremented after confirmed payment. Cancelled/expired checkouts release reservations. Amounts are integer paise. The client cannot choose prices or assign admin privileges.

For bigger deployments, split the aggregate into indexed collections with MongoDB transactions; cap history and use audited payment reconciliation with signed webhooks/refunds. A single BSON document has size limits.

## Endpoints

| Method | Route | Access | Function |
|---|---|---|---|
| GET | /api/health, /api/config | Public | Status and safe config |
| POST | /api/auth/register | Public | Register customer, email verification |
| POST | /api/auth/resend | Public | Resend verification |
| POST | /api/auth/verify | Public | Verify one-time token |
| POST | /api/auth/login | Public | Customer sign-in |
| POST | /api/auth/admin-login | Public | Separate admin sign-in |
| POST | /api/auth/forgot | Public | Send reset link |
| POST | /api/auth/reset | Public | New password |
| GET | /api/auth/me | Signed in | Current user |
| POST | /api/auth/logout | Public | Clear session cookie |
| GET | /api/catalog | Customer | Menu, ingredients, availability |
| POST | /api/orders/quote | Customer | Calculate total and validate stock |
| POST | /api/orders | Customer | Reserve inventory and create checkout |
| POST | /api/orders/:id/confirm | Owner | Verify payment, confirm order, deduct stock |
| POST | /api/orders/:id/cancel | Owner | Cancel pending order |
| GET | /api/orders | Customer | Own orders, polling |
| GET | /api/admin/dashboard | Admin | Inventory, paid orders, notifications |
| PATCH | /api/admin/inventory/:id | Admin | Set stock and threshold |
| PATCH | /api/admin/orders/:id/status | Admin | Next order status |
| POST | /api/admin/stock-check | Admin | Trigger stock check |

## Data
- User: id, name, email, passwordHash, role, verified, version, optional verification/reset hashes and expiry.
- Ingredient: id, category, name, price (paise), stock, threshold, alerted.
- Order: id, userId, customer snapshot, selection, items, quantity, subtotal, delivery fee, total, address, paymentState, gatewayId, paymentId (server only), status, history, expiry and timestamps.
- Notification: id, subject, message, mode, createdAt.

## Security decisions
bcrypt cost 12; plain passwords not persisted. Tokens are random, SHA-256 hashed, time-limited, consumed once. Password reset invalidates existing JWTs. Admin role cannot be set through registration. APIs check role and order ownership. Cookies are HttpOnly and SameSite Strict; mutating browser requests check origin. Auth endpoints rate-limited. Inputs checked and amounts derived from server. No actual keys included.

Local mode deliberately shows demo email links and known demo administrator credentials. Never expose that mode online. Connected mode uses test keys only; live production also needs HTTPS, distributed rate limits, audit logs, webhook-based payment recovery, email monitoring, database backups and security review.
