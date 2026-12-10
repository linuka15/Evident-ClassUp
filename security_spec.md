# Security Specification & Payload-First Verification

## 1. Data Invariants
1. **Curator-Only Mutations**: Only verified administrators (`linukasenadheera@gmail.com` with `email_verified == true` or documents present in `/admins/{uid}`) may create, update, or delete records in `/streams`, `/subjects`, `/universities`, `/courses`, and `/admins`.
2. **Public Published Catalog Reads**: Unauthenticated students may read (`get` / `list`) documents in `/streams`, `/subjects`, `/universities`, and `/courses` only when `isPublished == true`. Drafts (`isPublished == false`) are readable only by admins.
3. **Referential Integrity**: Every `DegreeCourse` document must reference an existing (or same-batch created) `University` via `universityId`.
4. **Immutable Provenance & Temporal Integrity**: `id`, `createdBy`, and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Schema & Bounds**: Unknown shadow keys, oversized strings, oversized arrays, and non-matching document IDs (`^[a-zA-Z0-9_\-]+$`) are rejected.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Course Write**: Anonymous user attempts `setDoc(/courses/eng_uom, ...)`.
2. **Unverified Admin Email Spoof**: User with `email: "linukasenadheera@gmail.com"` and `email_verified: false` attempts to write a university.
3. **Non-Admin Authenticated Write**: Verified user `student@example.com` attempts to create a subject.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(/admins/selfUid, { role: "admin" })`.
5. **Shadow Key Injection**: Admin attempts to include `extraBackdoorFlag: true` on a course document.
6. **Oversized String / DoW Attack**: Admin attempts to store a 2,000-character string in `university.name`.
7. **ID Poisoning**: Admin attempts to create a document with an invalid ID containing spaces or > 128 characters.
8. **Orphaned Course Creation**: Admin attempts to create a course whose `universityId` does not exist in `/universities`.
9. **Immutable Field Tampering**: Admin attempts to alter `createdAt` or `createdBy` during an `update`.
10. **Forged Timestamp**: Client sends a past or future `updatedAt` timestamp instead of `serverTimestamp()`.
11. **Blanket Unpublished Draft Scrape**: Student attempts `list` on `/courses` without filtering `where('isPublished', '==', true)` when drafts exist.
12. **Array Overflow**: Admin attempts to attach > 12 pathways to a single course or > 25 faculties to a university.
