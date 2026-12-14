import { after, before, beforeEach, describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const root = path.resolve(import.meta.dirname, '..');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

let testEnv: RulesTestEnvironment;

const ADMIN_UID = 'admin-uid-1';
const ADMIN_EMAIL = 'linukasenadheera@gmail.com';
const DELEGATED_ADMIN_UID = 'admin-uid-2';
const STUDENT_UID = 'student-uid-1';

function buildValidCourse(id: string, universityId: string, createdBy: string, isPublished = true) {
  return {
    id,
    name: 'B.Sc. Engineering (Hons)',
    courseCode: '008',
    universityId,
    facultyName: 'Faculty of Engineering',
    allowedStreamIds: ['physical-science'],
    pathways: [
      {
        label: 'Physical Science Core',
        streamIds: ['physical-science'],
        basket1SubjectIds: ['combined-mathematics', 'higher-mathematics'],
        basket2SubjectIds: ['physics'],
        basket3SubjectIds: ['chemistry', 'ict'],
      },
    ],
    durationYears: 4,
    medium: 'English',
    overview: 'Four-year engineering degree.',
    isPublished,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

describe('Firestore Emulator Security Rules Tests', () => {
  before(async () => {
    const [host, portStr] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'evident-classup-test',
      firestore: {
        rules,
        host,
        port: Number(portStr) || 8080,
      },
    });
  });

  after(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'streams', 'physical-science'), {
        id: 'physical-science',
        name: 'Physical Science',
        code: 'PHY',
        description: 'Maths and Physics',
        sortOrder: 1,
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'universities', 'uom'), {
        id: 'uom',
        name: 'University of Moratuwa',
        shortCode: 'UOM',
        city: 'Moratuwa',
        province: 'Western',
        type: 'State University',
        faculties: ['Faculty of Engineering'],
        website: 'https://uom.lk',
        notes: '',
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'courses', 'uom-eng-pub'), {
        id: 'uom-eng-pub',
        name: 'B.Sc. Engineering (Hons)',
        courseCode: '008',
        universityId: 'uom',
        facultyName: 'Faculty of Engineering',
        allowedStreamIds: ['physical-science'],
        pathways: [
          {
            label: 'Core',
            streamIds: ['physical-science'],
            basket1SubjectIds: ['combined-mathematics'],
            basket2SubjectIds: ['physics'],
            basket3SubjectIds: ['chemistry'],
          },
        ],
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'courses', 'uom-eng-draft'), {
        id: 'uom-eng-draft',
        name: 'Draft Architecture Degree',
        courseCode: '099',
        universityId: 'uom',
        facultyName: 'Faculty of Architecture',
        allowedStreamIds: ['physical-science'],
        pathways: [
          {
            label: 'Draft Core',
            streamIds: ['physical-science'],
            basket1SubjectIds: ['combined-mathematics'],
            basket2SubjectIds: ['physics'],
            basket3SubjectIds: ['chemistry', 'ict'],
          },
        ],
        isPublished: false,
        createdBy: ADMIN_UID,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'admins', DELEGATED_ADMIN_UID), {
        uid: DELEGATED_ADMIN_UID,
        email: 'curator@evidentclassup.lk',
        role: 'admin',
        createdAt: Timestamp.now(),
      });
    });
  });

  it('rejects unauthorized writes from unauthenticated users, students, and unverified email spoofs', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const studentDb = testEnv
      .authenticatedContext(STUDENT_UID, { email: 'student@example.com', email_verified: true })
      .firestore();
    const spoofedDb = testEnv
      .authenticatedContext('spoof-uid', { email: ADMIN_EMAIL, email_verified: false })
      .firestore();

    await assertFails(
      setDoc(doc(anonDb, 'courses', 'anon-course'), buildValidCourse('anon-course', 'uom', 'anon'))
    );
    await assertFails(
      setDoc(
        doc(studentDb, 'courses', 'student-course'),
        buildValidCourse('student-course', 'uom', STUDENT_UID)
      )
    );
    await assertFails(
      updateDoc(doc(studentDb, 'universities', 'uom'), { name: 'Hacked Uni', updatedAt: serverTimestamp() })
    );
    await assertFails(deleteDoc(doc(studentDb, 'courses', 'uom-eng-pub')));
    await assertFails(
      setDoc(
        doc(spoofedDb, 'streams', 'spoof-stream'),
        {
          id: 'spoof-stream',
          name: 'Spoof',
          code: 'SPF',
          sortOrder: 2,
          isPublished: true,
          createdBy: 'spoof-uid',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      )
    );
  });

  it('prevents admin self-escalation and blocks updates to /admins documents', async () => {
    const studentDb = testEnv
      .authenticatedContext(STUDENT_UID, { email: 'student@example.com', email_verified: true })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();

    await assertFails(
      setDoc(doc(studentDb, 'admins', STUDENT_UID), {
        uid: STUDENT_UID,
        email: 'student@example.com',
        role: 'admin',
        createdAt: serverTimestamp(),
      })
    );

    await assertFails(
      updateDoc(doc(adminDb, 'admins', DELEGATED_ADMIN_UID), { role: 'superadmin' })
    );
  });

  it('allows verified bootstrapped and delegated admins to manage 3-basket subjects and courses', async () => {
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();
    const delegatedDb = testEnv
      .authenticatedContext(DELEGATED_ADMIN_UID, {
        email: 'curator@evidentclassup.lk',
        email_verified: true,
      })
      .firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'subjects', 'physics'), {
        id: 'physics',
        name: 'Physics',
        code: '02',
        baskets: ['basket-2', 'basket-3'],
        streamIds: ['physical-science', 'biological-science'],
        cannotCombineWithIds: ['engineering-technology'],
        isCommon: false,
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      updateDoc(doc(adminDb, 'subjects', 'physics'), {
        cannotCombineWithIds: ['engineering-technology', 'science-for-technology'],
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      updateDoc(doc(adminDb, 'subjects', 'physics'), {
        cannotCombineWithIds: Array.from({ length: 21 }, (_, idx) => `conflict-${idx}`),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'uom-cs'), buildValidCourse('uom-cs', 'uom', ADMIN_UID))
    );

    await assertSucceeds(
      updateDoc(doc(delegatedDb, 'courses', 'uom-cs'), {
        name: 'B.Sc. Computer Science & Engineering',
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'uom-wildcard'), {
        ...buildValidCourse('uom-wildcard', 'uom', ADMIN_UID),
        pathways: [
          {
            label: 'Core Maths + Any 2 Subjects',
            streamIds: ['physical-science'],
            basket1SubjectIds: ['combined-mathematics', 'higher-mathematics'],
            basket2SubjectIds: ['__ALL_SUBJECTS__'],
            basket3SubjectIds: ['__ALL_SUBJECTS__'],
          },
        ],
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'kln-mit-8-pathways'), {
        ...buildValidCourse('kln-mit-8-pathways', 'uom', ADMIN_UID),
        pathways: Array.from({ length: 8 }, (_, idx) => ({
          label: `Pathway ${idx + 1}`,
          streamIds: ['physical-science'],
          basket1SubjectIds: ['combined-mathematics', 'higher-mathematics'],
          basket2SubjectIds: ['physics'],
          basket3SubjectIds: ['__ALL_SUBJECTS__'],
        })),
      })
    );

    await assertSucceeds(
      updateDoc(doc(adminDb, 'courses', 'kln-mit-8-pathways'), {
        overview: 'Updated multi-pathway degree course overview.',
        updatedAt: serverTimestamp(),
      })
    );

    const hundredIds = Array.from({ length: 100 }, (_, i) => `sub-${i + 1}`);
    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'uom-100-subjects'), {
        ...buildValidCourse('uom-100-subjects', 'uom', ADMIN_UID),
        pathways: [
          {
            label: '100 Subjects Pathway',
            streamIds: ['physical-science'],
            basket1SubjectIds: hundredIds,
            basket2SubjectIds: hundredIds,
            basket3SubjectIds: hundredIds,
          },
        ],
      })
    );

    await assertFails(
      setDoc(doc(adminDb, 'courses', 'uom-101-subjects'), {
        ...buildValidCourse('uom-101-subjects', 'uom', ADMIN_UID),
        pathways: [
          {
            label: '101 Subjects Pathway',
            streamIds: ['physical-science'],
            basket1SubjectIds: [...hundredIds, 'sub-101'],
            basket2SubjectIds: hundredIds,
            basket3SubjectIds: hundredIds,
          },
        ],
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'uoc-llb-exclusions'), {
        ...buildValidCourse('uoc-llb-exclusions', 'uom', ADMIN_UID),
        excludedSubjectGroups: [
          {
            label: 'Mathematics / Combined Mathematics',
            subjectIds: ['mathematics', 'combined-mathematics'],
          },
        ],
      })
    );

    await assertSucceeds(
      updateDoc(doc(adminDb, 'courses', 'uoc-llb-exclusions'), {
        excludedSubjectGroups: [
          {
            label: 'Mathematics / Combined Mathematics',
            subjectIds: ['mathematics', 'combined-mathematics'],
          },
          {
            label: 'Buddhism / Buddhist Civilization',
            subjectIds: ['buddhism', 'buddhist-civilization'],
          },
          {
            label: 'Christianity / Christian Civilization',
            subjectIds: ['christianity', 'christian-civilization'],
          },
          {
            label: 'Islam / Islamic Civilization',
            subjectIds: ['islam', 'islamic-civilization'],
          },
          {
            label: 'Hinduism / Hindu Civilization',
            subjectIds: ['hinduism', 'hindu-civilization'],
          },
        ],
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      setDoc(doc(adminDb, 'courses', 'uoc-llb-bad-exclusion'), {
        ...buildValidCourse('uoc-llb-bad-exclusion', 'uom', ADMIN_UID),
        excludedSubjectGroups: [
          {
            label: 'Only One Subject',
            subjectIds: ['buddhism'],
          },
        ],
      })
    );

    await assertSucceeds(deleteDoc(doc(adminDb, 'courses', 'uoc-llb-exclusions')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'courses', 'uom-100-subjects')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'courses', 'kln-mit-8-pathways')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'courses', 'uom-wildcard')));
    await assertSucceeds(deleteDoc(doc(adminDb, 'courses', 'uom-cs')));
  });

  it('rejects courses with missing basket lists or invalid secondary pathways (e.g., pathways[1] tampering)', async () => {
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();

    const invalidSecondPathwayCourse = {
      ...buildValidCourse('bad-pathway-2', 'uom', ADMIN_UID),
      pathways: [
        {
          label: 'Valid Pathway 1',
          streamIds: ['physical-science'],
          basket1SubjectIds: ['combined-mathematics'],
          basket2SubjectIds: ['physics'],
          basket3SubjectIds: ['chemistry'],
        },
        {
          label: 'Tampered Pathway 2',
          streamIds: ['physical-science'],
          basket1SubjectIds: ['combined-mathematics'],
          basket2SubjectIds: [] as string[], // Empty basket must fail
          basket3SubjectIds: ['chemistry'],
        },
      ],
    };

    await assertFails(setDoc(doc(adminDb, 'courses', 'bad-pathway-2'), invalidSecondPathwayCourse));
  });

  it('rejects invalid subject basket assignments, secondary list items, and unsafe website schemes', async () => {
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();

    // Subject with empty baskets list
    await assertFails(
      setDoc(doc(adminDb, 'subjects', 'empty-basket-subj'), {
        id: 'empty-basket-subj',
        name: 'Physics',
        code: '02',
        baskets: [] as string[],
        streamIds: ['physical-science'],
        isCommon: false,
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Subject with invalid secondary basket item
    await assertFails(
      setDoc(doc(adminDb, 'subjects', 'bad-basket-subj'), {
        id: 'bad-basket-subj',
        name: 'Physics',
        code: '02',
        baskets: ['basket-2', 'basket-4'],
        streamIds: ['physical-science'],
        isCommon: false,
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Subject with invalid second streamId
    await assertFails(
      setDoc(doc(adminDb, 'subjects', 'bad-subj'), {
        id: 'bad-subj',
        name: 'Physics',
        code: '02',
        baskets: ['basket-2'],
        streamIds: ['physical-science', ''],
        isCommon: false,
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Course with invalid second subject ID inside basket3SubjectIds
    const badBasketItemCourse = buildValidCourse('bad-basket-item', 'uom', ADMIN_UID);
    badBasketItemCourse.pathways = [
      {
        label: 'Basket Pool',
        streamIds: ['physical-science'],
        basket1SubjectIds: ['combined-mathematics'],
        basket2SubjectIds: ['physics'],
        basket3SubjectIds: ['chemistry', 'x'.repeat(65)],
      },
    ];
    await assertFails(setDoc(doc(adminDb, 'courses', 'bad-basket-item'), badBasketItemCourse));

    // University with invalid second faculty item
    await assertFails(
      setDoc(doc(adminDb, 'universities', 'uop-bad-fac'), {
        id: 'uop-bad-fac',
        name: 'University of Peradeniya',
        shortCode: 'UOP',
        city: 'Kandy',
        type: 'State University',
        faculties: ['Faculty of Science', ''],
        website: 'https://pdn.ac.lk',
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // University with javascript: URL scheme
    await assertFails(
      setDoc(doc(adminDb, 'universities', 'uop-xss'), {
        id: 'uop-xss',
        name: 'University of Peradeniya',
        shortCode: 'UOP',
        city: 'Kandy',
        type: 'State University',
        faculties: ['Faculty of Science'],
        website: 'javascript:alert(1)',
        isPublished: true,
        createdBy: ADMIN_UID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('enforces published-only reads for students and allows drafts for admins', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();

    // Public can read published doc & published query
    await assertSucceeds(getDoc(doc(anonDb, 'courses', 'uom-eng-pub')));
    await assertSucceeds(
      getDocs(query(collection(anonDb, 'courses'), where('isPublished', '==', true)))
    );

    // Public cannot read unpublished draft doc or unfiltered collection list containing drafts
    await assertFails(getDoc(doc(anonDb, 'courses', 'uom-eng-draft')));
    await assertFails(getDocs(collection(anonDb, 'courses')));

    // Admin can read unpublished draft and list all
    await assertSucceeds(getDoc(doc(adminDb, 'courses', 'uom-eng-draft')));
    await assertSucceeds(getDocs(collection(adminDb, 'courses')));
  });

  it('enforces referential integrity and immutable createdBy/createdAt fields', async () => {
    const adminDb = testEnv
      .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
      .firestore();

    // Orphaned course referencing nonexistent universityId
    await assertFails(
      setDoc(
        doc(adminDb, 'courses', 'orphan-course'),
        buildValidCourse('orphan-course', 'nonexistent-uni', ADMIN_UID)
      )
    );

    // Tampering createdBy during update
    await assertFails(
      updateDoc(doc(adminDb, 'courses', 'uom-eng-pub'), {
        createdBy: 'other-uid',
        updatedAt: serverTimestamp(),
      })
    );

    // Admin repairing a legacy course doc missing id/createdBy/createdAt and containing a deprecated field
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'courses', 'legacy-cmb-course'), {
        name: 'Legacy Physical Science',
        courseCode: '013',
        universityId: 'uom',
        allowedStreamIds: ['physical-science'],
        legacyField: 'old-value',
        pathways: [
          {
            label: 'Legacy Core',
            streamIds: ['physical-science'],
            basket1SubjectIds: ['combined-mathematics'],
            basket2SubjectIds: ['physics'],
            basket3SubjectIds: ['chemistry'],
          },
        ],
        isPublished: true,
      });
    });

    await assertSucceeds(
      setDoc(doc(adminDb, 'courses', 'legacy-cmb-course'), buildValidCourse('legacy-cmb-course', 'uom', ADMIN_UID))
    );
  });
});
