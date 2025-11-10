# Flower Delivery API — Endpoints Catalog (v1)
**Base URL:** `/api/v1`  
**Auth:** `Authorization: Bearer <JWT>` (except webhooks)  
**Date:** 2025-11-10

> This document lists all endpoints grouped by domain, marks **Protocol** as REST/WS/Webhook, and summarizes request/response essentials.

---

## 0) Conventions
- **Pagination:** `limit` (default 20, max 100), `cursor` → response includes `next_cursor`.
- **Filtering/Sorting:** standard filters (e.g., `status=`, `date_from=`) and `sort=created_at,-id`.
- **Timestamps:** ISO‑8601 UTC.
- **Money:** integers in IRR.
- **Errors:** `{ error_code, message, field_errors? }` with HTTP: `400/401/403/404/409/422/429/500`.
- **Idempotency:** header `Idempotency-Key` required for sensitive `POST`s (orders, payments, driver locations, POD).
- **Expand:** `include=items,vendor,payment,delivery` to embed related models.

---

## A) Auth & User

| Protocol | Method/Path | Roles | Purpose | Request (key fields) | Response (key fields) | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /auth/request-otp` | Public | Send OTP | `{ phone }` | `202 Accepted` | Rate limit; mask phone. |
| REST | `POST /auth/verify-otp` | Public | Login & issue tokens | `{ phone, otp_code, device_id? }` | `{ access_token, refresh_token, user }` | 200/401/422 |
| REST | `POST /auth/refresh` | Public | Rotate refresh | `{ refresh_token }` | `{ access_token, refresh_token }` | Invalidate old refresh. |
| REST | `POST /auth/logout` | Any | Logout | — | `204` | Revoke refresh. |
| REST | `GET /auth/me` | Any | Get profile | — | `User` | — |
| REST | `PATCH /users/me` | Any | Update profile | `{ full_name?, email? }` | `User` | Email uniqueness. |
| REST | `GET /users/{id}` | admin/ops | Get user | — | `User` | Support ops. |

---

## B) Addresses

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /users/me/addresses` | customer | List my addresses | `cursor,limit` | `[Address]` | Newest first |
| REST | `POST /users/me/addresses` | customer | Create address | `{ formatted, city, province, postal_code?, lat, lng, extra? }` | `201 Address` | Validate lat/lng |
| REST | `PATCH /users/me/addresses/{id}` | customer | Update address | Partial fields | `Address` | Ownership check |
| REST | `DELETE /users/me/addresses/{id}` | customer | Delete address | — | `204` | Block if used by active order |
| REST | `POST /users/me/addresses/{id}/set-default` | customer | Make default | — | `204` | Enforce single default |

---

## C) Vendors & Outlets

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /vendors` | Any | Search vendors | `city?,q?,status?,cursor,limit` | `[Vendor]` | Filter `active` |
| REST | `GET /vendors/{vendor_id}` | Any | Vendor detail | — | `Vendor` | — |
| REST | `POST /vendors` | admin | Create vendor | `{ name, legal_name?, contact_phone, status? }` | `201 Vendor` | — |
| REST | `PATCH /vendors/{vendor_id}` | admin | Update vendor | Partial | `Vendor` | — |
| REST | `GET /vendors/{vendor_id}/outlets` | Any | List outlets | `cursor,limit` | `[VendorOutlet]` | `include=address` |
| REST | `GET /outlets/nearby` | Any | Nearby outlets | `lat,lng,within_km?=5` | `[VendorOutlet]` | Uses geo |
| REST | `POST /vendors/{vendor_id}/outlets` | vendor_admin/admin | Create outlet | `{ name, address_id, open_hours_json?, is_active? }` | `201 VendorOutlet` | Ownership check |
| REST | `PATCH /outlets/{outlet_id}` | vendor_admin/admin | Update outlet | Partial | `VendorOutlet` | — |

---

## D) Catalog (Products & Images)

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /vendors/{vendor_id}/products` | Any | List products | `active?,q?,cursor,limit,sort?` | `[Product]` | `sort=created_at,-base_price` |
| REST | `GET /products/{id}` | Any | Product detail | — | `Product{...,images[]}` | `include=images` |
| REST | `POST /vendors/{vendor_id}/products` | vendor_admin | Create product | `{ name, sku_code, description?, base_price, prep_time_min?, is_active?, photo_url? }` | `201 Product` | Unique `sku_code` |
| REST | `PATCH /products/{id}` | vendor_admin | Update product | Partial | `Product` | — |
| REST | `POST /products/{id}/images` | vendor_admin | Add image | `{ url, sort_order? }` | `201 ProductImage` | Use presign upload |
| REST | `DELETE /products/{id}/images/{image_id}` | vendor_admin | Remove image | — | `204` | — |

