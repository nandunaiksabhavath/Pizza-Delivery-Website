# Oven & Crust — Pizza Delivery Full-Stack Application

**Oasis Infobyte (OIBSIP) · Web Development & Designing · Level 3 · Task 1**

An original, responsive pizza ordering platform with customer and admin roles, four-step customization, payment, stock management, order tracking and automated low-stock notifications.

## Quick start on Windows

1. Install [Node.js](https://nodejs.org/) 22.12 or newer and [Visual Studio Code](https://code.visualstudio.com/).
2. Extract the entire ZIP. Open the OIBSIP/WebDev-L3-PizzaDelivery folder in VS Code (File → Open Folder).
3. In VS Code choose **Terminal → New Terminal**. Run:

       npm.cmd ci
       npm.cmd run dev

4. Wait for the API and Vite server and open **http://localhost:5173**.
5. Keep the terminal open. Press Ctrl+C to stop both processes.

Alternative: double-click start-demo.cmd. Internet access is needed for first dependency installation. Demo mode requires no external service or .env file.

### Customer demo
Register with any email such as nandu@example.test and a password of at least 8 characters. Click **Open email link** in the local demo inbox, then **Verify email**. Sign in, choose a pizza or build a custom one, review the order, enter a fictional address and select **Success — simulate payment**. View My orders. This does not send actual email or charge money.

### Admin demo
Sign out, choose **Store administration**, and use:
- Email: admin@oven.test
- Password: DemoAdmin!2026

Use a separate private browser window for admin so both dashboards remain open. Change orders from Order Received → In Kitchen → Sent to Delivery. The customer dashboard refreshes within ~4 seconds. Edit stock and threshold; a low-stock notice appears in Stock alerts. Demo data persists in data/demo.json. Stop the server and remove that file if you want a fresh demo; it contains your local test accounts and orders.

## Connected mode — required for the full MERN / Razorpay / email demonstration

Demo mode is a convenience, not a substitute for the internship's MongoDB, actual Razorpay test checkout and real email requirements. Follow [Windows setup](docs/WINDOWS_SETUP.md) to install a local MongoDB Community server (or use Atlas), enter your own Razorpay **test** credentials and SMTP settings, then set APP_MODE=connected. The backend refuses connected mode if required credentials are absent. Change the demo admin password in connected mode.

- Frontend: React + Vite; responsive CSS
- Backend: Node.js + Express
- Database: MongoDB native driver in connected mode
- Auth: bcrypt password hashing, JWT in HttpOnly SameSite cookies, one-use hashed email tokens
- Payment: Razorpay Orders API + Checkout in test mode; server-side HMAC signature and payment amount/order/capture verification
- Emails: Nodemailer SMTP; node-cron inventory monitoring
- Live status: four-second polling
- Local demo adapter: atomic JSON file writes

## Project structure

    WebDev-L3-PizzaDelivery/
    ├── client/
    │   ├── public/pizzas.png
    │   ├── src/main.jsx
    │   ├── src/style.css
    │   ├── index.html
    │   └── vite.config.js
    ├── server/
    │   ├── index.js
    │   ├── app.js
    │   ├── catalog.js
    │   ├── config.js
    │   ├── services.js
    │   ├── store.js
    │   └── seed-admin.js
    ├── tests/
    ├── docs/
    ├── .env.example
    ├── .gitignore
    ├── package.json
    ├── package-lock.json
    └── start-demo.cmd

## Commands

| Command | Purpose |
|---|---|
| npm.cmd ci | Install exactly the locked dependencies |
| npm.cmd run dev | Start API (4000) and web UI (5173) |
| npm.cmd test | Automated pricing, persistence and HTTP API tests |
| npm.cmd run test:mongo | MongoDB integration test (downloads temporary Mongo server if no test URI) |
| npm.cmd run build | Build production frontend |
| npm.cmd start | Serve built frontend and API together at http://localhost:4000 |
| npm.cmd run seed:admin | Ensure configured admin exists (also happens at startup) |

For npm start set FRONTEND_URL=http://localhost:4000 in .env (or terminal); otherwise verification and password-reset links point to the dev URL.

## Documentation
- [Windows step-by-step setup](docs/WINDOWS_SETUP.md)
- [Architecture and API reference](docs/ARCHITECTURE.md)
- [PDF feature checklist and submission steps](docs/SUBMISSION.md)
- [Testing and limitations](docs/TEST_REPORT.md)

**Important:** This is a test-mode internship application, not a live e-commerce business. Never enter live payment credentials or actual customer data into demo mode. External credentials are deliberately excluded. See test report for what was verified and remaining production work.
