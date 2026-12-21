# VERDEL Backend

Last reviewed: 2026-12-19

## Overview

The backend is a Node.js/Express API using MongoDB through Mongoose. It serves the React storefront and admin dashboard, owns pricing and order validation, and integrates with payment, shipping, email, SMS, and image providers when configured.

## Run locally

From the repository root in PowerShell:

```powershell
Set-Location backend
Copy-Item .env.example .env
npm install
npm run dev
```

The API listens on port `5000` by default and connects to `mongodb://127.0.0.1:27017/verdel` unless `MONGODB_URI` or `MONGO_URL` is set. The server exits with a clear error if MongoDB cannot be reached.

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API with Node watch mode |
| `npm start` | Start the API |
| `node --test` | Run the backend test suite |
| `npm run seed` | Run the base data seeder |
| `npm run seed:categories` | Seed product categories |
| `npm run seed:coupons` | Ensure default coupons exist |

Never commit `.env` or provider credentials. Use `.env.example` as the variable reference.

## Data model

Mongoose models are declared in `backend/models/index.js`:

- **User** — account identity, bcrypt-hashed password, addresses, wishlist references, notification consent, Supercoin balance, and membership state.
- **Product** — catalog content, regular/sale pricing, images, categories, sizes, colors, per-color/per-size inventory, and product metadata.
- **Order** — order and buyer snapshots, line items, delivery address, price/discount/payment information, coupon codes, order status and timestamped status history. Orders are separate documents linked to a customer through `user`; they are not embedded in the User document.
- **Shipment** — one shipment per order, Shiprocket identifiers, courier/AWB details, address and package snapshot, label/manifest/tracking URLs, shipment status, tracking events, and the last provider error.
- **Category**, **Coupon**, **Review**, **Cart**, **Newsletter**, and **ContactMessage** — supporting catalog, promotion, shopping, and customer-contact records.

## Implemented capabilities

### Accounts and access

- Customer registration and login with bcrypt password hashing and five-day JWT sessions.
- Authenticated profile updates, multiple saved delivery addresses, optional map coordinates, and notification-consent preferences.
- Customer and administrator roles. Admin endpoints require both authentication and the admin role.
- Optional authentication supports guest browsing and checkout where the operation permits it.

### Catalog and inventory

- Public category and product listing/detail APIs with filtering, pagination, sorting, and search.
- Admin product creation, editing, draft/active state, image upload, stock updates, and low-stock reporting.
- Variant inventory is validated by size and color. Checkout rechecks stock and reserves inventory as part of order creation/payment confirmation.
- Product and category seed utilities are available.

### Cart, checkout, and orders

- Authenticated carts are stored in MongoDB; guest cart persistence and synchronization are handled by the frontend.
- Server-calculated order quotes cover item prices, coupon discounts, Supercoins, shipping, and membership free shipping.
- Supported checkout paths: Razorpay prepaid orders, Cash on Delivery (COD), and WhatsApp order enquiries. WhatsApp enquiries require manual confirmation and are not treated as paid orders.
- Customer order listing is scoped to the signed-in user at `GET /api/orders/my`.
- Admin order listing, filtering, details, and status updates are available. Status history records initial status and later changes; this is VERDEL order-status history, not live courier scan data.
- COD delivery marks payment complete and triggers Supercoin/membership processing.

### Promotions and loyalty

- Admin-managed fixed or percentage coupons with minimum spend, expiry, activation, first-order-only and stacking settings.
- Seeded offers: `NEWUSER300` (₹300 on the first qualifying order), ₹100 off at ₹1,100+, and ₹200 off at ₹1,501+. Threshold offers can combine with the first-order coupon according to the coupon rules.
- First-order eligibility counts prior paid orders and qualifying placed/fulfilment statuses, including COD orders before payment collection.
- Customers earn one Supercoin per complete ₹100 of eligible merchandise after discounts; one coin is worth ₹2 at checkout. Redemption is capped at 10% of discounted merchandise.
- VERDEL Membership is awarded after 15 delivered and paid product units in a rolling 12-month window; it lasts six months and applies free shipping while active.

### Notifications and shipping checks