---

## E) Orders (Customer-facing)

| Protocol | Method/Path | Roles | Purpose | Request (key fields) | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /orders/price-quote` | customer | Price/ETA quote (no side-effect) | `{ vendor_id, outlet_id, customer_address_id, items[], delivery_window_id?, scheduled_at?, vehicle_type? }` | `{ subtotal, delivery_fee, service_fee, tax_total, discount_total, total_payable, eta_seconds }` | 200 OK |
| REST | `POST /orders` | customer | Create order | Quote fields + `{ note?, payment_method, promotion_codes?[] }` | `201 Order{ id, status, totals..., payment? }` | **Idempotency-Key** |
| REST | `GET /orders` | customer | List my orders | `status?,date_from?,date_to?,cursor,limit,include?` | `[Order]` | include: items,delivery,payment |
| REST | `GET /orders/{id}` | customer | Order detail | — | `Order + items + delivery + payment` | Ownership check |
| REST | `GET /orders/{id}/status-history` | customer | Status history | `cursor,limit` | `[OrderStatusHistory]` | — |
| REST | `POST /orders/{id}/cancel` | customer | Cancel order | `{ reason }` | `200 Order{status=CANCELLED}` | Allowed states only |
| REST | `POST /orders/{id}/apply-promo` | customer | Apply promo code | `{ code }` | `{ discount_amount, order:{ totals... } }` | Usage/time checks |
| REST | `DELETE /orders/{id}/promo/{code}` | customer | Remove promo | — | `200 Order{totals...}` | — |
| REST | `GET /orders/{id}/tracking` | customer | Live tracking snapshot | — | `{ delivery:{status,eta_seconds,courier?,last_location?} }` | Uses latest `DriverLocation` |
| WS | `ws topic: orders.{order_id}.tracking` | customer | Live stream tracking | subscribe by topic | stream: `{ status, eta_seconds, location, updated_at }` | Push updates in real-time |

---

## F) Orders (Vendor/Admin/Ops)

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /vendor/orders` | vendor_admin | Vendor orders | `status?,outlet_id?,date_from?,date_to?,cursor,limit` | `[Order]` | Scope by vendor |
| REST | `POST /orders/{id}/confirm` | vendor_admin | Confirm order | `{ note? }` | `200 Order{status=CONFIRMED}` | Transition rules |
| REST | `POST /orders/{id}/start-preparing` | vendor_admin | Start preparing | — | `200 Order{status=PREPARING}` | SLA timer |
| REST | `POST /orders/{id}/set-status` | ops/admin | Force status | `{ status_code, reason? }` | `200 Order` | Logged in history |
| REST | `GET /orders/search` | ops/admin | Advanced search | various filters | `[Order]` | For support dashboard |
| REST | `GET /orders/{id}/automation-logs` | ops/admin | Automation logs | — | `[AutomationLog]` | — |
| WS | `ws topic: vendor.{vendor_id}.orders` | vendor_admin | Realtime vendor order feed | subscribe by topic | stream: `{ order_id, status, event, payload }` | For vendor dashboard |
| WS | `ws topic: ops.orders` | ops/admin | Global ops feed | subscribe | stream of all order events | For NOC/ops map |

---

