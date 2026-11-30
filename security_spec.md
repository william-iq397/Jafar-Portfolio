# Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Any unspecified collection or path is denied by default.
2. **Admin-Only Mutations**: Only verified administrator accounts (`request.auth.token.email_verified == true` and email in allowlist `['hsenmhmd1022@gmail.com', 'jafar@admin.com']`, or an existing `/admins/{uid}` document for single-doc operations) may create, update, or delete any portfolio document.
3. **Published-Only Public Visibility**: Unauthenticated visitors may only list/get `planets` where `visible == true` and `projects` where `published == true`. Hidden planets and draft projects require admin authorization.
4. **Strict Payload Keys & Types**: Every document write validates `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, exact types, bounded string lengths, bounded array sizes, valid hex color formats, and server timestamp checks (`createdAt == request.time`, `updatedAt == request.time`, `createdAt` immutable on update).
5. **Path ID Hardening**: All document IDs (`planetId`, `projectId`, `experienceId`, `skillId`, `educationId`, `certificationId`, `linkId`, `adminId`) must match `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars.
6. **Zero List-Query Lookups**: `allow list` rules never invoke `get()` or `exists()`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Write**: Anonymous `create` on `/planets/p1` -> `PERMISSION_DENIED`.
2. **Non-Admin Signed-In Write**: Authenticated user (`attacker@gmail.com`) `create` on `/projects/pr1` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: User with `email: 'jafar@admin.com'` and `email_verified: false` (and not in `/admins/{uid}`) attempting `update` on `/settings/general` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Admin `create` on `/planets/p2` including an unexpected ghost field `{ isVerified: true }` -> `PERMISSION_DENIED`.
5. **Hidden Planet Public Scrape**: Unauthenticated `get` or `list` on `/planets/hidden1` where `visible == false` -> `PERMISSION_DENIED`.
6. **Draft Project Public Scrape**: Unauthenticated `get` or `list` on `/projects/draft1` where `published == false` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Admin `create` on `/planets/invalid$id..123` -> `PERMISSION_DENIED`.
8. **Payload Exhaustion (Denial of Wallet)**: Admin `create` on `/projects/pr2` with `detailedDescription` > 8000 chars or `technologies` array > 30 items -> `PERMISSION_DENIED`.
9. **Timestamp Forgery**: Admin `create` on `/skills/s1` with client-forged `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Admin `update` on `/experience/e1` changing `createdAt` -> `PERMISSION_DENIED`.
11. **Self-Assigned Admin Escalation**: Non-admin authenticated user `create` on `/admins/{ownUid}` -> `PERMISSION_DENIED`.
12. **Type Poisoning on Update**: Admin `update` on `/planets/p1` setting `orbitRadius: "large"` (string instead of number) -> `PERMISSION_DENIED`.
