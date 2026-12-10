# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Partial Pathway Validation | `firestore.rules` | 150 | Only `pathways[0]` in a course's `pathways` array was checked by `isValidPathway()`. | Medium | Fixed | Added `isValidPathwayList()` validating every pathway index `0..11`. |
| Partial List-Item Validation | `firestore.rules` | 48 | `isValidStringList()` only checked `listVal[0] is string` without validating later items or ID format. | Medium | Fixed | Added `isValidIdList3()`, `isValidIdList10()`, `isValidIdList20()`, and `isValidFacultyList25()` checking every index. |
| Unchecked Website URL Scheme | `firestore.rules`, `src/lib/catalogService.ts`, `src/components/UniversityDirectory.tsx` | 45, 38, 212 | University `website` strings accepted any scheme (e.g. `javascript:`). | Medium | Fixed | Enforced `https?://` matching in `firestore.rules`, `assertSafeWebsiteUrl()`, and link rendering. |
| Unused AI & Server Dependencies | `package.json`, `.env.example`, `metadata.json` | 1, 1, 5 | `@google/genai`, `express`, `dotenv`, `motion`, `tsx`, and `GEMINI_API_KEY` remained in project config. | Low | Fixed | Removed unused packages and `GEMINI_API_KEY` references; updated `bun.lock`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Admin Authorization | `firestore.rules` | Requires `request.auth.token.email_verified == true` and bootstrapped admin email or `/admins/{uid}` record. |
| Published vs. Draft Reads | `firestore.rules` | Public students can only read documents with `isPublished == true`; drafts require admin access. |
| Immutable Provenance & Timestamps | `firestore.rules` | `id`, `createdBy`, and `createdAt` cannot change after creation; `createdAt`/`updatedAt` must equal `request.time`. |
| Course Referential Integrity | `firestore.rules` | Course writes verify the referenced `universityId` exists (or is created in the same batch via `existsAfter()`). |

## PoC Verification

### Bypassing Validation on Secondary Pathway (`pathways[1]`) or Secondary List Item (`streamIds[1]`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incomplete Array Element Validation |
| Impact | Medium |
| Affected File | `firestore.rules:52-155` |
| Test Scenario | A course payload with a valid `pathways[0]` and an invalid `pathways[1]` (e.g., `electivePickCount: 9` or `streamIds[1]: "../bad"`) |

#### How It Was Fixed
Replaced single-index `[0]` checks with bounded exhaustive validators (`isValidPathwayList` for indices `0..11` and `isValidIdList*` / `isValidFacultyList25` for every element).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Course write enters `match /courses/{courseId}` (`firestore.rules:277`) | Admin & ID checked |
| 2 | `isValidDegreeCourse(incoming())` calls `isValidPathwayList(data.pathways)` (`firestore.rules:150`) | Evaluates `pathways[0]` and `pathways[1]` |
| 3 | `isValidPathway(pathways[1])` calls `isValidIdList10(p.streamIds)` and checks `electivePickCount <= 3` (`firestore.rules:136-147`) | **Rejected (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** — Every element of every bounded list and every pathway object up to the schema maximum is explicitly validated in `firestore.rules` and verified via automated checks in `tests/securityRules.test.ts`.
