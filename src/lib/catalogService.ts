import {
  collection,
  deleteDoc,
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
  FIELD_LIMITS,
  ID_PATTERN,
  University,
} from '../types/catalog';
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

function assertSafeWebsiteUrl(rawUrl: string | undefined): string {
  const clean = trimTo(rawUrl, FIELD_LIMITS.universityWebsiteMax);
  if (!clean) return '';
  if (!/^https?:\/\/.+/i.test(clean)) {
    throw new Error('University website URL must start with http:// or https://.');
  }
  return clean;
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
      return snap.docs.map((d) => d.data() as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [streams, subjects, universities, courses] = await Promise.all([
    fetchCollection<AcademicStream>('streams'),
    fetchCollection<ALSubject>('subjects'),
    fetchCollection<University>('universities'),
    fetchCollection<DegreeCourse>('courses'),
  ]);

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

  const path = `streams/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'streams', id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'streams', id), {
        name: payload.name,
        code: payload.code,
        description: payload.description,
        sortOrder: payload.sortOrder,
        isPublished: payload.isPublished,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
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

  const streamIds = (input.streamIds ?? []).slice(0, FIELD_LIMITS.subjectStreamsMax);

  const payload = {
    id,
    name,
    code,
    streamIds,
    isCommon: Boolean(input.isCommon),
    isPublished: Boolean(input.isPublished),
  };

  const path = `subjects/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'subjects', id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'subjects', id), {
        name: payload.name,
        code: payload.code,
        streamIds: payload.streamIds,
        isCommon: payload.isCommon,
        isPublished: payload.isPublished,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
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

  const path = `universities/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'universities', id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'universities', id), {
        name: payload.name,
        shortCode: payload.shortCode,
        city: payload.city,
        province: payload.province,
        type: payload.type,
        faculties: payload.faculties,
        website: payload.website,
        notes: payload.notes,
        isPublished: payload.isPublished,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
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

  const pathways = (input.pathways ?? []).slice(0, FIELD_LIMITS.coursePathwaysMax).map((p) => ({
    label: trimTo(p.label, FIELD_LIMITS.pathwayLabelMax) || 'Eligibility Pathway',
    streamIds: (p.streamIds ?? []).slice(0, FIELD_LIMITS.courseStreamsMax),
    requiredSubjectIds: (p.requiredSubjectIds ?? []).slice(0, FIELD_LIMITS.pathwayRequiredMax),
    electiveSubjectIds: (p.electiveSubjectIds ?? []).slice(0, FIELD_LIMITS.pathwayElectiveMax),
    electivePickCount: Math.max(0, Math.min(3, Number(p.electivePickCount) || 0)),
  }));

  if (pathways.length === 0) {
    throw new Error('At least one 3-subject eligibility pathway is required.');
  }

  const allowedStreamIds = (input.allowedStreamIds ?? []).slice(0, FIELD_LIMITS.courseStreamsMax);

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

  const path = `courses/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'courses', id), {
        ...payload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'courses', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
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
  uid: string
): Promise<{ streams: number; subjects: number; universities: number; courses: number }> {
  type Op = { col: string; id: string; data: Record<string, unknown> };
  const ops: Op[] = [];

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
    ops.push({
      col: 'subjects',
      id,
      data: {
        id,
        name: trimTo(sub.name, FIELD_LIMITS.subjectNameMax),
        code: trimTo(sub.code, FIELD_LIMITS.subjectCodeMax),
        streamIds: (sub.streamIds ?? []).slice(0, FIELD_LIMITS.subjectStreamsMax),
        isCommon: Boolean(sub.isCommon),
        isPublished: sub.isPublished ?? true,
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
    const courseData: Record<string, unknown> = {
      id,
      name: trimTo(c.name, FIELD_LIMITS.courseNameMax),
      courseCode: trimTo(c.courseCode, FIELD_LIMITS.courseCodeMax),
      universityId,
      facultyName: trimTo(c.facultyName, FIELD_LIMITS.facultyNameMax),
      allowedStreamIds: (c.allowedStreamIds ?? []).slice(0, FIELD_LIMITS.courseStreamsMax),
      pathways: (c.pathways ?? []).slice(0, FIELD_LIMITS.coursePathwaysMax).map((p) => ({
        label: trimTo(p.label, FIELD_LIMITS.pathwayLabelMax) || 'Eligibility Pathway',
        streamIds: (p.streamIds ?? []).slice(0, FIELD_LIMITS.courseStreamsMax),
        requiredSubjectIds: (p.requiredSubjectIds ?? []).slice(0, FIELD_LIMITS.pathwayRequiredMax),
        electiveSubjectIds: (p.electiveSubjectIds ?? []).slice(0, FIELD_LIMITS.pathwayElectiveMax),
        electivePickCount: Math.max(0, Math.min(3, Number(p.electivePickCount) || 0)),
      })),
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

  // Commit in chunks of 400 (keeping universities before courses across chunks)
  const chunkSize = 400;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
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

  return {
    streams: bundle.streams?.length ?? 0,
    subjects: bundle.subjects?.length ?? 0,
    universities: bundle.universities?.length ?? 0,
    courses: bundle.courses?.length ?? 0,
  };
}