- Customer COD confirmation and merchant new-order alerts support email (Resend) and SMS (Twilio), subject to environment configuration and valid recipients.
- Shiprocket serviceability checks validate delivery PIN codes. Admins can create Shiprocket orders, choose an available courier, assign an AWB, request pickup, generate labels/manifests, refresh tracking, and cancel eligible shipments. Tracking updates are merged from on-demand API refreshes and authenticated Shiprocket webhooks.
- Customer tracking is restricted to the signed-in order owner. Shipment history stores courier scan labels, activity, locations, provider timestamps, estimated delivery, and deduplicated event IDs.
- Order confirmation and shipment milestones use the configured email/SMS providers. Notification delivery is best-effort; unavailable or failed providers are logged.
- Product reviews require a delivered purchase; admins can moderate submitted reviews.
- Newsletter signup and contact-form submissions are persisted; admins can review contact messages.

## API route groups

All API routes are mounted under `/api`.

| Area | Representative routes |
| --- | --- |
| Health | `GET /api/health` |
| Authentication/profile | `POST /api/auth/register`, `POST /api/auth/login`, `GET/PUT /api/auth/me`, `/api/auth/me/addresses` |
| Catalog | `GET /api/categories`, `GET /api/products`, `GET /api/products/:slug` |
| Checkout/payments | `POST /api/orders/quote`, `POST /api/orders`, `POST /api/payments/verify`, `POST /api/payments/cancel` |
| Customer data | `GET /api/orders/my`, `/api/cart`, `/api/wishlist` |
| Shipping | `GET /api/serviceability/:pinCode`, `GET /api/orders/:orderId/tracking`, `POST /api/webhooks/shiprocket`; admin `/api/admin/shipments` routes for booking, courier/AWB, label, pickup, manifest, tracking refresh/history, and cancellation |
| Coupons/reviews/newsletter | `/api/coupons/available`, product review routes, `POST /api/newsletter` |
| Admin | Dashboard stats, products, orders, customers, coupons, reviews, and contact messages |

See `backend/routes/`, `backend/controllers/`, and `backend/services/` for the complete route and business-logic implementation.

## Configuration-dependent integrations

Use the corresponding variables in `backend/.env.example`:

- **MongoDB:** `MONGODB_URI` (or `MONGO_URL`).
- **Authentication/CORS:** `JWT_SECRET`, `CLIENT_URL`, and optionally `PORT`.
- **Razorpay:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`.
- **Email/SMS:** `RESEND_API_KEY`, `ORDER_EMAIL_FROM`, order notification recipients, and Twilio credentials.
- **WhatsApp:** `WHATSAPP_BUSINESS_NUMBER`.
- **Shiprocket:** `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_PINCODE`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_DEFAULT_WEIGHT_KG`, and `SHIPROCKET_WEBHOOK_TOKEN`. Configure the webhook token in Shiprocket as the `x-api-key` security token. Pickup location must exactly match a configured location. Credentials and webhook token are backend-only.
- **Cloudinary:** cloud name and API credentials for product image uploads.

Missing optional provider credentials produce an explicit unavailable/configuration response; they do not enable a fake successful integration.

## Security and validation

- API-wide rate limiting, CORS origin configuration, JWT authentication, and admin role checks.
- HTTPS is required for login/register submissions in production.
- Server-side validation is authoritative for customer input, address data, coupon eligibility, stock, price quotes, and order totals.
- Password fields are excluded from normal User queries.
- Do not log or publish secrets, payment credentials, or customer data in documentation.

## Current limitations

- Shipment booking uses backend Shiprocket API calls. Online orders must be paid; COD orders must be confirmed. Admins verify package dimensions/weight before booking. A unique local shipment per order prevents duplicate booking. Timed-out/uncertain Shiprocket order creation is held for manual reconciliation rather than blindly retried.
- The order status changes to `shipped` only after courier tracking confirms handoff/movement, not merely when a pickup is requested. Admins can refresh tracking on demand; customer pages refresh stored data periodically. Webhooks use Shiprocket's documented `x-api-key` token mechanism, and are unavailable until a backend token is configured.
- Customer browser-notification preference/consent is stored, but a push-delivery service is not configured.
- Email and SMS depend on correctly configured provider accounts and sender/recipient details.
- Payment methods and provider credentials must be configured for a production deployment.

## Proposed backend roadmap

These are future candidates, not current functionality or scheduled commitments:

1. Add scheduled tracking refreshes and webhook health monitoring.
2. Add a durable notification queue with retries, delivery logs, and order-status email/SMS updates.
3. Implement secure push delivery with subscription lifecycle management and consent enforcement.
4. Add controlled coupon-redemption records, expiry/release rules for abandoned checkouts, and audit history.
5. Add returns/refunds workflows with payment-provider reconciliation and inventory restoration.
6. Add operational reporting for fulfillment times, coupon performance, repeat purchases, and notification delivery.
