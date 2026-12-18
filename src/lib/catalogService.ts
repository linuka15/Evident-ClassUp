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
  ALL_SUBJECTS_WILDCARD,
  ALSubject,
  CatalogData,
  DegreeCourse,
  EligibilityPathway,
  FIELD_LIMITS,
  ID_PATTERN,
  isAllSubjectsPool,
  isSubjectBasketId,
  normalizeSubjectBaskets,
  sortBasketIds,
  SubjectExclusionGroup,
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
    const normalizeBasketPool = (pool: string[] | undefined): string[] => {
      if (isAllSubjectsPool(pool)) {
        return [ALL_SUBJECTS_WILDCARD];
      }
      return normalizeIdList(pool, FIELD_LIMITS.pathwayBasketMax);
    };
    const basket1SubjectIds = normalizeBasketPool(hydrated.basket1SubjectIds);
    const basket2SubjectIds = normalizeBasketPool(hydrated.basket2SubjectIds);
    const basket3SubjectIds = normalizeBasketPool(hydrated.basket3SubjectIds);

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

function buildValidatedExclusionGroups(
  rawGroups: SubjectExclusionGroup[] | undefined
): SubjectExclusionGroup[] {
  if (!rawGroups || rawGroups.length === 0) return [];
  const sliced = rawGroups.slice(0, FIELD_LIMITS.courseExclusionGroupsMax);
  return sliced.map((raw, idx) => {
    const label =
      trimTo(raw.label, FIELD_LIMITS.exclusionGroupLabelMax) ||
      `Exclusion Group ${idx + 1}`;
    const subjectIds = normalizeIdList(
      raw.subjectIds,
      FIELD_LIMITS.exclusionGroupSubjectsMax
    );
    if (subjectIds.length < 2) {
      throw new Error(
        `Mutually exclusive group ${idx + 1} ("${label}") must include at least 2 subjects.`
      );
    }
    return { label, subjectIds };
  });
}

