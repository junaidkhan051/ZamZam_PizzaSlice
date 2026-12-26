# Zam Zam Pizza Slice — Security & Data Invariants Spec

## Core Invariants
1. **Default Deny**: Root match rejects all reads and writes unless explicitly matched below.
2. **No Self-Assigned Roles**: `users/{uid}` never accepts a `role`, `isAdmin`, or `permissions` field. Admin status is granted only via `/admins/{uid}` existence or verified email claim matching the workspace owner email (`unknownjk8356@gmail.com`).
3. **Immutable Order Financial Fields**: Once created with `serverValidated: true`, `orderNumber`, `customerUid`, `items`, `subtotal`, `deliveryFee`, `discount`, `voucherCode`, `total`, `paymentMethod`, and `createdAt` can never be mutated by any client update.
4. **Action-Based Order Transitions**:
   - Customer can only cancel their own order while `status == 'confirmed'`, modifying solely `status` (`'cancelled'`) and `updatedAt` (`request.time`).
   - Admin can update `status`, `progressPercent`, `estimatedDeliveryMinutes`, and `updatedAt`.
   - Terminal states (`delivered`, `cancelled`) are locked against non-admin mutations.
5. **PII Isolation**:
   - Customers may only `get`/`list` their own `/users/{uid}` document and `/orders` where `resource.data.customerUid == request.auth.uid`.
   - Only admins may `list` `/users` or all `/orders`, or `list` `/promos`.
6. **Server-Authoritative Pricing**:
   - `/api/orders/validate` verifies Firebase Bearer ID token via `firebase-admin/auth`, recomputes every item base price, size price, crust/cheese/topping add-on, delivery fee, and promo discount from `src/server/catalogPricing.ts`, and rejects tampered or malformed payloads.

## Dirty Dozen Attack Payloads (Expected: DENY)
1. **Unauthenticated order create** (`request.auth == null`) -> DENY
2. **Unverified email order create** (`email_verified == false`) -> DENY
3. **Order spoofing another customerUid** (`incoming.customerUid != auth.uid`) -> DENY
4. **Order created with pre-delivered status** (`status: 'delivered'`) -> DENY
5. **Order created with wrong math** (`total != subtotal + deliveryFee - discount`) -> DENY
6. **Pickup order with nonzero delivery fee** -> DENY
7. **Customer reading another user's order via `get` or unbounded `list`** -> DENY
8. **Customer injecting `role: 'admin'` into `/users/{uid}`** -> DENY
9. **Customer creating `/admins/{uid}` document** -> DENY
10. **Customer altering `total` or `items` on an existing order** -> DENY
11. **Customer cancelling an order already `baking` or `delivered`** -> DENY
12. **Non-admin creating, modifying, or deleting `/menuItems` or `/promos`** -> DENY
