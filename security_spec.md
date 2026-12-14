# Security Specification & Threat Model

## 1. Data Invariants
1. **Books Catalog Integrity**: Only verified administrators (`isAdmin()`) may create, update, or delete documents in `/books/{bookId}`. All book prices must be positive (`>= 1 && <= 2000`), stock non-negative (`>= 0 && <= 10000`), and strings strictly bounded.
2. **Pickup Points & Store Config Integrity**: Only verified administrators may create, update, or delete `/pickupPoints/{pointId}` and `/storeConfig/{configId}`. Coordinates (`lat`, `lng`) must fall within valid geographic bounds (`-90..90`, `-180..180`).
3. **User Location PII Isolation**: `/userLocations/{userId}` stores personal addresses and coordinates. Only the owning user (`request.auth.uid == userId`) or a verified administrator may read or write that document, and `incoming().userId` must strictly equal `request.auth.uid`.
4. **Order Ownership & State Machine**:
   - Orders must bind `userId == request.auth.uid` on creation and preserve `userId` and `createdAt` immutably on update.
   - New orders created by users must start in `status == 'pending'` with server timestamps (`request.time`).
   - Users can read (`get` and `list`) only their own orders (`resource.data.userId == request.auth.uid`), while admins can read all orders.
   - Users may only cancel their own `'pending'` orders (updating only `status` and `updatedAt`). Once an order reaches a terminal state (`'delivered'` or `'cancelled'`), non-admin modifications are strictly blocked.
5. **Privilege Escalation Prevention**: Only the bootstrapped primary administrator (`sripathiasish@gmail.com` with `email_verified == true`) may modify `/admins/{adminUid}`. Unverified emails are always denied write privileges.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Order**: Creating an order with an extra `isPaidAdminOverride: true` field -> rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on Order**: Creating an order with `userId: "victim-uid"` while authenticated as `"attacker-uid"` -> rejected by `data.userId == request.auth.uid`.
3. **Status Shortcutting on Order Create**: Creating an order directly with `status: "delivered"` -> rejected by `incoming().status == 'pending'`.
4. **Terminal State Mutation**: Non-admin attempting to re-open a `"cancelled"` or `"delivered"` order -> rejected by `existing().status == 'pending'`.
5. **Non-Admin Book Creation**: Standard user attempting to create a `$0.01` book in `/books/hack` -> rejected by `isAdmin()`.
6. **Non-Admin Pickup Point Tampering**: Standard user attempting to set `deliveryFee: 0` on `/pickupPoints/hub1` -> rejected by `isAdmin()`.
7. **PII Cross-User Read**: Standard user reading `/userLocations/otherUser` -> rejected by `isOwner(userId) || isAdmin()`.
8. **Blanket Order List Scraping**: Standard user running `getDocs(collection(db, 'orders'))` without a `where('userId', '==', uid)` filter -> rejected by `resource.data.userId == request.auth.uid` in `allow list`.
9. **Resource Exhaustion / ID Poisoning**: Creating `/orders/` with a 500-character document ID or `10000`-character description -> rejected by `isValidId()` (`<= 128` chars) and string `.size()` checks.
10. **Email Spoofing Without Verification**: Token with `email == 'sripathiasish@gmail.com'` and `email_verified == false` -> rejected by `isVerified()`.
11. **Timestamp Forgery**: Creating an order with a backdated `createdAt` timestamp instead of `serverTimestamp()` -> rejected by `incoming().createdAt == request.time`.
12. **Self-Promotion to Admin**: Standard user writing their own UID into `/admins/{myUid}` -> rejected by `isPrimaryAdmin()`.