const STREAM_KEYS = ['id', 'name', 'code', 'description', 'sortOrder', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const SUBJECT_KEYS = ['id', 'name', 'code', 'baskets', 'basket', 'streamIds', 'cannotCombineWithIds', 'isCommon', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const UNIVERSITY_KEYS = ['id', 'name', 'shortCode', 'city', 'province', 'type', 'faculties', 'website', 'notes', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];
const COURSE_KEYS = ['id', 'name', 'courseCode', 'universityId', 'facultyName', 'allowedStreamIds', 'pathways', 'excludedSubjectGroups', 'durationYears', 'medium', 'overview', 'isPublished', 'createdBy', 'createdAt', 'updatedAt'];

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
    handleFirestoreError(error, OperationType.UPDATE, path);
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

  return normalizeAndSortCatalog({ streams, subjects: rawSubjects, universities, courses });
}

const SNAPSHOT_COLLECTION = 'catalogSnapshots';
const SNAPSHOT_META_ID = 'meta';
const SNAPSHOT_PUBLISHED_ID = 'published';
const PUBLIC_CATALOG_CACHE_KEY = 'evident_classup_public_catalog_v1';
const PUBLIC_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_SNAPSHOT_BYTES = 900_000;

interface CachedPublicCatalog {
  version: number;
  fetchedAt: number;
  data: CatalogData;
}

function normalizeAndSortCatalog(raw: Partial<CatalogData>): CatalogData {
  const streams = [...(raw.streams ?? [])]
    .map((s) => ({ ...s, isPublished: s.isPublished ?? true }))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  const subjects: ALSubject[] = (raw.subjects ?? [])
    .map((sub) => ({
      ...sub,
      baskets: normalizeSubjectBaskets(sub),
      isPublished: sub.isPublished ?? true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const universities = [...(raw.universities ?? [])]
    .map((u) => ({ ...u, isPublished: u.isPublished ?? true }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const courses = [...(raw.courses ?? [])]
    .map((c) => ({ ...c, isPublished: c.isPublished ?? true }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { streams, subjects, universities, courses };
}

function readCachedPublicCatalog(): CachedPublicCatalog | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PUBLIC_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPublicCatalog>;
    if (
      typeof parsed.version !== 'number' ||
      typeof parsed.fetchedAt !== 'number' ||
      !parsed.data ||
      !Array.isArray(parsed.data.streams) ||
      !Array.isArray(parsed.data.subjects) ||
      !Array.isArray(parsed.data.universities) ||
      !Array.isArray(parsed.data.courses)
    ) {
      return null;
    }
    return {
      version: parsed.version,
      fetchedAt: parsed.fetchedAt,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

function writeCachedPublicCatalog(version: number, data: CatalogData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const entry: CachedPublicCatalog = {
      version,
      fetchedAt: Date.now(),
      data,
    };
    window.localStorage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

async function fetchStaticPublicSnapshot(): Promise<{ version: number; data: CatalogData } | null> {
  try {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
    const rawBase =
      (typeof import.meta !== 'undefined' &&
        (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
      '/';
    const baseUrl = rawBase.replace(/\/?$/, '/');
    const res = await fetch(`${baseUrl}catalog-snapshot.json`, { cache: 'default' });
    if (!res.ok) return null;
    const parsed = (await res.json()) as Partial<CatalogData> & { version?: number };
    if (
      !Array.isArray(parsed.streams) ||
      !Array.isArray(parsed.subjects) ||
      !Array.isArray(parsed.universities) ||
      !Array.isArray(parsed.courses)
    ) {
      return null;
    }
    return {
      version: Number(parsed.version ?? 0),
      data: normalizeAndSortCatalog(parsed),
    };
  } catch {
    return null;
  }
}

export function buildCompactPublishedSnapshotData(source: CatalogData): CatalogData {
  const subjectById = new Map<string, ALSubject>();
  for (const sub of source.subjects) {
    subjectById.set(sub.id, {
      ...sub,
      baskets: normalizeSubjectBaskets(sub),
    });
  }

  const streams: AcademicStream[] = source.streams
    .filter((s) => s.isPublished)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      ...(s.description ? { description: s.description } : {}),
      sortOrder: Number.isFinite(s.sortOrder) ? s.sortOrder : 0,
      isPublished: true,
    }));

  const subjects: ALSubject[] = source.subjects
    .filter((sub) => sub.isPublished)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((sub) => ({
      id: sub.id,
      name: sub.name,
      code: sub.code,
      baskets: normalizeSubjectBaskets(sub),
      streamIds: [...(sub.streamIds ?? [])],
      ...(sub.cannotCombineWithIds && sub.cannotCombineWithIds.length > 0
        ? { cannotCombineWithIds: [...sub.cannotCombineWithIds] }
        : {}),
      isCommon: Boolean(sub.isCommon),
      isPublished: true,
    }));

  const universities: University[] = source.universities
    .filter((u) => u.isPublished)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((u) => ({
      id: u.id,
      name: u.name,
      shortCode: u.shortCode,
      city: u.city,
      ...(u.province ? { province: u.province } : {}),
      type: u.type,
      faculties: [...(u.faculties ?? [])],
      ...(u.website ? { website: u.website } : {}),
      ...(u.notes ? { notes: u.notes } : {}),
      isPublished: true,
    }));

  const courses: DegreeCourse[] = source.courses
    .filter((c) => c.isPublished)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({
      id: c.id,
      name: c.name,
      courseCode: c.courseCode,
      universityId: c.universityId,
      ...(c.facultyName ? { facultyName: c.facultyName } : {}),
      allowedStreamIds: [...(c.allowedStreamIds ?? [])],
      pathways: (c.pathways ?? []).map((p) => {
        const hydrated = hydratePathwayToBaskets(p, subjectById);
        return {
          label: hydrated.label,
          streamIds: [...(hydrated.streamIds ?? [])],
          basket1SubjectIds: [...(hydrated.basket1SubjectIds ?? [])],
          basket2SubjectIds: [...(hydrated.basket2SubjectIds ?? [])],
          basket3SubjectIds: [...(hydrated.basket3SubjectIds ?? [])],
        };
      }),
      ...(c.excludedSubjectGroups && c.excludedSubjectGroups.length > 0
        ? {
            excludedSubjectGroups: c.excludedSubjectGroups.map((g) => ({
              label: g.label,
              subjectIds: [...g.subjectIds],
            })),
          }
        : {}),
      ...(typeof c.durationYears === 'number' &&
      c.durationYears >= 1 &&
      c.durationYears <= 10
        ? { durationYears: c.durationYears }
        : {}),
      ...(c.medium ? { medium: c.medium } : {}),
      ...(c.overview ? { overview: c.overview } : {}),
      isPublished: true,
    }));

  return { streams, subjects, universities, courses };
}

export async function ensurePublicSnapshotExists(
  uid: string,
  sourceCatalog?: CatalogData
): Promise<boolean> {
  try {
    const metaSnap = await getDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_META_ID));
    if (metaSnap.exists()) return true;
    await publishCatalogSnapshot(uid, sourceCatalog);
    return true;
  } catch {
    return false;
  }
}

export async function getCurrentSnapshotVersion(): Promise<number> {
  try {
    const metaSnap = await getDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_META_ID));
    if (metaSnap.exists()) {
      const ver = Number(metaSnap.data()?.version ?? 0);
      if (ver > 0) return ver;
    }
  } catch {
    // Ignore read failure and fall back to current timestamp
  }
  return Date.now();
}

export async function publishCatalogSnapshot(
  uid: string,
  sourceCatalog?: CatalogData
): Promise<{ version: number; approxBytes: number }> {
  const fullCatalog = sourceCatalog ?? (await fetchCatalogData(true));
  const compact = buildCompactPublishedSnapshotData(fullCatalog);
  const serialized = JSON.stringify(compact);
  const approxBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(serialized).length
      : serialized.length;

  if (approxBytes > MAX_SNAPSHOT_BYTES) {
    throw new Error(
      `Published snapshot size (${Math.round(approxBytes / 1024)} KB) exceeds the safe Firestore single-document limit.`
    );
  }

  let prevVersion = 0;
  try {
    const metaSnap = await getDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_META_ID));
    if (metaSnap.exists()) {
      prevVersion = Number(metaSnap.data()?.version ?? 0) || 0;
    }
  } catch {
    // Ignore meta read failures and fall back to current timestamp
  }

  const version = Math.max(1, Date.now(), prevVersion + 1);
  const batch = writeBatch(db);
  batch.set(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_PUBLISHED_ID), {
    id: SNAPSHOT_PUBLISHED_ID,
    version,
    streams: compact.streams,
    subjects: compact.subjects,
    universities: compact.universities,
    courses: compact.courses,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_META_ID), {
    id: SNAPSHOT_META_ID,
    version,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${SNAPSHOT_COLLECTION}/published`);
  }

  writeCachedPublicCatalog(version, normalizeAndSortCatalog(compact));
  return { version, approxBytes };
}

export async function fetchPublicCatalogOptimized(options?: {
  bypassTtl?: boolean;
}): Promise<CatalogData> {
  const cached = readCachedPublicCatalog();
  const now = Date.now();

  if (
    !options?.bypassTtl &&
    cached &&
    now - cached.fetchedAt >= 0 &&
    now - cached.fetchedAt < PUBLIC_CATALOG_TTL_MS
  ) {
    return normalizeAndSortCatalog(cached.data);
  }

  let staticPromise: Promise<{ version: number; data: CatalogData } | null> | null = null;
  const getStaticSnapshot = () => {
    if (!staticPromise) {
      staticPromise = fetchStaticPublicSnapshot();
    }
    return staticPromise;
  };

  try {
    const metaSnap = await getDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_META_ID));
    if (metaSnap.exists()) {
      const remoteVersion = Number(metaSnap.data()?.version ?? 0);
      if (cached && remoteVersion > 0 && cached.version >= remoteVersion) {
        const normalizedCached = normalizeAndSortCatalog(cached.data);
        writeCachedPublicCatalog(remoteVersion, normalizedCached);
        return normalizedCached;
      }

      const staticSnapshot = await getStaticSnapshot();
      if (
        staticSnapshot &&
        remoteVersion > 0 &&
        staticSnapshot.version >= remoteVersion
      ) {
        writeCachedPublicCatalog(staticSnapshot.version, staticSnapshot.data);
        return staticSnapshot.data;
      }

      const publishedSnap = await getDoc(
        doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_PUBLISHED_ID)
      );
      if (publishedSnap.exists()) {
        const raw = publishedSnap.data() as Partial<CatalogData> & { version?: number };
        const normalized = normalizeAndSortCatalog(raw);
        const version = Number(raw.version ?? remoteVersion) || Date.now();
        writeCachedPublicCatalog(version, normalized);
        return normalized;
      }
    }

    const staticSnapshot = await getStaticSnapshot();
    if (staticSnapshot) {
      writeCachedPublicCatalog(staticSnapshot.version, staticSnapshot.data);
      return staticSnapshot.data;
    }

    // Fallback: snapshot not yet created in Firestore -> query published collections once
    const fallbackData = await fetchCatalogData(false);
    writeCachedPublicCatalog(0, fallbackData);
    return fallbackData;
  } catch (error) {
    // Graceful resilience: serve localStorage cache or static hosted snapshot if Firestore is offline/throttled
    if (cached?.data) {
      return normalizeAndSortCatalog(cached.data);
    }
    const staticSnapshot = await getStaticSnapshot();
    if (staticSnapshot) {
      return staticSnapshot.data;
    }
    throw error;
  }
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

async function syncReciprocalSubjectConflict(
  targetId: string,
  sourceId: string,
  shouldInclude: boolean,
  uid?: string
): Promise<void> {
  if (!targetId || targetId === sourceId) return;
  const targetRef = doc(db, 'subjects', targetId);
  const path = `subjects/${targetId}`;
  let targetSnap;
  try {
    targetSnap = await getDoc(targetRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  if (!targetSnap.exists()) return;

  const targetData = targetSnap.data() as Record<string, unknown>;
  const existingConflicts = normalizeIdList(
    Array.isArray(targetData.cannotCombineWithIds)
      ? (targetData.cannotCombineWithIds as string[])
      : undefined,
    FIELD_LIMITS.subjectConflictsMax
  ).filter((item) => item !== targetId);

  const alreadyIncluded = existingConflicts.includes(sourceId);
  if (shouldInclude && alreadyIncluded) return;
  if (!shouldInclude && !alreadyIncluded) return;

  const nextConflicts = shouldInclude
    ? [...existingConflicts, sourceId].slice(0, FIELD_LIMITS.subjectConflictsMax)
    : existingConflicts.filter((item) => item !== sourceId);

  const hasValidId = targetData.id === targetId;
  const hasValidCreatedBy =
    typeof targetData.createdBy === 'string' &&
    targetData.createdBy.length >= 1 &&
    targetData.createdBy.length <= 128;
  const hasValidCreatedAt = isTimestampLike(targetData.createdAt);
  const hasOnlyAllowedKeys = Object.keys(targetData).every((k) => SUBJECT_KEYS.includes(k));
  const hasNoNullValues = Object.values(targetData).every((v) => v !== null && v !== undefined);
  const useUpdateDoc =
    hasValidId &&
    hasValidCreatedBy &&
    hasValidCreatedAt &&
    hasOnlyAllowedKeys &&
    hasNoNullValues;

  try {
    if (useUpdateDoc) {
      await updateDoc(targetRef, {
        cannotCombineWithIds:
          nextConflicts.length > 0 ? nextConflicts : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const legacyPayload: Record<string, unknown> = {
        id: targetId,
        name: trimTo(String(targetData.name ?? targetId), FIELD_LIMITS.subjectNameMax),
        code: trimTo(String(targetData.code ?? '00'), FIELD_LIMITS.subjectCodeMax),
        baskets: normalizeSubjectBaskets(targetData),
        streamIds: normalizeIdList(
          Array.isArray(targetData.streamIds) ? (targetData.streamIds as string[]) : [],
          FIELD_LIMITS.subjectStreamsMax
        ),
        isCommon: Boolean(targetData.isCommon),
        isPublished: targetData.isPublished === undefined ? true : Boolean(targetData.isPublished),
        createdBy: hasValidCreatedBy ? targetData.createdBy : uid ?? 'admin',
        createdAt: hasValidCreatedAt ? targetData.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (nextConflicts.length > 0) {
        legacyPayload.cannotCombineWithIds = nextConflicts;
      }
      await setDoc(targetRef, legacyPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSubject(
  input: Omit<ALSubject, 'createdAt' | 'updatedAt' | 'createdBy'>,
  uid: string,
  isNew: boolean,
  existingSubjects: ALSubject[] = []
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
  const cannotCombineWithIds = normalizeIdList(
    input.cannotCombineWithIds,
    FIELD_LIMITS.subjectConflictsMax
  ).filter((conflictId) => conflictId !== id);

  const prevLinkedIds = new Set<string>();
  for (const existingSub of existingSubjects) {
    if (existingSub.id !== id && existingSub.cannotCombineWithIds?.includes(id)) {
      prevLinkedIds.add(existingSub.id);
    }
  }
  if (!isNew) {
    try {
      const prevSnap = await getDoc(doc(db, 'subjects', id));
      if (prevSnap.exists()) {
        const prevData = prevSnap.data() as Record<string, unknown>;
        if (Array.isArray(prevData.cannotCombineWithIds)) {
          for (const prevTarget of prevData.cannotCombineWithIds) {
            if (typeof prevTarget === 'string' && prevTarget !== id) {
              prevLinkedIds.add(prevTarget);
            }
          }
        }
      }
    } catch {
      // Ignore pre-read error; writeCatalogDocument will perform authoritative read/error handling
    }
  }

  const payload: Record<string, unknown> = {
    id,
    name,
    code,
    baskets,
    streamIds,
    isCommon: Boolean(input.isCommon),
    isPublished: Boolean(input.isPublished),
  };
  if (cannotCombineWithIds.length > 0) {
    payload.cannotCombineWithIds = cannotCombineWithIds;
  }

  await writeCatalogDocument('subjects', id, payload, SUBJECT_KEYS, uid, isNew);

  const desiredSet = new Set(cannotCombineWithIds);
  const targetsToSync = new Set<string>([...cannotCombineWithIds, ...prevLinkedIds]);
  for (const targetId of targetsToSync) {
    await syncReciprocalSubjectConflict(
      targetId,
      id,
      desiredSet.has(targetId),
      uid
    );
  }
}

export async function removeSubject(
  id: string,
  existingSubjects: ALSubject[] = [],
  uid?: string
): Promise<void> {
  const cleanId = assertValidId(id, 'Subject');
  try {
    await deleteDoc(doc(db, 'subjects', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${cleanId}`);
  }
  const linkedTargets = new Set<string>();
  for (const sub of existingSubjects) {
    if (sub.id !== cleanId && sub.cannotCombineWithIds?.includes(cleanId)) {
      linkedTargets.add(sub.id);
    }
  }
  for (const targetId of linkedTargets) {
    await syncReciprocalSubjectConflict(targetId, cleanId, false, uid);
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
  const excludedSubjectGroups = buildValidatedExclusionGroups(input.excludedSubjectGroups);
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

  if (excludedSubjectGroups.length > 0) {
    payload.excludedSubjectGroups = excludedSubjectGroups;
  }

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

  const importedSubjects: ALSubject[] = [];
  for (const sub of bundle.subjects ?? []) {
    const id = assertValidId(sub.id, 'Subject');
    const baskets = normalizeSubjectBaskets(sub);
    const cannotCombineWithIds = normalizeIdList(
      sub.cannotCombineWithIds,
      FIELD_LIMITS.subjectConflictsMax
    ).filter((otherId) => otherId !== id);
    const normalizedSub: ALSubject = {
      id,
      name: trimTo(sub.name, FIELD_LIMITS.subjectNameMax),
      code: trimTo(sub.code, FIELD_LIMITS.subjectCodeMax),
      baskets,
      streamIds: normalizeIdList(sub.streamIds, FIELD_LIMITS.subjectStreamsMax),
      ...(cannotCombineWithIds.length > 0 ? { cannotCombineWithIds } : {}),
      isCommon: Boolean(sub.isCommon),
      isPublished: sub.isPublished ?? true,
    };
    importedSubjects.push(normalizedSub);
    subjectMap.set(id, normalizedSub);
  }

  // Ensure symmetric cannotCombineWithIds across all imported subjects
  const importedById = new Map(importedSubjects.map((s) => [s.id, s]));
  for (const sub of importedSubjects) {
    for (const targetId of sub.cannotCombineWithIds ?? []) {
      const target = importedById.get(targetId);
      if (target && target.id !== sub.id) {
        const list = target.cannotCombineWithIds ?? [];
        if (!list.includes(sub.id) && list.length < FIELD_LIMITS.subjectConflictsMax) {
          target.cannotCombineWithIds = [...list, sub.id];
        }
      }
    }
  }

  for (const normalizedSub of importedSubjects) {
    ops.push({
      col: 'subjects',
      id: normalizedSub.id,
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
    const excludedSubjectGroups = buildValidatedExclusionGroups(c.excludedSubjectGroups);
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
    if (excludedSubjectGroups.length > 0) {
      courseData.excludedSubjectGroups = excludedSubjectGroups;
    }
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
