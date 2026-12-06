# DriveLedger Security Specification

## 1. Data Invariants
1. A `DriverProfile` at `/users/{userId}` can only be read or modified by the verified authenticated user whose `request.auth.uid == userId`.
2. Users cannot list `/users` to prevent PII or profile enumeration.
3. A `LogEntry` at `/users/{userId}/logEntries/{entryId}` cannot exist without an existing parent `/users/{userId}` profile owned by `request.auth.uid`.
4. `ownerId`, `uid`, `id`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. `endKm` must always be greater than or equal to `startKm`, and all monetary/distance fields are strictly bounded.
6. All string fields enforce strict `.size()` caps and ID/date/time fields enforce strict regex patterns.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating a `LogEntry` with `request.auth == null`.
2. **Unverified Email Write**: Creating a `LogEntry` with `request.auth.token.email_verified == false`.
3. **Cross-Tenant Read**: Reading `/users/otherUid/logEntries/entry1` while authenticated as `myUid`.
4. **Cross-Tenant List**: Listing `/users/otherUid/logEntries` while authenticated as `myUid`.
5. **Identity Spoofing on Create**: Creating `/users/myUid/logEntries/e1` with `ownerId: "otherUid"`.
6. **Shadow Field Injection**: Creating a `LogEntry` with an extra key `isAdmin: true` or `verifiedByCompany: true`.
7. **ID Poisoning**: Creating a document at `/users/myUid/logEntries/invalid$id!` or ID > 128 chars.
8. **Immutable Field Tampering**: Updating `createdAt` or `ownerId` on an existing `LogEntry`.
9. **Client Timestamp Forgery**: Creating a `LogEntry` with a backdated client timestamp instead of `request.time`.
10. **Negative Odometer / Reversed KM**: Creating a `LogEntry` where `endKm < startKm` or `fuelCost < 0`.
11. **Orphaned Subcollection Write**: Creating `/users/myUid/logEntries/e1` before parent `/users/myUid` exists.
12. **Resource Exhaustion**: Writing a `notes` string of 5,000 characters (exceeding 300-char limit).
