# Security Specification & Verification

## 1. Architecture & Trust Boundaries
- **Client-Only Data-Driven Platform**: No AI APIs, Gemini SDKs, or paid third-party backend servers are used. All eligibility matching runs deterministically in TypeScript inside the browser against Cloud Firestore catalog documents.
- **Public Catalog Reads (`isPublished == true`)**: Students can read published `/streams`, `/subjects`, `/universities`, and `/courses` without signing in. Unpublished drafts (`isPublished == false`) are readable only by verified admins.
- **Curator-Only Writes (`isAdmin()`)**: Only verified administrators (`linukasenadheera@gmail.com` with `email_verified == true`, or users with an existing document in `/admins/{uid}` and `email_verified == true`) may create, update, or delete catalog records.
- **Default-Deny Catch-All**: `match /{document=**} { allow read, write: if false; }` denies access to any unspecified collection or path.

## 2. Schema, Referential & Immutability Invariants
1. **Multi-Basket Subject Categorization (`Subject.baskets`)**: Every `/subjects/{subjectId}` document requires a `baskets` array of `1..3` items where every element is strictly validated against `['basket-1', 'basket-2', 'basket-3']` (`isValidBasketList3NonEmpty`), allowing a subject to belong to multiple baskets while preventing duplicate selection in the student UI.
2. **Exhaustive 3-Basket Pathway Validation (`isValidPathwayList`)**: Every pathway object in `courses.pathways` (index `0` through `7`) is validated—not just `pathways[0]`—enforcing strict key allowlists (`label`, `streamIds`, `basket1SubjectIds`, `basket2SubjectIds`, `basket3SubjectIds`, plus optional legacy keys), non-empty subject selections in all three baskets (`1..30` valid IDs per basket), and bounded lengths.
3. **Exhaustive List-Item Validation**:
   - `Subject.streamIds` (`<= 10`), `Subject.cannotCombineWithIds` (optional, `<= 20`), `DegreeCourse.allowedStreamIds` (`<= 10`), `Pathway.streamIds` (`<= 10`), `Pathway.basket1SubjectIds` (`1..100`), `Pathway.basket2SubjectIds` (`1..100`), and `Pathway.basket3SubjectIds` (`1..100`) validate boundary elements against `isValidListId()` (`1..64` chars).
   - `University.faculties` (`<= 25`) validates **every single element** (`1..120` chars).
4. **Safe URL Validation**: `University.website` must be empty or match `^https?://.*` (blocking `javascript:` and `data:` schemes in both Firestore rules and UI link rendering).
5. **Course-to-University Referential Integrity**: Every `DegreeCourse` create or update verifies that `universityId` exists in `/universities` (or is created atomically in the same batch via `existsAfter()`).
6. **Immutable Provenance & Server Timestamps**: `id`, `createdBy`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`. Updates enforce `affectedKeys().hasOnly([...])` alongside full-document validation.
7. **Admin Escalation Prevention**: Non-admin users cannot create, update, or delete `/admins/{uid}` documents; `update` on `/admins/{uid}` is always `false`.

## 3. Adversarial Test Scenarios (Expected: PERMISSION_DENIED)
1. **Unauthenticated Course Write**: Anonymous client attempts `setDoc(/courses/eng_uom, ...)`.
2. **Unverified Admin Email Spoof**: User with `email: "linukasenadheera@gmail.com"` and `email_verified: false` attempts to write a university.
3. **Non-Admin Authenticated Write**: Verified non-admin user attempts to create a subject or stream.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(/admins/selfUid, { role: "admin" })`.
5. **Shadow Key Injection**: Admin includes an unallowed field (e.g., `extraFlag: true`) on a course, university, or nested pathway object.
6. **Secondary Pathway Tampering**: Admin submits a course where `pathways[0]` is valid, but `pathways[1]` omits `basket3SubjectIds` or has an empty `basket2SubjectIds` list.
7. **Secondary List-Item Poisoning**: Admin submits a subject or course where `streamIds[0]` or `basket1SubjectIds[0]` is valid, but a later element contains invalid characters (`"../bad"`) or non-string values.
8. **Invalid Subject Basket Assignment**: Admin submits a subject with an empty `baskets: []` array, `> 3` items, or an unrecognized basket value (e.g., `['basket-1', 'basket-4']`).
9. **Invalid Faculty List Entry**: Admin submits a university where `faculties[0]` is valid, but `faculties[1]` is empty or exceeds 120 characters.
10. **Unsafe Website Scheme**: Admin submits `website: "javascript:alert(1)"` on a university.
11. **Orphaned Course Creation**: Admin creates a course referencing a non-existent `universityId`.
12. **Immutable Field Tampering / Unpublished Draft Scraping**: Admin modifies `createdBy` on update, or unauthenticated user lists `/courses` without `isPublished == true`.