## G) Payments

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /orders/{id}/payments` | customer | Create payment intent | `{ method:"online"|"cod", gateway? }` | `201 Payment{ id,status,amount,payment_url? }` | **Idempotency-Key** |
| REST | `GET /orders/{id}/payments` | customer | List payments for order | — | `[Payment]` | — |
| REST | `GET /payments/{payment_id}` | customer | Payment detail | — | `Payment` | — |
| REST | `POST /orders/{id}/cod/mark-paid` | courier/admin | Mark COD paid | `{ amount }` | `200 Payment{status=paid}` | Sync order status |
| REST | `POST /payments/{id}/refund` | admin | Refund payment | `{ amount, reason? }` | `200 Payment{status=refunded|partial_refund}` | Amount checks |
| REST | `GET /payments/verify` | customer | Verify after redirect | `gateway_ref` | `{ ok:true, payment }` | For gateway callbacks |
| Webhook | `POST /webhooks/payments/{gateway}` | Public | PSP callback | gateway payload | `{ ok:true }` | HMAC signature, idempotent |
| WS | `ws topic: payments.{order_id}` | ops/admin | Payment events | subscribe | `{ payment_id,status,amount }` | Optional |

---

## H) Logistics, Couriers & Live Tracking

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /orders/{id}/delivery/assign` | ops/admin | Assign courier | `{ courier_id? }` | `201 Delivery{status=ASSIGNED}` | Auto-select if null |
| REST | `GET /orders/{id}/delivery` | customer/vendor/ops | Get delivery | — | `Delivery` | — |
| REST | `GET /deliveries/{delivery_id}` | courier/vendor/ops | Delivery detail | — | `Delivery` | RBAC |
| REST | `GET /courier/deliveries` | courier | My deliveries | `status?` | `[Delivery]` | Sort by `assigned_at` |
| REST | `POST /deliveries/{id}/accept` | courier | Accept mission | — | `200 Delivery{status=EN_ROUTE_PICKUP}` | 409 on race |
| REST | `POST /deliveries/{id}/decline` | courier | Decline mission | `{ reason? }` | `200` | Triggers reassignment |
| REST | `POST /deliveries/{id}/status` | courier/ops | Update status | `{ status_code, failure_reason? }` | `200 Delivery` | Transition rules |
| REST | `POST /deliveries/{id}/locations` | courier | Batch GPS points | `{ points:[{lat,lng,recorded_at,speed_kmh?,heading_deg?}] }` | `202 { accepted:n }` | **Idempotency-Key** per batch |
| REST | `GET /deliveries/{id}/locations` | courier/vendor/ops | Get GPS path | `from?,to?,cursor,limit` | `[DriverLocation]` | 7–14d retention |
| REST | `POST /deliveries/{id}/pod` | courier | Upload POD | `{ photo_url?, receiver_name?, receiver_signature_url?, otp_code? }` | `201 ProofOfDelivery` | Private storage |
| REST | `POST /deliveries/{id}/verify-otp` | courier | Verify delivery OTP | `{ otp_code }` | `200 Delivery{status=DELIVERED}` | 422 on mismatch |
| REST | `PATCH /courier/location` | courier | Courier heartbeat/location | `{ lat,lng,speed_kmh?,heading_deg? }` | `200 { ok:true }` | Updates `Courier.last_seen_at` |
| WS | `ws topic: courier.{courier_id}.assignments` | courier | Live job assignments | subscribe | `{ delivery_id, action:"assign"|"cancel", meta... }` | Push to courier app |
| WS | `ws topic: deliveries.{delivery_id}.status` | customer/vendor/ops | Live delivery status | subscribe | `{ delivery_id,status,eta_seconds }` | Optional fine-grained topic |

---

## I) Promotions

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /promotions/validate` | customer | Validate promo against context | `{ code, order_context:{ vendor_id,outlet_id,items[], total_before_discount } }` | `{ valid, reason?, expected_discount }` | No side-effect |
| REST | `GET /promotions` | admin | List promos | `active?,cursor,limit` | `[Promotion]` | — |
| REST | `POST /promotions` | admin | Create promo | fields of table | `201 Promotion` | — |
| REST | `PATCH /promotions/{id}` | admin | Update promo | partial | `Promotion` | — |

---

## J) Notifications

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /notifications` | customer/vendor/courier | List notifications to me | `cursor,limit,since?` | `[Notification]` | Log only |
| REST | `POST /notifications/test` | admin | Send test notification | `{ user_id, channel, template, payload_json? }` | `202 { queued:true }` | For debugging |
| WS | `ws topic: user.{user_id}.notifications` | any | Realtime notif stream | subscribe | `{ id, channel, template, payload, sent_at }` | Optional |

---

