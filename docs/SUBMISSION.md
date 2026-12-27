# OIBSIP Level 3 task checklist

Source: OASIS INFOBYTE — Task List.pdf, Section 3, Web Development & Designing, Level 3, Task 1: Pizza Delivery Full-Stack Application.

| PDF requirement | Implementation |
|---|---|
| Registration + email verification | Random hashed token; SMTP connected, demo link otherwise |
| JWT authorisation | HttpOnly signed cookie, role/ownership checks |
| Forgot password email link | Expiring token, reset, session invalidation |
| Dashboard pizza varieties | Four menu cards |
| Five pizza bases | Catalog, step 1 |
| Five sauces | Catalog, step 2 |
| Cheese type | Three choices, step 3 |
| Multiple vegetables | Eight toppings, step 4 |
| Order summary before payment | Itemised server quote, quantity, address and delivery fee |
| Razorpay test checkout | Orders API, Checkout SDK, HMAC and capture/amount checks; local simulation distinct |
| Live user order status | Four-second polling and timeline |
| Separate admin login | Seeded admin, separate sign-in, no admin registration |
| Inventory | Bases, sauces, cheeses, toppings, stock and thresholds |
| Auto decrement | Atomic confirmed payment commit; idempotency |
| Manual inventory update | Stock/threshold edits; protects reservations |
| Automated email | node-cron, Nodemailer, configurable thresholds, restock reset |
| Order management | Paid orders, customer/delivery details, sequential updates |
| Real-time status reflection | Four-second polling on both dashboards |

## Required submission workflow
1. Understand and customise code if desired; run tests.
2. Run connected mode with your own MongoDB, SMTP and Razorpay test credentials. Record your own successful test checkout and SMTP alerts.
3. Create a GitHub repository named exactly **OIBSIP**. Keep folder **WebDev-L3-PizzaDelivery**. From extracted OIBSIP root (replace YOUR_USERNAME):

       git init
       git add .
       git commit -m "Complete OIBSIP Web Development Level 3 pizza delivery task"
       git branch -M main
       git remote add origin https://github.com/YOUR_USERNAME/OIBSIP.git
       git push -u origin main

   Check .env, node_modules and local data were not committed. Make repo accessible per PDF. If your OIBSIP repo exists, clone it and copy the project folder in rather than making another repo.
4. Record a screen walkthrough. First 2 seconds: static title card:
   - **Nandu Naik Sabhavath** (confirm registered name)
   - **Web Development & Designing**
   - **Level 3 — Task 1: Pizza Delivery Full-Stack Application**
5. Demonstrate registration → verification → custom pizza → summary → Razorpay test payment → admin updates → user polling → low stock and email → forgot password. Hide credentials and personal data.
6. Publish your video on LinkedIn, tag Oasis Infobyte and include #oasisinfobyte, #webdevelopment #internship #mernstack.
7. Watch at least two cohort interns' demo videos and leave substantive comments.
8. Submit the GitHub repo link through the task submission form in your orientation or offer email.

No GitHub upload, LinkedIn post, video publication or submission has been performed for you.
