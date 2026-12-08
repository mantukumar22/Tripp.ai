# TripSplit Firestore Security Specification

## Data Invariants
1. Only authenticated users with verified emails (`request.auth.token.email_verified == true`) may access any TripSplit data.
2. Only members listed under `/trips/{tripId}/access/{uid}` can read a trip or any of its `members`, `stops`, `legs`, or `expenses` subcollections.
3. Unscoped `list` queries on `/trips` and `/joinCodes` are forbidden to prevent scraping other groups' trips or brute-forcing invite codes.
4. Joining a trip requires a valid, active `/joinCodes/{code}` document matching `tripId` while the trip is open (`isClosed == false`).
5. Only an `admin` (verified via `/trips/{tripId}/access/{uid}.role == 'admin'`) may modify trip settings, close a trip, or add/edit/delete members.
6. Once a trip has `isClosed == true`, all writes (`create`, `update`, `delete`) to the trip and its `members`, `stops`, `legs`, `expenses`, and `access` subcollections are rejected.
7. Every update must increment `version` by 1 and set `updatedAt == request.time`, preventing silent overwrites.
8. Only an `admin` may save an expense with a non-empty `manuallyIncludedIds` array.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/trips/t1`.
2. Non-member `list` query on `/trips` or `/trips/t1/expenses`.
3. Non-member `list` scan on `/joinCodes`.
4. Non-member creating `/trips/t1/access/{attackerUid}` with an invalid or mismatched `joinCode`.
5. Joining user creating `/trips/t1/access/{uid}` with `role: "admin"` instead of `"member"`.
6. Non-admin member updating `/trips/t1` settings (`isClosed: true` or `currency: "USD"`).
7. Non-admin member creating or modifying `/trips/t1/members/{m1}` (changing `joinedAt` or `role`).
8. Any user writing a new expense to a closed trip (`isClosed: true`).
9. Any user updating a stop or leg on a closed trip (`isClosed: true`).
10. Non-admin member saving an expense with `manuallyIncludedIds: ["neha"]`.
11. Shadow update injecting ghost field `isVerified: true` onto `/trips/t1/expenses/e1`.
12. Stale or forged `version` / `updatedAt` timestamp (not equal to `request.time`) on `/trips/t1/stops/s1`.