## K) Service Zones, Delivery Windows, Shipping Rates

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /service-zones` | Any | List zones | `city?,active?,cursor,limit` | `[ServiceZone]` | — |
| REST | `GET /service-zones/{id}` | Any | Zone detail | — | `ServiceZone` | — |
| REST | `POST /service-zones` | admin | Create zone | `{ name, city, polygon_geojson, is_active }` | `201 ServiceZone` | Prefer PostGIS |
| REST | `PATCH /service-zones/{id}` | admin | Update zone | partial | `ServiceZone` | — |
| REST | `GET /delivery-windows` | Any | List windows | `zone_id?,date?` | `[DeliveryWindow]` | Enforce `cutoff_time` server-side |
| REST | `POST /delivery-windows` | admin | Create window | fields | `201 DeliveryWindow` | — |
| REST | `PATCH /delivery-windows/{id}` | admin | Update window | partial | `DeliveryWindow` | — |
| REST | `GET /shipping/rates` | vendor/ops | Get rates | `zone_id,vehicle_type?` | `[ShippingRate]` | — |
| REST | `GET /shipping/quote` | customer | Shipping quote | `outlet_id,address_id,vehicle_type?,distance_meters?` | `{ base_fee, per_km_fee, min_fee, max_fee, final_fee }` | Compute distance if absent |

---

## L) Automations & Audit

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `POST /automations/recalculate-eta` | ops/admin | Recalc ETA | `delivery_id` | `{ eta_seconds }` | For traffic changes |
| REST | `POST /automations/assign-courier` | ops/admin | (Re)assign courier | `{ order_id, courier_id? }` | `Delivery` | Used in declines |
| REST | `GET /orders/{id}/automation-logs` | ops/admin | View logs | — | `[AutomationLog]` | — |
| WS | `ws topic: ops.automations` | ops/admin | Realtime automation events | subscribe | `{ order_id, action, status, message, executed_at }` | Ops feed |

---

## M) Meta, Health, Uploads, Version, Realtime

| Protocol | Method/Path | Roles | Purpose | Request | Response | Notes |
|---|---|---|---|---|---|---|
| REST | `GET /meta/enums` | Any | List enums | — | `{ user_role[], vehicle_type[], payment_method[], payment_status[], notification_channel[], actor_type[] }` | For clients |
| REST | `GET /meta/statuses` | Any | Order/Delivery status list | `type=order|delivery` | `{ items:[{code,name,is_terminal?}] }` | Seed UI |
| REST | `GET /health` | Public | Health check | — | `{ status:"ok", time }` | For LB |
| REST | `GET /version` | Public | Build/version info | — | `{ version, commit_sha, build_at }` | Debug |
| REST | `POST /uploads/presign` | vendor_admin/courier | Presign upload | `{ purpose, content_type }` | `{ upload_url, public_url, expires_at }` | Direct to object storage |
| WS | `GET /ws` | Auth roles | WebSocket upgrade | `token` (query) | — | Topics (pub/sub) listed above |

---

## WS — Topics & Event Shapes (Summary)
- `orders.{order_id}.tracking` → `{ status, eta_seconds, location:{lat,lng,recorded_at}, updated_at }`
- `vendor.{vendor_id}.orders` → `{ order_id, status, event, payload }`
- `ops.orders` → stream of all order events
- `courier.{courier_id}.assignments` → `{ delivery_id, action:"assign"|"cancel", meta }`
- `deliveries.{delivery_id}.status` → `{ delivery_id, status, eta_seconds }`
- `payments.{order_id}` (optional) → `{ payment_id, status, amount }`
- `user.{user_id}.notifications` (optional) → `{ id, channel, template, payload, sent_at }`

**WS Actions (client → server over `/ws`):**
```jsonc
{ "action":"subscribe", "topics":["orders.123.tracking","vendor.45.orders"] }
{ "action":"unsubscribe", "topics":["orders.123.tracking"] }
{ "action":"ping", "ts": 1731234567 }
```
**WS Acks (server → client):**
```jsonc
{ "type":"ack", "action":"subscribe", "ok":true, "topics":["orders.123.tracking"] }
{ "type":"event", "topic":"orders.123.tracking", "data":{...} }
```

---

## Webhooks
- `POST /webhooks/payments/{gateway}` → PSP callbacks (HMAC verify, idempotent).

---

## Coverage Map (DB ↔ API)
- **User/Courier/Notification** → A, H, J  
- **Vendor/VendorOutlet/Product/ProductImage** → C, D  
- **Order/OrderItem/OrderStatus/OrderStatusHistory/OrderPromotion/Promotion** → E, F, I  
- **Delivery/DeliveryStatus/DriverLocation/ProofOfDelivery** → H  
- **Payment** → G  
- **ServiceZone/DeliveryWindow/ShippingRate** → K  
- **AutomationLog** → L  
- **Meta/Health/Upload/WS** → M

---

### Implementation Tips
- Enforce status transitions server-side; every change → `OrderStatusHistory` with `actor_type/actor_id`.
- Keep financial totals snapshotted and consistent after promos/shipping changes.
- Secure POD media (short‑lived signed URLs, restricted buckets).
- GPS retention 7–14 days; purge afterwards.
- Use optimistic concurrency for courier accept/assign (`409` on conflicts).
- Observability: structured logs, key metrics, distributed tracing.

