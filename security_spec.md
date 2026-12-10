# Security Specification & Verification

## 1. Architecture & Trust Boundaries
- **Client-Only Data-Driven Platform**: No AI APIs, Gemini SDKs, or paid third-party backend servers are used. All eligibility matching runs deterministically in TypeScript inside the browser against Cloud Firestore catalog documents.
- **Public Catalog Reads (`isPublished == true`)**: Students can read published `/streams`, `/subjects`, `/universities`, and `/courses` without signing in. Unpublished drafts (`isPublished == false`) are readable only by verified admins.
- **Curator-Only Writes (`isAdmin()`)**: Only verified administrators (`linukasenadheera@gmail.com` with `email_verified == true`, or users with an existing document in `/admins/{uid}` and `email_verified == true`) may create, update, or delete catalog records.
- **Default-Deny Catch-All**: `match /{document=**} { allow read, write: if false; }` denies access to any unspecified collection or path.

## 2. Schema, Referential & Immutability Invariants
1. **Exhaustive Pathway Validation (`isValidPathwayList`)**: Every pathway object in `courses.pathways` (index `0` through `11`) is validated—not just `pathways[0]`—enforcing strict key allowlists (`label`, `streamIds`, `requiredSubjectIds`, `electiveSubjectIds`, `electivePickCount`), bounded lengths, and valid ranges (`electivePickCount` in `0..3`).
2. **Exhaustive List-Item Validation**:
   - `Subject.streamIds` (`<= 10`), `DegreeCourse.allowedStreamIds` (`<= 10`), `Pathway.streamIds` (`<= 10`), `Pathway.requiredSubjectIds` (`<= 3`), and `Pathway.electiveSubjectIds` (`<= 20`) validate **every single element** against `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length `1..64`), not just index `0`.
   - `University.faculties` (`<= 25`) validates **every single element** (`1..120` chars).
3. **Safe URL Validation**: `University.website` must be empty or match `^https?://.*` (blocking `javascript:` and `data:` schemes in both Firestore rules and UI link rendering).
4. **Course-to-University Referential Integrity**: Every `DegreeCourse` create or update verifies that `universityId` exists in `/universities` (or is created atomically in the same batch via `existsAfter()`).
5. **Immutable Provenance & Server Timestamps**: `id`, `createdBy`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`. Updates enforce `affectedKeys().hasOnly([...])` alongside full-document validation.
6. **Admin Escalation Prevention**: Non-admin users cannot create, update, or delete `/admins/{uid}` documents; `update` on `/admins/{uid}` is always `false`.

## 3. Adversarial Test Scenarios (Expected: PERMISSION_DENIED)
1. **Unauthenticated Course Write**: Anonymous client attempts `setDoc(/courses/eng_uom, ...)`.
2. **Unverified Admin Email Spoof**: User with `email: "linukasenadheera@gmail.com"` and `email_verified: false` attempts to write a university.
3. **Non-Admin Authenticated Write**: Verified non-admin user attempts to create a subject or stream.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(/admins/selfUid, { role: "admin" })`.
5. **Shadow Key Injection**: Admin includes an unallowed field (e.g., `extraFlag: true`) on a course, university, or nested pathway object.
6. **Secondary Pathway Tampering**: Admin submits a course where `pathways[0]` is valid, but `pathways[1]` has a missing required key, an invalid `electivePickCount` (e.g., `5`), or an invalid subject ID.
7. **Secondary List-Item Poisoning**: Admin submits a subject or course where `streamIds[0]` is valid, but `streamIds[1]` or `electiveSubjectIds[2]` is a number, empty string, or contains invalid characters (`"../bad"`).
8. **Invalid Faculty List Entry**: Admin submits a university where `faculties[0]` is valid, but `faculties[1]` is empty or exceeds 120 characters.
9. **Unsafe Website Scheme**: Admin submits `website: "javascript:alert(1)"` on a university.
10. **Orphaned Course Creation**: Admin creates a course referencing a non-existent `universityId`.
11. **Immutable Field Tampering / Forged Timestamp**: Admin attempts to modify `createdBy`/`createdAt` or send a client timestamp instead of `serverTimestamp()`.
12. **Unpublished Draft Scraping**: Unauthenticated user runs `list` on `/courses` without filtering `isPublished == true` when unpublished drafts exist.
