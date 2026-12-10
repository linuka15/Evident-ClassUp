import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AcademicStream,
  ALSubject,
  CatalogData,
  DegreeCourse,
  EligibilityPathway,
  FIELD_LIMITS,
  ID_PATTERN,
  isSubjectBasketId,
  normalizeSubjectBaskets,
  sortBasketIds,
  University,
} from '../types/catalog';
import { hydratePathwayToBaskets } from './eligibility';
import { db, handleFirestoreError, OperationType } from './firebase';

function trimTo(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function assertValidId(id: string, label: string): string {
  const clean = id.trim().slice(0, FIELD_LIMITS.idMax);
  if (!clean || !ID_PATTERN.test(clean)) {
    throw new Error(`${label} ID must contain only letters, numbers, hyphens, or underscores.`);
  }
  return clean;
}

function normalizeIdList(ids: string[] | undefined, max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids ?? []) {
    const clean = (raw ?? '').trim().slice(0, FIELD_LIMITS.idMax);
    if (clean && ID_PATTERN.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= max) break;
    }
  }
  return out;
}

function assertSafeWebsiteUrl(rawUrl: string | undefined): string {
  const clean = trimTo(rawUrl, FIELD_LIMITS.universityWebsiteMax);
  if (!clean) return '';
  if (!/^https?:\/\/.+/i.test(clean)) {
    throw new Error('University website URL must start with http:// or https://.');
  }
  return clean;
}

function buildValidatedPathways(
  rawPathways: EligibilityPathway[] | undefined,
  subjectById?: Map<string, ALSubject>
): EligibilityPathway[] {
  const sliced = (rawPathways ?? []).slice(0, FIELD_LIMITS.coursePathwaysMax);
  if (sliced.length === 0) {
    throw new Error('At least one 3-basket eligibility pathway is required.');
  }

  return sliced.map((raw, idx) => {
    const hydrated = subjectById ? hydratePathwayToBaskets(raw, subjectById) : raw;
    const basket1SubjectIds = normalizeIdList(
      hydrated.basket1SubjectIds,
      FIELD_LIMITS.pathwayBasketMax
    );
    const basket2SubjectIds = normalizeIdList(
      hydrated.basket2SubjectIds,
      FIELD_LIMITS.pathwayBasketMax
    );
    const basket3SubjectIds = normalizeIdList(
      hydrated.basket3SubjectIds,
      FIELD_LIMITS.pathwayBasketMax
    );

    if (
      basket1SubjectIds.length === 0 ||
      basket2SubjectIds.length === 0 ||
      basket3SubjectIds.length === 0
    ) {
      throw new Error(
        `Pathway ${idx + 1} ("${
          hydrated.label || 'Eligibility Pathway'
        }") must include at least one subject from each of Basket 1, Basket 2, and Basket 3.`
      );
    }

    return {
      label: trimTo(hydrated.label, FIELD_LIMITS.pathwayLabelMax) || `Pathway ${idx + 1}`,
      streamIds: normalizeIdList(hydrated.streamIds, FIELD_LIMITS.courseStreamsMax),
      basket1SubjectIds,
      basket2SubjectIds,
      basket3SubjectIds,
    };
  });
}

