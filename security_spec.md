# SIA Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. Strict Tenant/Owner Isolation: Every document lives under `/users/{userId}` and can only be accessed (`get`, `list`, `create`, `update`, `delete`) by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Identity Integrity: Every document inside `/users/{userId}` and its subcollections must store `uid == request.auth.uid`, and `uid` is immutable after creation.
3. Master Gate: Subcollections (`settings`, `conversations`, `games`, `images`) require ownership verification against both the path wildcard `userId` and the parent `/users/{userId}` profile existence for writes.
4. No Shadow Fields: Every `create` enforces exact keys via `hasAll` + `hasOnly`, and every `update` uses action-based `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
5. Temporal Integrity: `createdAt` on create and `updatedAt` on create/update must equal `request.time`. `createdAt` is immutable on update.
6. Volumetric Bounds: Every string, list, and document ID is strictly bounded in size (including regex validation `^[a-zA-Z0-9_\-]+$` on IDs).
7. PII Isolation: `email` resides strictly inside `/users/{userId}` readable only by the owner.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/alice/conversations/conv_1`.
2. Authenticated user `bob` reading `/users/alice` (PII leak attempt).
3. Authenticated user `bob` listing `/users/alice/games` without matching `uid`.
4. Unverified email user `charlie` (`email_verified: false`) writing `/users/charlie`.
5. User `alice` creating `/users/alice/conversations/conv_1` with spoofed `uid: "bob"`.
6. User `alice` creating `/users/alice` with shadow field `isAdmin: true`.
7. User `alice` updating `/users/alice/settings/prefs` to inject ghost field `role: "admin"`.
8. User `alice` creating `/users/alice/games/bad$id` with invalid path characters / >128 chars.
9. User `alice` creating `/users/alice/conversations/conv_2` with spoofed `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. User `alice` updating `/users/alice/conversations/conv_1` to mutate immutable `uid` or `createdAt`.
11. User `alice` creating `/users/alice/conversations/conv_3` with `messages` containing 100 entries (> 80 max) or non-map element `[ "evil" ]`.
12. User `alice` writing `/users/alice/images/img_1` with `style: "hacked"` or `dataUrl` exceeding 240,000 chars.
