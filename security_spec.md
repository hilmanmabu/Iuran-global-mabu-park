# Security Specification — Mabu Park Iuran & Partisipasi

## 1. Data Invariants
1. **Single Active Program Public Visibility**: Unauthenticated residents can only read `/settings/public`, the active `/programs/{activeProgramId}` document, and `/programs/{activeProgramId}/payments/{paymentId}` documents. Inactive programs and officer PII (`/officers/{officerId}`) are strictly denied to public readers.
2. **RBAC Authority (Admin Aplikasi & Bendahara)**:
   - Only verified Google accounts (`request.auth.token.email_verified == true`) whose email matches the bootstrapped Admin Aplikasi (`hilmanmabu@gmail.com`) or an active `/officers/{sanitizedEmail}` document with `role == 'admin'` or `role == 'bendahara'` can write program/payment data.
   - Only `admin` (Admin Aplikasi) can manage `/officers/{officerId}` or delete `/programs/{programId}`.
   - `bendahara` can create/edit programs, switch the active program, and create/update/delete resident payment records.
3. **Master Gate**: Every read/write on `/programs/{programId}/payments/{paymentId}` validates that the parent `/programs/{programId}` document exists.
4. **Strict Schema & Immutability**: All creates enforce `hasAll` + `hasOnly`, all updates enforce `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`, `createdAt` and `createdBy` are immutable, and timestamps must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Payment Tampering**: Public user attempts `update` on `/programs/17an/payments/B1_1` to set `statusBayar: "lunas"`.
2. **Unverified Email Spoofing**: Authenticated user with `email: "hilmanmabu@gmail.com"` but `email_verified: false` attempts to write `/settings/public`.
3. **PII Leak Attempt**: Unauthenticated or regular resident user attempts `get` or `list` on `/officers/hilmanmabu_gmail_com`.
4. **Privilege Escalation by Bendahara**: Bendahara attempts `create` or `update` on `/officers/{id}` to promote themselves to `role: "admin"`.
5. **Shadow Field Injection on Payment**: Admin attempts `create` on `/programs/17an/payments/A1_1` with an extra ghost field `isSuperVerified: true`.
6. **Value Poisoning on Payment**: Bendahara attempts `update` on `/programs/17an/payments/A1_1` setting `totalIuran: -50000` or `statusBayar: "gratis"`.
7. **ID Poisoning Attack**: Admin attempts `create` on `/programs/../../evil` or a 200-character document ID.
8. **Unbounded Array Attack**: Officer attempts `create` on `/programs/17an/payments/A1_1` with `partisipasi` array of 25 strings.
9. **Client Timestamp Forgery**: Officer attempts `create` on `/programs/new_prog` with client-forged `createdAt` instead of `request.time`.
10. **Immutable Field Mutation**: Officer attempts `update` on `/programs/17an` changing `createdBy` or `createdAt`.
11. **Orphaned Subcollection Write**: Officer attempts `create` on `/programs/nonexistent_program/payments/A1_1`.
12. **Inactive Program Scraping**: Unauthenticated user attempts `list` on `/programs` or `get` on an inactive `/programs/maulidan` document when `activeProgramId == "17an"`.