const STREAM_KEYS = ['id', 'name', 'code', 'description', 'sortOrder', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const SUBJECT_KEYS = ['id', 'name', 'code', 'baskets', 'basket', 'streamIds', 'isCommon', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const UNIVERSITY_KEYS = ['id', 'name', 'shortCode', 'city', 'province', 'type', 'faculties', 'website', 'notes', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const COURSE_KEYS = ['id', 'name', 'courseCode', 'universityId', 'facultyName', 'allowedStreamIds', 'pathways', 'durationYears', 'medium', 'overview', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];

function isTimestampLike(val: unknown): boolean {
  return Boolean(
    val && typeof val === 'object' && typeof (val as { toMillis?: unknown }).toMillis === 'function'
  );
}

async function writeCatalogDocument(
  colName: string,
  id: string,
  payload: Record<string, unknown>,
  allowedKeys: string[],
  uid: string,
  isNew: boolean
): Promise<void> {
  const docRef = doc(db, colName, id);
  const path = `${colName}/${id}`;

  if (isNew) {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      throw new Error(
        `A ${colName.slice(0, -1)} with ID "${id}" already exists. Edit the existing record or choose a different Document ID.`
      );
    }
    try {
      await setDoc(docRef, {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(docRef, {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const existingData = existingSnap.data() as Record<string, unknown>;
  const hasValidId = existingData.id === id;
  const hasValidCreatedBy =
    typeof existingData.createdBy === 'string' &&
    existingData.createdBy.length >= 1 &&
    existingData.createdBy.length <= 128;
  const hasValidCreatedAt = isTimestampLike(existingData.createdAt);
  const hasOnlyAllowedKeys = Object.keys(existingData).every((k) => allowedKeys.includes(k));
  const hasNoNullValues = Object.values(existingData).every((v) => v !== null && v !== undefined);
  const useUpdateDoc =
    hasValidId &&
    hasValidCreatedBy &&
    hasValidCreatedAt &&
    hasOnlyAllowedKeys &&
    hasNoNullValues;

  try {
    if (useUpdateDoc) {
      const { id: _omittedId, ...updateFields } = payload;
      const patch: Record<string, unknown> = {
        ...updateFields,
        updatedAt: serverTimestamp(),
      };
      for (const k of Object.keys(existingData)) {
        if (!['id', 'createdBy', 'createdAt', 'updatedAt', 'basket'].includes(k) && !(k in payload)) {
          patch[k] = deleteField();
        }
      }
      await updateDoc(docRef, patch);
    } else {
      await setDoc(docRef, {
        ...payload,
        createdBy: hasValidCreatedBy ? existingData.createdBy : uid,
        createdAt: hasValidCreatedAt ? existingData.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const pathways = Array.isArray(payload.pathways) ? (payload.pathways as EligibilityPathway[]) : [];
    const totalPathwayIds = pathways.reduce(
      (sum, p) =>
        sum +
        (p.streamIds?.length ?? 0) +
        (p.basket1SubjectIds?.length ?? 0) +
        (p.basket2SubjectIds?.length ?? 0) +
        (p.basket3SubjectIds?.length ?? 0),
      0
    );
    const allPathwayIdsValid = pathways.every(
      (p) =>
        typeof p.label === 'string' &&
        p.label.length >= 1 &&
        p.label.length <= FIELD_LIMITS.pathwayLabelMax &&
        (p.streamIds ?? []).every((sid) => ID_PATTERN.test(sid) && sid.length <= FIELD_LIMITS.idMax) &&
        (p.basket1SubjectIds ?? []).length >= 1 &&
        (p.basket2SubjectIds ?? []).length >= 1 &&
        (p.basket3SubjectIds ?? []).length >= 1 &&
        [...(p.basket1SubjectIds ?? []), ...(p.basket2SubjectIds ?? []), ...(p.basket3SubjectIds ?? [])].every(
          (sid) => ID_PATTERN.test(sid) && sid.length <= FIELD_LIMITS.idMax
        )
    );
    handleFirestoreError(error, OperationType.UPDATE, path, {
      writeMode: useUpdateDoc ? 'updateDoc' : 'setDoc',
      hasValidId,
      hasValidCreatedBy,
      hasValidCreatedAt,
      hasOnlyAllowedKeys,
      hasNoNullValues,
      existingKeys: Object.keys(existingData),
      payloadKeys: Object.keys(payload),
      pathwayCount: pathways.length,
      totalPathwayIds,
      allPathwayIdsValid,
      universityId: typeof payload.universityId === 'string' ? payload.universityId : null,
      durationType: payload.durationYears === undefined ? 'omitted' : typeof payload.durationYears,
    });
  }
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email === 'linukasenadheera@gmail.com') return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function fetchCatalogData(isAdmin: boolean): Promise<CatalogData> {
  const fetchCollection = async <T,>(colName: string): Promise<T[]> => {
    try {
      const colRef = collection(db, colName);
      const q = isAdmin
        ? query(colRef, limit(500))
        : query(colRef, where('isPublished', '==', true), limit(500));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [streams, rawSubjects, universities, courses] = await Promise.all([
    fetchCollection<AcademicStream>('streams'),
    fetchCollection<ALSubject>('subjects'),
    fetchCollection<University>('universities'),
    fetchCollection<DegreeCourse>('courses'),
  ]);

  const subjects: ALSubject[] = rawSubjects.map((sub) => ({
    ...sub,
    baskets: normalizeSubjectBaskets(sub),
  }));

  streams.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  subjects.sort((a, b) => a.name.localeCompare(b.name));
  universities.sort((a, b) => a.name.localeCompare(b.name));
  courses.sort((a, b) => a.name.localeCompare(b.name));

  return { streams, subjects, universities, courses };
}

export async function saveStream(
  input: Omit<AcademicStream, 'createdAt' | 'updatedAt' | 'createdBy'>,
  uid: string,
  isNew: boolean
): Promise<void> {
  const id = assertValidId(input.id, 'Stream');
  const name = trimTo(input.name, FIELD_LIMITS.streamNameMax);
  const code = trimTo(input.code, FIELD_LIMITS.streamCodeMax);
  if (!name || !code) throw new Error('Stream name and code are required.');

  const payload = {
    id,
    name,
    code,
    description: trimTo(input.description, FIELD_LIMITS.streamDescMax),
    sortOrder: Number.isFinite(input.sortOrder) ? input.sortOrder : 0,
    isPublished: Boolean(input.isPublished),
  };

  await writeCatalogDocument('streams', id, payload, STREAM_KEYS, uid, isNew);
}

export async function removeStream(id: string): Promise<void> {
  const cleanId = assertValidId(id, 'Stream');
  try {
    await deleteDoc(doc(db, 'streams', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `streams/${cleanId}`);
  }
}

export async function saveSubject(
  input: Omit<ALSubject, 'createdAt' | 'updatedAt' | 'createdBy'>,
  uid: string,
  isNew: boolean
): Promise<void> {
  const id = assertValidId(input.id, 'Subject');
  const name = trimTo(input.name, FIELD_LIMITS.subjectNameMax);
  const code = trimTo(input.code, FIELD_LIMITS.subjectCodeMax);
  if (!name || !code) throw new Error('Subject name and code are required.');

  const baskets = sortBasketIds((input.baskets ?? []).filter(isSubjectBasketId));
  if (baskets.length === 0) {
    throw new Error('Each subject must belong to at least one Basket (Basket 1, Basket 2, or Basket 3).');
  }

  const streamIds = normalizeIdList(input.streamIds, FIELD_LIMITS.subjectStreamsMax);

  const payload = {
    id,
    name,
    code,
    baskets,
    streamIds,
    isCommon: Boolean(input.isCommon),
    isPublished: Boolean(input.isPublished),
  };

  await writeCatalogDocument('subjects', id, payload, SUBJECT_KEYS, uid, isNew);
}

export async function removeSubject(id: string): Promise<void> {
  const cleanId = assertValidId(id, 'Subject');
  try {
    await deleteDoc(doc(db, 'subjects', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${cleanId}`);
  }
}

export async function saveUniversity(
  input: Omit<University, 'createdAt' | 'updatedAt' | 'createdBy'>,
  uid: string,
  isNew: boolean
): Promise<void> {
  const id = assertValidId(input.id, 'University');
  const name = trimTo(input.name, FIELD_LIMITS.universityNameMax);
  const shortCode = trimTo(input.shortCode, FIELD_LIMITS.universityCodeMax);
  const city = trimTo(input.city, FIELD_LIMITS.universityCityMax);
  if (!name || !shortCode || !city) {
    throw new Error('University name, short code, and city are required.');
  }

  const faculties = (input.faculties ?? [])
    .map((f) => trimTo(f, FIELD_LIMITS.facultyNameMax))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.universityFacultiesMax);

  const payload = {
    id,
    name,
    shortCode,
    city,
    province: trimTo(input.province, FIELD_LIMITS.universityProvinceMax),
    type: input.type,
    faculties,
    website: assertSafeWebsiteUrl(input.website),
    notes: trimTo(input.notes, FIELD_LIMITS.universityNotesMax),
    isPublished: Boolean(input.isPublished),
  };

  await writeCatalogDocument('universities', id, payload, UNIVERSITY_KEYS, uid, isNew);
}

export async function removeUniversity(id: string): Promise<void> {
  const cleanId = assertValidId(id, 'University');
  try {
    await deleteDoc(doc(db, 'universities', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `universities/${cleanId}`);
  }
}

export async function saveCourse(
  input: Omit<DegreeCourse, 'createdAt' | 'updatedAt' | 'createdBy'>,
  uid: string,
  isNew: boolean
): Promise<void> {
  const id = assertValidId(input.id, 'Course');
  const name = trimTo(input.name, FIELD_LIMITS.courseNameMax);
  const courseCode = trimTo(input.courseCode, FIELD_LIMITS.courseCodeMax);
  const universityId = assertValidId(input.universityId, 'University');
  if (!name || !courseCode) {
    throw new Error('Course name and course code are required.');
  }

  const pathways = buildValidatedPathways(input.pathways);
  const allowedStreamIds = normalizeIdList(input.allowedStreamIds, FIELD_LIMITS.courseStreamsMax);

  const payload: Record<string, unknown> = {
    id,
    name,
    courseCode,
    universityId,
    facultyName: trimTo(input.facultyName, FIELD_LIMITS.facultyNameMax),
    allowedStreamIds,
    pathways,
    medium: trimTo(input.medium, FIELD_LIMITS.mediumMax),
    overview: trimTo(input.overview, FIELD_LIMITS.overviewMax),
    isPublished: Boolean(input.isPublished),
  };

  if (typeof input.durationYears === 'number' && input.durationYears >= 1 && input.durationYears <= 10) {
    payload.durationYears = input.durationYears;
  }

  const uniSnap = await getDoc(doc(db, 'universities', universityId));
  if (!uniSnap.exists()) {
    throw new Error(
      `Referenced university "${universityId}" was not found in Firestore. Please save or select a valid university in Step 03 first.`
    );
  }
  await writeCatalogDocument('courses', id, payload, COURSE_KEYS, uid, isNew);
}

export async function removeCourse(id: string): Promise<void> {
  const cleanId = assertValidId(id, 'Course');
  try {
    await deleteDoc(doc(db, 'courses', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courses/${cleanId}`);
  }
}

export async function importCatalogBundle(
  bundle: Partial<CatalogData>,
  uid: string,
  existingSubjects: ALSubject[] = []
): Promise<{ streams: number; subjects: number; universities: number; courses: number }> {
  type Op = { col: string; id: string; data: Record<string, unknown> };
  const ops: Op[] = [];

  const subjectMap = new Map<string, ALSubject>();
  for (const existing of existingSubjects) {
    subjectMap.set(existing.id, existing);
  }

  for (const s of bundle.streams ?? []) {
    const id = assertValidId(s.id, 'Stream');
    ops.push({
      col: 'streams',
      id,
      data: {
        id,
        name: trimTo(s.name, FIELD_LIMITS.streamNameMax),
        code: trimTo(s.code, FIELD_LIMITS.streamCodeMax),
        description: trimTo(s.description, FIELD_LIMITS.streamDescMax),
        sortOrder: Number.isFinite(s.sortOrder) ? s.sortOrder : 0,
        isPublished: s.isPublished ?? true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const sub of bundle.subjects ?? []) {
    const id = assertValidId(sub.id, 'Subject');
    const baskets = normalizeSubjectBaskets(sub);
    const normalizedSub: ALSubject = {
      id,
      name: trimTo(sub.name, FIELD_LIMITS.subjectNameMax),
      code: trimTo(sub.code, FIELD_LIMITS.subjectCodeMax),
      baskets,
      streamIds: normalizeIdList(sub.streamIds, FIELD_LIMITS.subjectStreamsMax),
      isCommon: Boolean(sub.isCommon),
      isPublished: sub.isPublished ?? true,
    };
    subjectMap.set(id, normalizedSub);
    ops.push({
      col: 'subjects',
      id,
      data: {
        ...normalizedSub,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const u of bundle.universities ?? []) {
    const id = assertValidId(u.id, 'University');
    ops.push({
      col: 'universities',
      id,
      data: {
        id,
        name: trimTo(u.name, FIELD_LIMITS.universityNameMax),
        shortCode: trimTo(u.shortCode, FIELD_LIMITS.universityCodeMax),
        city: trimTo(u.city, FIELD_LIMITS.universityCityMax),
        province: trimTo(u.province, FIELD_LIMITS.universityProvinceMax),
        type: u.type || 'State University',
        faculties: (u.faculties ?? []).slice(0, FIELD_LIMITS.universityFacultiesMax),
        website: assertSafeWebsiteUrl(u.website),
        notes: trimTo(u.notes, FIELD_LIMITS.universityNotesMax),
        isPublished: u.isPublished ?? true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const c of bundle.courses ?? []) {
    const id = assertValidId(c.id, 'Course');
    const universityId = assertValidId(c.universityId, 'University');
    const pathways = buildValidatedPathways(c.pathways, subjectMap);
    const courseData: Record<string, unknown> = {
      id,
      name: trimTo(c.name, FIELD_LIMITS.courseNameMax),
      courseCode: trimTo(c.courseCode, FIELD_LIMITS.courseCodeMax),
      universityId,
      facultyName: trimTo(c.facultyName, FIELD_LIMITS.facultyNameMax),
      allowedStreamIds: normalizeIdList(c.allowedStreamIds, FIELD_LIMITS.courseStreamsMax),
      pathways,
      medium: trimTo(c.medium, FIELD_LIMITS.mediumMax),
      overview: trimTo(c.overview, FIELD_LIMITS.overviewMax),
      isPublished: c.isPublished ?? true,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof c.durationYears === 'number' && c.durationYears >= 1 && c.durationYears <= 10) {
      courseData.durationYears = c.durationYears;
    }
    ops.push({ col: 'courses', id, data: courseData });
  }

  // Commit streams, subjects, and universities first so exists(/universities/...) succeeds on all course writes
  const baseOps = ops.filter((op) => op.col !== 'courses');
  const courseOps = ops.filter((op) => op.col === 'courses');
  const chunkSize = 400;
  for (const group of [baseOps, courseOps]) {
    for (let i = 0; i < group.length; i += chunkSize) {
      const chunk = group.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'batch-import');
      }
    }
  }

  return {
    streams: bundle.streams?.length ?? 0,
    subjects: bundle.subjects?.length ?? 0,
    universities: bundle.universities?.length ?? 0,
    courses: bundle.courses?.length ?? 0,
  };
}
