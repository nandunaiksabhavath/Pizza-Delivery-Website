# Windows + VS Code execution guide

## A. Install and run the no-credentials demo

1. Install Node.js 22.12+ LTS and VS Code. Restart VS Code so PATH is refreshed.
2. Extract the ZIP using Windows **Extract All**. Open the project folder that contains package.json.
3. Open Terminal → New Terminal and confirm:

       node -v
       npm.cmd -v
       dir

4. Install and start:

       npm.cmd ci
       npm.cmd run dev

5. Open http://localhost:5173 (Vite may print http://127.0.0.1:5173). API check: http://localhost:4000/api/health. Both must start. First install requires internet.
6. Register a fictional customer, verify using the demo link, sign in and order. To see the admin dashboard at the same time open an InPrivate/Incognito browser window; use the demo admin credentials from the README.

## B. Configure actual required services (connected mode)

### 1. MongoDB
Install MongoDB Community Server for Windows from the official MongoDB download site. Select the MSI and install as a Windows service. In Services, check that **MongoDB Server** is running. MongoDB Compass is optional. Connect to mongodb://127.0.0.1:27017 in Compass if installed. The database and collection are created automatically on first startup.

Alternatively create your own MongoDB Atlas project and cluster, add a database user, allow your workstation IP in Network Access, obtain the mongodb+srv://... driver connection string, and use it as MONGODB_URI. URL-encode special password characters. Do not expose your database publicly.

### 2. Razorpay test account
Sign in to your own Razorpay dashboard and choose Test Mode. Generate test API keys using the dashboard's API Keys section. Copy key ID (must start with rzp_test_) and secret into .env. Do not use live keys. Consult Razorpay's test payment documentation for currently supported test instruments. Complete checkout with a test payment method and its simulated success option where offered. The backend creates the Razorpay order and verifies the signed successful payment response, amount and captured state before confirmation and stock deduction.

### 3. SMTP email
Use an SMTP account authorized to send from your email address (e.g., an SMTP sandbox/test inbox, or provider SMTP account with an app-specific password when required). Copy its host, port, username, password and approved sender into .env. Use SMTP_SECURE=true for implicit TLS (typically port 465); SMTP_SECURE=false for STARTTLS (typically 587), per provider settings. Set ADMIN_EMAIL to an inbox you control for low-stock mail. Choose a new unique admin password (at least 12 characters).

### 4. Create .env

Stop demo servers with Ctrl+C. In the project terminal:

    Copy-Item .env.example .env
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

Open .env in VS Code and fill placeholders below. Values shown are examples, not credentials.

    APP_MODE=connected
    PORT=4000
    FRONTEND_URL=http://localhost:5173
    MONGODB_URI=mongodb://127.0.0.1:27017
    MONGODB_DB=oven_and_crust
    JWT_SECRET=PASTE_THE_RANDOM_SECRET_HERE
    ADMIN_EMAIL=YOUR_REAL_ADMIN_EMAIL
    ADMIN_PASSWORD=YOUR_NEW_STRONG_PASSWORD
    RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_ID
    RAZORPAY_KEY_SECRET=YOUR_KEY_SECRET
    SMTP_HOST=YOUR_SMTP_HOST
    SMTP_PORT=587
    SMTP_SECURE=false
    SMTP_USER=YOUR_SMTP_USER
    SMTP_PASS=YOUR_SMTP_PASSWORD
    MAIL_FROM=YOUR_AUTHORIZED_SENDER
    STOCK_ALERT_CRON=*/1 * * * *
    COOKIE_SECURE=false

Use quotes around values containing spaces or #. Do not commit .env. For local HTTP testing, COOKIE_SECURE=false. For HTTPS set the appropriate origin and COOKIE_SECURE=true.

### 5. Run and verify full task

    npm.cmd ci
    npm.cmd test
    npm.cmd run dev

The seed admin account is created if absent; changing ADMIN_PASSWORD later does **not** replace an existing password. Stop the server and use a fresh development database if you need to reseed; do not overwrite important data.

- Register using an inbox you control; click the email verification link.
- Sign in and use Forgot password to verify a second email.
- Choose a pizza, build a custom pizza and review before payment.
- Complete a **Razorpay test** transaction; dashboard should show a paid order.
- Admin: update order twice; user dashboard updates automatically.
- Admin: reduce a stocked item's quantity below its threshold, then wait one minute or use Check now; verify SMTP delivery and alert history.
- Restart and confirm accounts, orders and inventory remain in MongoDB.

## C. Production build for local evaluation

    npm.cmd run build
    $env:FRONTEND_URL="http://localhost:4000"
    npm.cmd start

Open http://localhost:4000. Set FRONTEND_URL appropriately for links. If using .env set it there instead. Express serves the optimized frontend build; still a test deployment, not a live payment service.

## D. Troubleshooting

| Problem | Fix |
|---|---|
| npm not recognized | Reinstall Node.js and restart VS Code. |
| PowerShell blocks npm.ps1 | Use npm.cmd as shown. No execution-policy change needed. |
| ENOENT / package.json missing | Open project folder containing package.json. |
| npm ci network problem | Check internet/proxy; do not delete lockfile. |
| Port 5173 or 4000 in use | Stop other dev project first. Keep default ports for Vite proxy. |
| Browser says failed to fetch | Ensure both terminal processes are running; visit /api/health. |
| MongoServerSelectionError | Start MongoDB service or correct URI/Atlas access. |
| Email not received | Check spam, SMTP authentication and allowed sender; use Resend verification. |
| Razorpay checkout unavailable | Confirm test keys and internet, restart backend. |
| Order cannot be paid | Correct expired/out-of-stock order; cancel and create new one (never repeat payment after success—retry confirmation). |
| Admin rejected | Use demo credentials only for new demo database; connected mode uses configured seeded account. |
| Reset demo | Stop servers; delete data/demo.json; start again. This deletes demo users/orders/stock changes. |

## E. Tests
Run npm.cmd test. Optional npm.cmd run test:mongo downloads a temporary Mongo server. To test against installed MongoDB:

    $env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"
    npm.cmd run test:mongo
    Remove-Item Env:TEST_MONGODB_URI

The test generates a uniquely named temporary database and drops it after completion. Do not run tests against a production server.

### Optional browser smoke test
The automated browser test is in tests/browser_smoke.py. It uses Python only as a test runner; Python is not needed to run the application. Test in a fresh demo database, never a connected or important data store. In one terminal, run:

    npm.cmd run build
    $env:APP_MODE="demo"
    $env:FRONTEND_URL="http://localhost:4000"
    $env:DEMO_DATA_PATH="data/browser-test.json"
    npm.cmd start

In a second terminal, install Playwright, then run the test:

    py -m pip install playwright
    py -m playwright install chromium
    py tests/browser_smoke.py

For repeat runs stop server and remove the browser-test.json test database before restarting. The browser runner creates sample users, a test order and stock adjustments, and writes screenshots. TEST_BASE_URL, TEST_SCREENSHOTS and optional BROWSER_EXECUTABLE environment variables can override defaults.
