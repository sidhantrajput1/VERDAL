# VERDEL Project Overview

Last reviewed: 2026-12-19

## Product summary

VERDEL is an Indian clothing e-commerce application with a React/Vite storefront, an Express/Mongoose API, and a MongoDB database. Customers can discover products, manage a cart and wishlist, check out with supported payment options, and view account/order information. Administrators manage the catalog, orders, customers, and promotions.

This overview summarizes the current implementation. Proposed roadmap items are explicitly labeled and have no promised delivery dates.

## Architecture

```text
Browser (React + Vite)
  ├─ React Router pages and reusable UI
  ├─ Shop context: cart, wishlist, auth token/session
  └─ Axios requests
        ↓
Express API (/api)
  ├─ Authentication and role middleware
  ├─ Routes, controllers, and business services
  └─ Mongoose models
        ↓
MongoDB

Optional providers: Razorpay, Shiprocket, Resend, Twilio, Cloudinary,
Google Maps, and WhatsApp deep links.
```

The backend and frontend have separate package manifests and are run independently. Orders live in the `orders` collection and reference a user through `Order.user`; they are not stored as an embedded `orders` array in a User document.

## Current feature inventory

### Customer storefront

- Responsive navigation, category menus, product search, homepage highlights, category browsing, and product listing filters.
- Product detail pages with image galleries, size/color/stock selection, size guide, product facts, related products, and customer reviews.
- Guest and signed-in cart support, wishlist, quote calculation, coupons, and order checkout.
- COD and Razorpay payment flows; WhatsApp enquiries are available when configured.
- Multiple customer addresses, optional map selection, delivery serviceability checks, and saved profile details.
- Customer order history with item/payment/address breakdown and timestamped VERDEL order-status timeline.
- Supercoins and VERDEL Membership rewards.

### Administration

- Dashboard revenue/order/customer/product metrics and recent orders.
- Product, price/discount, variant/inventory, and image management.
- Order search, details, filtering, and status updates.
- Shipping queue and Shiprocket fulfillment actions, including package verification, courier/AWB assignment, labels, pickup requests, manifests, authenticated webhooks, tracking history, ETA, and cancellation where eligible.
- Customer-owned tracking pages with verified order access, courier scans, and email/SMS milestone notifications when providers are configured.
- Customer listing, coupon administration, and review moderation.

### Supporting services

- Customer and merchant COD/order notifications by email/SMS when providers are configured.
- Newsletter registration and contact-message storage.
- Policy, about, size guide, and contact pages.
- SEO metadata and structured product/organization data.

## Business rules currently implemented

- JWT customer/admin sessions expire after five days.
- Customer cart and wishlist are synced with MongoDB when signed in; guest state is kept in browser storage.
- A first-order-only coupon requires sign-in and is rejected if the customer has a prior paid order or a qualifying placed/fulfillment order. This includes COD orders once placed.
- Default coupons are seeded through `npm run seed:coupons`: `NEWUSER300`, ₹100 off at ₹1,100+, and ₹200 off at ₹1,501+. Eligible first-order and threshold offers may combine according to coupon rules.
- Shipping defaults to a charge below the configured free-shipping threshold; active VERDEL Membership applies free shipping.
- Supercoins: one coin per complete ₹100 after discounts; each coin is worth ₹2; redemption is capped at 10% of eligible merchandise.
- Membership: 15 delivered and paid product units in a rolling 12-month window yields six months of free shipping.
- Customer review submission requires a delivered order containing the reviewed product.

## Integration status and known gaps

| Capability | Current status |
| --- | --- |
| MongoDB | Required for API operation |
| Razorpay | Checkout code exists; production keys must be configured |
| COD | Implemented; customer/merchant email and SMS depend on Resend/Twilio setup |
| Shiprocket | Admin fulfillment, on-demand tracking, and authenticated `x-api-key` webhooks are implemented; scheduled polling is not |
| Google Maps | Optional; manual address entry works without a key |
| WhatsApp | Opens a configured business chat/enquiry; manual order confirmation |
| Browser notifications | Consent preference stored; no push delivery service |
| Saved cards/wallet | Not stored by VERDEL; payment provider handles payment credentials |
| Gift cards | Not configured |

Order details display VERDEL status transitions. Carrier AWB and shipment scan events are stored separately and shown in admin shipment details after an on-demand tracking request.

## Run and validate

From the repository root in PowerShell:

```powershell
Set-Location backend
npm install
Copy-Item .env.example .env
npm run dev
```

In another terminal:

```powershell
Set-Location frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Validation commands:

```powershell
# Backend
Set-Location backend
node --test

# Frontend
Set-Location frontend
npm run lint
npm run build
```

Configure local environment files from `backend/.env.example` and `frontend/.env.example`. MongoDB must be reachable before the API starts.

## Documentation map

- [Backend documentation](./backend.md)
- [Frontend documentation](./frontend.md)

## Proposed project roadmap

The following items are proposals based on known gaps and customer workflows. They are not yet implemented or date-committed.

### Priority 1: fulfillment reliability

- Scheduled Shiprocket tracking refreshes, webhook health monitoring, and notification delivery retries.
- Returns, exchanges, refund initiation, refund reconciliation, and inventory-restoration workflows.
- Status-based customer notifications with delivery retries and admin audit history.

### Priority 2: customer retention

- Push notification delivery after explicit consent.
- Tokenized saved payment methods, if supported by the payment provider and compliance requirements.
- Gift cards and account credit.
- Back-in-stock, price-drop, and wishlist alerts.

### Priority 3: operations and insights

- Coupon redemption ledger, explicit reservation/release policies, and promotion reporting.
- Sales, fulfillment-time, repeat-customer, stock, and notification analytics.
- Support ticketing and customer-service history.
- Performance improvements such as code splitting and a progressively enhanced/PWA storefront.
