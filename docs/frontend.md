# VERDEL Frontend

Last reviewed: 2026-12-19

## Overview

The storefront is a React single-page application built with Vite and React Router. It uses a shared shop context for cart, wishlist, and authentication state; Axios for API calls; Lucide React for icons; and custom responsive CSS with Tailwind tooling available in the Vite setup.

## Run locally

From the repository root in PowerShell:

```powershell
Set-Location frontend
Copy-Item .env.example .env
npm install
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run lint` | Run Oxlint |
| `npm run build` | Create the production build and generate SEO assets |
| `npm run preview` | Preview the production build |

The API defaults to the Vite `/api` proxy/base URL unless `VITE_API_URL` is set.

## Application routes

| Route | Page |
| --- | --- |
| `/` | Home, featured products, categories, brand story, newsletter |
| `/shop` | Product listing, URL-backed search, filters, sorting, and pagination |
| `/product/:id` | Product details, variants, stock, reviews, and related products |
| `/cart` | Shopping cart |
| `/checkout` | Address, delivery serviceability, order quote, offers, and payment |
| `/auth` | Registration and sign-in |
| `/account` | Profile, saved addresses, orders, membership, rewards, and preferences |
| `/wishlist` | Saved products |
| `/admin` | Role-protected administration interface |
| `/size-guide`, `/about`, `/contact`, `/policies/:policy` | Store information and policies |

## Implemented customer experience

### Navigation and discovery

- Responsive VERDEL header with announcement bar, desktop and mobile menus, Men/Women category dropdowns, active links, and sticky behavior.
- Search overlay, account dropdown, wishlist link/count, and cart quantity indicator/drawer.
- Home page category/featured-product sections, brand content, and newsletter form.
- Shop filters for category, audience, size, color, price, search, and sort; active filters are reflected in the URL.
- Product cards with wishlist action, quick view, and product links.

### Product and shopping

- Product gallery, color and size selection, per-variant stock availability, quantity controls, size chart, product details, fit/fabric/care information, related products, and review section.
- Guest cart persistence in browser storage and signed-in cart synchronization through the API.
- Wishlist state is shared across product cards, product detail pages, and the wishlist page; signed-in changes sync to the backend.
- Checkout supports manual or saved addresses, optional Google Maps location selection, PIN-code serviceability checks, and server-verified quotes.
- Checkout methods: Razorpay, COD, and WhatsApp order enquiry when configured.
- Coupon application, eligible offer display, Supercoin redemption, shipping cost, and membership free shipping are reflected in the quote.

### Account

- Profile editing, five-day session expiry, saved addresses, map picker when configured, and order history/detail panels.
- Branded customer shipment-tracking page with actual VERDEL order milestones, courier scans, AWB, current status, last update, and estimated delivery where provided.
- Order details include products, address, payment state, totals/discounts, and a timeline of persisted VERDEL status changes.
- Supercoin wallet balance, membership eligibility/expiry, and notification consent are shown.
- Payment credentials are not stored in the VERDEL profile.
- Gift-card functionality is not configured. Browser push delivery is not implemented; the current notification page records consent only.

### Admin

- Dashboard metrics and recent orders.
- Product management for pricing, discounts, variants, images, stock, and active/draft status.
- Order lookup/filtering and fulfillment status updates.
- Shipping queue with PIN/status filters, verified package details, courier selection/AWB assignment, label and manifest links, pickup requests, tracking refresh/history, courier-page links, ETA, and eligible shipment cancellation.
- Coupon creation/editing/activation, customer listing, and review moderation.
- Admin routes require a signed-in account with the administrator role.

## Accessibility, responsive behavior, and metadata

- Responsive layouts for storefront, account navigation, checkout, product pages, and admin tables.
- Semantic controls and accessible names for icon actions, form errors, status messages, and expandable sections.
- SEO metadata and structured data are used on storefront and product pages. The build can generate sitemap/SEO assets when `VITE_SITE_URL` is configured.

## Frontend environment

See `frontend/.env.example`:

- `VITE_API_URL` — API base URL.
- `VITE_GOOGLE_MAPS_API_KEY` — optional Google Maps search, map pin, reverse-geocoding, and location lookup; manual address entry still works without it.
- `VITE_SITE_URL` — canonical origin/SEO sitemap generation.
- `VITE_BUSINESS_*`, `VITE_GRIEVANCE_OFFICER_*`, social URLs, shipping policy values, and `VITE_WHATSAPP_BUSINESS_NUMBER` — store content and optional contact/WhatsApp actions.

Only public browser-safe values belong in `VITE_*` variables. Never put private credentials in the frontend environment.

## Current limitations

- Shipment pages show stored courier updates and refresh them periodically. Customer tracking requires signing in to the account that owns the order.
- Saved cards/wallet and gift cards are informational/placeholder account sections; payment methods are handled by Razorpay.
- Browser notification consent is saved, but push notifications are not delivered.
- Some offers may be provider/configuration dependent, such as Google Maps or WhatsApp.

## Proposed frontend roadmap

These are future candidates, not current functionality or scheduled commitments:

1. Show live carrier tracking milestones and shipment references after backend tracking integration is available.
2. Add customer-facing return/refund requests and delivery issue reporting.
3. Add tokenized saved payment methods only through a supported payment-provider workflow.
4. Build gift-card purchase, redemption, and balance screens.
5. Add opt-in back-in-stock, price-drop, and wishlist alerts.
6. Add an installable/PWA experience with carefully scoped offline browsing.
