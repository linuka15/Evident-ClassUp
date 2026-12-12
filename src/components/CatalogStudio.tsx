import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { SRI_LANKA_STARTER_TEMPLATE } from '../data/starterTemplate';
import {
  importCatalogBundle,
  removeCourse,
  removeStream,
  removeSubject,
  removeUniversity,
  saveCourse,
  saveStream,
  saveSubject,
  saveUniversity,
} from '../lib/catalogService';
import {
  countTotalBasketCombinations,
  generateValidCombinationsPreview,
  getPathwayBasketPool,
  hydratePathwayToBaskets,
  slugifyId,
} from '../lib/eligibility';
import {
  AcademicStream,
  ALL_SUBJECTS_WILDCARD,
  ALSubject,
  CatalogData,
  DegreeCourse,
  EligibilityPathway,
  FIELD_LIMITS,
  formatSubjectBaskets,
  ID_PATTERN,
  isAllSubjectsPool,
  sortBasketIds,
  StudioStep,
  SUBJECT_BASKETS,
  SubjectBasketId,
  UNIVERSITY_TYPES,
  University,
  UniversityType,
} from '../types/catalog';

const STUDIO_STEPS: { id: StudioStep; num: string; label: string }[] = [
  { id: 'streams', num: '01', label: 'A/L Streams' },
  { id: 'subjects', num: '02', label: 'A/L Subjects' },
  { id: 'universities', num: '03', label: 'Universities' },
  { id: 'courses', num: '04', label: 'Degree Courses' },
  { id: 'import', num: '05', label: 'Bulk Import / Export' },
];

export function CatalogStudio() {
  const {
    catalog,
    user,
    isAdmin,
    signingIn,
    signInAsCurator,
    refreshCatalog,
  } = useCatalog();

  const [activeStep, setActiveStep] = useState<StudioStep>('streams');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  // --- Step 1: Stream form state ---
  const [editingStreamId, setEditingStreamId] = useState<string | null>(null);
  const [streamIdInput, setStreamIdInput] = useState('');
  const [streamName, setStreamName] = useState('');
  const [streamCode, setStreamCode] = useState('');
  const [streamDesc, setStreamDesc] = useState('');
  const [streamOrder, setStreamOrder] = useState(1);
  const [streamPublished, setStreamPublished] = useState(true);

  // --- Step 2: Subject form state ---
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectIdInput, setSubjectIdInput] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectBaskets, setSubjectBaskets] = useState<SubjectBasketId[]>(['basket-1']);
  const [subjectStreamIds, setSubjectStreamIds] = useState<string[]>([]);
  const [subjectCommon, setSubjectCommon] = useState(false);
  const [subjectPublished, setSubjectPublished] = useState(true);
  const [adminSubjectSearch, setAdminSubjectSearch] = useState('');
  const [adminSubjectBasketFilter, setAdminSubjectBasketFilter] = useState<
    SubjectBasketId | 'all'
  >('all');
  const [adminSubjectSuggestionsOpen, setAdminSubjectSuggestionsOpen] = useState(false);

  // --- Step 3: University form state ---
  const [editingUniId, setEditingUniId] = useState<string | null>(null);
  const [uniIdInput, setUniIdInput] = useState('');
  const [uniName, setUniName] = useState('');
  const [uniCode, setUniCode] = useState('');
  const [uniCity, setUniCity] = useState('');
  const [uniProvince, setUniProvince] = useState('');
  const [uniType, setUniType] = useState<UniversityType>('State University');
  const [uniFacultiesText, setUniFacultiesText] = useState('');
  const [uniWebsite, setUniWebsite] = useState('');
  const [uniNotes, setUniNotes] = useState('');
  const [uniPublished, setUniPublished] = useState(true);

  // --- Step 4: Course form state ---
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseIdInput, setCourseIdInput] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseUniId, setCourseUniId] = useState('');
  const [courseFaculty, setCourseFaculty] = useState('');
  const [courseStreamIds, setCourseStreamIds] = useState<string[]>([]);
  const [courseDuration, setCourseDuration] = useState('');
  const [courseMedium, setCourseMedium] = useState('English');
  const [courseOverview, setCourseOverview] = useState('');
  const [coursePublished, setCoursePublished] = useState(true);
  const [pathwaySubjectSearch, setPathwaySubjectSearch] = useState('');
  const [adminCourseSearch, setAdminCourseSearch] = useState('');
  const [adminCourseSuggestionsOpen, setAdminCourseSuggestionsOpen] = useState(false);
  const [coursePathways, setCoursePathways] = useState<EligibilityPathway[]>([
    {
      label: 'Primary 3-Basket Pathway',
      streamIds: [],
      basket1SubjectIds: [],
      basket2SubjectIds: [],
      basket3SubjectIds: [],
    },
  ]);
  const [savedBasketDrafts, setSavedBasketDrafts] = useState<Record<string, string[]>>({});

  // --- Step 5: Bulk Import/Export state ---
  const [jsonInput, setJsonInput] = useState('');
  const [copiedExport, setCopiedExport] = useState(false);

  const subjectById = useMemo(() => {
    const map = new Map<string, ALSubject>();
    catalog.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [catalog.subjects]);

  const allCatalogSubjectIds = useMemo(
    () => catalog.subjects.map((s) => s.id),
    [catalog.subjects]
  );

  const universityById = useMemo(() => {
    const map = new Map<string, University>();
    catalog.universities.forEach((u) => map.set(u.id, u));
    return map;
  }, [catalog.universities]);

  const selectedCourseUniversity = useMemo(
    () => catalog.universities.find((u) => u.id === courseUniId),
    [catalog.universities, courseUniId]
  );

  const subjectsByBasket = useMemo(() => {
    const grouped: Record<SubjectBasketId, ALSubject[]> = {
      'basket-1': [],
      'basket-2': [],
      'basket-3': [],
    };
    for (const sub of catalog.subjects) {
      for (const bId of sub.baskets) {
        grouped[bId].push(sub);
      }
    }
    return grouped;
  }, [catalog.subjects]);

  const filteredAdminSubjects = useMemo(() => {
    const q = adminSubjectSearch.trim().toLowerCase();
    return catalog.subjects.filter((sub) => {
      const matchesBasket =
        adminSubjectBasketFilter === 'all' ||
        sub.baskets.includes(adminSubjectBasketFilter);
      const matchesQuery =
        !q ||
        sub.name.toLowerCase().includes(q) ||
        sub.code.toLowerCase().includes(q) ||
        sub.id.toLowerCase().includes(q) ||
        formatSubjectBaskets(sub.baskets).toLowerCase().includes(q);
      return matchesBasket && matchesQuery;
    });
  }, [catalog.subjects, adminSubjectBasketFilter, adminSubjectSearch]);

  const adminSubjectSuggestions = useMemo(() => {
    const q = adminSubjectSearch.trim().toLowerCase();
    if (!q) return [];
    return catalog.subjects
      .filter(
        (sub) =>
          sub.name.toLowerCase().includes(q) ||
          sub.code.toLowerCase().includes(q) ||
          formatSubjectBaskets(sub.baskets).toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [catalog.subjects, adminSubjectSearch]);

  const filteredAdminCourses = useMemo(() => {
    const q = adminCourseSearch.trim().toLowerCase();
    if (!q) return catalog.courses;
    return catalog.courses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.courseCode.toLowerCase().includes(q) ||
        c.universityId.toLowerCase().includes(q)
    );
  }, [catalog.courses, adminCourseSearch]);

  const adminCourseSuggestions = useMemo(() => {
    const q = adminCourseSearch.trim().toLowerCase();
    if (!q) return [];
    return catalog.courses
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [catalog.courses, adminCourseSearch]);

  const showSuccess = (text: string) => setNotice({ type: 'success', text });
  const showError = (err: unknown) => {
    const text = err instanceof Error ? err.message : 'Operation failed.';
    setNotice({ type: 'error', text });
  };

  const requireAdmin = (): string => {
    if (!user || !isAdmin) {
      throw new Error(
        'Please sign in with your authorized Curator Google account to publish changes.'
      );
    }
    return user.uid;
  };

  // --- Stream handlers ---
  const resetStreamForm = () => {
    setEditingStreamId(null);
    setStreamIdInput('');
    setStreamName('');
    setStreamCode('');
    setStreamDesc('');
    setStreamOrder(catalog.streams.length + 1);
    setStreamPublished(true);
  };

  const handleSaveStream = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      const id = editingStreamId ?? (streamIdInput.trim() || slugifyId(streamName));
      await saveStream(
        {
          id,
          name: streamName,
          code: streamCode,
          description: streamDesc,
          sortOrder: Number(streamOrder) || 0,
          isPublished: streamPublished,
        },
        uid,
        !editingStreamId
      );
      await refreshCatalog();
      showSuccess(editingStreamId ? 'Stream updated.' : 'Stream added to catalog.');
      resetStreamForm();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const editStream = (stream: AcademicStream) => {
    setEditingStreamId(stream.id);
    setStreamIdInput(stream.id);
    setStreamName(stream.name);
    setStreamCode(stream.code);
    setStreamDesc(stream.description ?? '');
    setStreamOrder(stream.sortOrder);
    setStreamPublished(stream.isPublished);
  };

  const deleteStream = async (stream: AcademicStream) => {
    setNotice(null);
    setBusy(true);
    try {
      requireAdmin();
      await removeStream(stream.id);
      await refreshCatalog();
      if (editingStreamId === stream.id) resetStreamForm();
      showSuccess(`Removed stream "${stream.name}".`);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  // --- Subject handlers ---
  const resetSubjectForm = () => {
    setEditingSubjectId(null);
    setSubjectIdInput('');
    setSubjectName('');
    setSubjectCode('');
    setSubjectBaskets(['basket-1']);
    setSubjectStreamIds([]);
    setSubjectCommon(false);
    setSubjectPublished(true);
  };

  const toggleSubjectBasket = (basketId: SubjectBasketId) => {
    setSubjectBaskets((prev) => {
      const exists = prev.includes(basketId);
      if (exists) {
        if (prev.length <= 1) return prev; // require at least 1 basket
        return sortBasketIds(prev.filter((b) => b !== basketId));
      }
      return sortBasketIds([...prev, basketId]);
    });
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      const id = editingSubjectId ?? (subjectIdInput.trim() || slugifyId(subjectName));
      await saveSubject(
        {
          id,
          name: subjectName,
          code: subjectCode,
          baskets: subjectBaskets,
          streamIds: subjectStreamIds,
          isCommon: subjectCommon,
          isPublished: subjectPublished,
        },
        uid,
        !editingSubjectId
      );
      await refreshCatalog();
      showSuccess(editingSubjectId ? 'Subject updated.' : 'Subject added to catalog.');
      resetSubjectForm();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const editSubject = (sub: ALSubject) => {
    setEditingSubjectId(sub.id);
    setSubjectIdInput(sub.id);
    setSubjectName(sub.name);
    setSubjectCode(sub.code);
    setSubjectBaskets(sub.baskets);
    setSubjectStreamIds(sub.streamIds);
    setSubjectCommon(sub.isCommon);
    setSubjectPublished(sub.isPublished);
  };

  const deleteSubject = async (sub: ALSubject) => {
    setNotice(null);
    setBusy(true);
    try {
      requireAdmin();
      await removeSubject(sub.id);
      await refreshCatalog();
      if (editingSubjectId === sub.id) resetSubjectForm();
      showSuccess(`Removed subject "${sub.name}".`);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  // --- University handlers ---
  const resetUniForm = () => {
    setEditingUniId(null);
    setUniIdInput('');
    setUniName('');
    setUniCode('');
    setUniCity('');
    setUniProvince('');
    setUniType('State University');
    setUniFacultiesText('');
    setUniWebsite('');
    setUniNotes('');
    setUniPublished(true);
  };

  const handleSaveUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      const id = editingUniId ?? (uniIdInput.trim() || slugifyId(uniCode || uniName));
      const faculties = uniFacultiesText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      await saveUniversity(
        {
          id,
          name: uniName,
          shortCode: uniCode,
          city: uniCity,
          province: uniProvince,
          type: uniType,
          faculties,
          website: uniWebsite,
          notes: uniNotes,
          isPublished: uniPublished,
        },
        uid,
        !editingUniId
      );
      await refreshCatalog();
      showSuccess(editingUniId ? 'University updated.' : 'University added to catalog.');
      resetUniForm();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const editUniversity = (uni: University) => {
    setEditingUniId(uni.id);
    setUniIdInput(uni.id);
    setUniName(uni.name);
    setUniCode(uni.shortCode);
    setUniCity(uni.city);
    setUniProvince(uni.province ?? '');
    setUniType(uni.type);
    setUniFacultiesText(uni.faculties.join('\n'));
    setUniWebsite(uni.website ?? '');
    setUniNotes(uni.notes ?? '');
    setUniPublished(uni.isPublished);
  };

  const deleteUniversity = async (uni: University) => {
    setNotice(null);
    setBusy(true);
    try {
      requireAdmin();
      await removeUniversity(uni.id);
      await refreshCatalog();
      if (editingUniId === uni.id) resetUniForm();
      showSuccess(`Removed university "${uni.name}".`);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  // --- Course handlers ---
  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseIdInput('');
    setCourseName('');
    setCourseCode('');
    setCourseUniId(catalog.universities[0]?.id ?? '');
    setCourseFaculty('');
    setCourseStreamIds([]);
    setCourseDuration('');
    setCourseMedium('English');
    setCourseOverview('');
    setCoursePublished(true);
    setPathwaySubjectSearch('');
    setSavedBasketDrafts({});
    setCoursePathways([
      {
        label: 'Primary 3-Basket Pathway',
        streamIds: [],
        basket1SubjectIds: [],
        basket2SubjectIds: [],
        basket3SubjectIds: [],
      },
    ]);
  };

  const updatePathway = (idx: number, patch: Partial<EligibilityPathway>) => {
    setCoursePathways((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, ...patch } : p))
    );
  };

  const togglePathwayBasketSubject = (
    pathwayIdx: number,
    basketId: SubjectBasketId,
    subjectId: string
  ) => {
    const key =
      basketId === 'basket-1'
        ? 'basket1SubjectIds'
        : basketId === 'basket-2'
        ? 'basket2SubjectIds'
        : 'basket3SubjectIds';

    setCoursePathways((prev) =>
      prev.map((p, i) => {
        if (i !== pathwayIdx) return p;
        const current = (p[key] ?? []).filter((id) => id !== ALL_SUBJECTS_WILDCARD);
        const exists = current.includes(subjectId);
        if (!exists && current.length >= FIELD_LIMITS.pathwayBasketMax) {
          return p;
        }
        return {
          ...p,
          [key]: exists
            ? current.filter((id) => id !== subjectId)
            : [...current, subjectId],
        };
      })
    );
  };

  const setPathwayBasketList = (
    pathwayIdx: number,
    basketId: SubjectBasketId,
    ids: string[]
  ) => {
    const key =
      basketId === 'basket-1'
        ? 'basket1SubjectIds'
        : basketId === 'basket-2'
        ? 'basket2SubjectIds'
        : 'basket3SubjectIds';
    updatePathway(pathwayIdx, {
      [key]: ids.slice(0, FIELD_LIMITS.pathwayBasketMax),
    });
  };

  const setPathwayBasketAllMode = (
    pathwayIdx: number,
    basketId: SubjectBasketId,
    allSubjectsEnabled: boolean
  ) => {
    const key =
      basketId === 'basket-1'
        ? 'basket1SubjectIds'
        : basketId === 'basket-2'
        ? 'basket2SubjectIds'
        : 'basket3SubjectIds';
    const draftKey = `${pathwayIdx}:${basketId}`;
    const existingPool = coursePathways[pathwayIdx]?.[key] ?? [];

    if (allSubjectsEnabled && !isAllSubjectsPool(existingPool) && existingPool.length > 0) {
      setSavedBasketDrafts((drafts) => ({ ...drafts, [draftKey]: existingPool }));
    }

    setCoursePathways((prev) =>
      prev.map((p, i) => {
        if (i !== pathwayIdx) return p;
        const current = p[key] ?? [];
        if (allSubjectsEnabled) {
          return {
            ...p,
            [key]: [ALL_SUBJECTS_WILDCARD],
          };
        }
        const restored = isAllSubjectsPool(current)
          ? savedBasketDrafts[draftKey] ?? []
          : current;
        return {
          ...p,
          [key]: restored,
        };
      })
    );
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      const targetUniId = courseUniId || catalog.universities[0]?.id || '';
      if (!targetUniId) {
        throw new Error('Please add a University in Step 03 before adding a Degree Course.');
      }
      for (let i = 0; i < coursePathways.length; i++) {
        const p = coursePathways[i];
        if (
          p.basket1SubjectIds.length === 0 ||
          p.basket2SubjectIds.length === 0 ||
          p.basket3SubjectIds.length === 0
        ) {
          throw new Error(
            `Pathway ${i + 1} must select at least one subject from Basket 1, Basket 2, and Basket 3.`
          );
        }
      }

      const id =
        editingCourseId ??
        (courseIdInput.trim() || slugifyId(`${targetUniId}-${courseName}`));

      const parsedDuration = courseDuration ? Number(courseDuration) : undefined;

      await saveCourse(
        {
          id,
          name: courseName,
          courseCode,
          universityId: targetUniId,
          facultyName: courseFaculty,
          allowedStreamIds: courseStreamIds,
          pathways: coursePathways.map((p) => ({
            ...p,
            streamIds: p.streamIds.length > 0 ? p.streamIds : courseStreamIds,
          })),
          durationYears:
            parsedDuration && Number.isFinite(parsedDuration) ? parsedDuration : undefined,
          medium: courseMedium,
          overview: courseOverview,
          isPublished: coursePublished,
        },
        uid,
        !editingCourseId
      );
      await refreshCatalog();
      showSuccess(editingCourseId ? 'Degree course updated.' : 'Degree course added.');
      resetCourseForm();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const editCourse = (course: DegreeCourse) => {
    setEditingCourseId(course.id);
    setCourseIdInput(course.id);
    setCourseName(course.name);
    setCourseCode(course.courseCode);
    setCourseUniId(course.universityId);
    setCourseFaculty(course.facultyName ?? '');
    setCourseStreamIds(course.allowedStreamIds);
    setCourseDuration(course.durationYears ? String(course.durationYears) : '');
    setCourseMedium(course.medium ?? 'English');
    setCourseOverview(course.overview ?? '');
    setCoursePublished(course.isPublished);
    setPathwaySubjectSearch('');
    setSavedBasketDrafts({});
    setCoursePathways(
      course.pathways.length > 0
        ? course.pathways.map((p) => hydratePathwayToBaskets(p, subjectById))
        : [
            {
              label: 'Primary 3-Basket Pathway',
              streamIds: [],
              basket1SubjectIds: [],
              basket2SubjectIds: [],
              basket3SubjectIds: [],
            },
          ]
    );
  };

  const deleteCourse = async (course: DegreeCourse) => {
    setNotice(null);
    setBusy(true);
    try {
      requireAdmin();
      await removeCourse(course.id);
      await refreshCatalog();
      if (editingCourseId === course.id) resetCourseForm();
      showSuccess(`Removed course "${course.name}".`);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  // --- Bulk Import / Export ---
  const cleanExportPayload = useMemo((): CatalogData => {
    return {
      streams: catalog.streams.map(({ id, name, code, description, sortOrder, isPublished }) => ({
        id,
        name,
        code,
        description: description ?? '',
        sortOrder,
        isPublished,
      })),
      subjects: catalog.subjects.map(({ id, name, code, baskets, streamIds, isCommon, isPublished }) => ({
        id,
        name,
        code,
        baskets,
        streamIds,
        isCommon,
        isPublished,
      })),
      universities: catalog.universities.map(
        ({ id, name, shortCode, city, province, type, faculties, website, notes, isPublished }) => ({
          id,
          name,
          shortCode,
          city,
          province: province ?? '',
          type,
          faculties,
          website: website ?? '',
          notes: notes ?? '',
          isPublished,
        })
      ),
      courses: catalog.courses.map(
        ({
          id,
          name,
          courseCode,
          universityId,
          facultyName,
          allowedStreamIds,
          pathways,
          durationYears,
          medium,
          overview,
          isPublished,
        }) => ({
          id,
          name,
          courseCode,
          universityId,
          facultyName: facultyName ?? '',
          allowedStreamIds,
          pathways: pathways.map((p) => hydratePathwayToBaskets(p, subjectById)),
          ...(durationYears ? { durationYears } : {}),
          medium: medium ?? '',
          overview: overview ?? '',
          isPublished,
        })
      ),
    };
  }, [catalog, subjectById]);

  const parsedJsonPreview = useMemo(() => {
    if (!jsonInput.trim()) return null;
    try {
      const parsed = JSON.parse(jsonInput) as Partial<CatalogData>;
      const badIds: string[] = [];
      for (const s of parsed.streams ?? []) {
        if (!s.id || !ID_PATTERN.test(s.id)) badIds.push(`stream:${s.id}`);
      }
      for (const sub of parsed.subjects ?? []) {
        if (!sub.id || !ID_PATTERN.test(sub.id)) badIds.push(`subject:${sub.id}`);
      }
      for (const u of parsed.universities ?? []) {
        if (!u.id || !ID_PATTERN.test(u.id)) badIds.push(`university:${u.id}`);
      }
      for (const c of parsed.courses ?? []) {
        if (!c.id || !ID_PATTERN.test(c.id)) badIds.push(`course:${c.id}`);
      }
      return {
        valid: badIds.length === 0,
        error:
          badIds.length > 0
            ? `Invalid IDs (letters, numbers, hyphens, underscores only): ${badIds.join(', ')}`
            : null,
        counts: {
          streams: parsed.streams?.length ?? 0,
          subjects: parsed.subjects?.length ?? 0,
          universities: parsed.universities?.length ?? 0,
          courses: parsed.courses?.length ?? 0,
        },
        data: parsed,
      };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid JSON syntax',
        counts: null,
        data: null,
      };
    }
  }, [jsonInput]);

  const handleBulkImport = async () => {
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      if (!parsedJsonPreview?.valid || !parsedJsonPreview.data) {
        throw new Error(parsedJsonPreview?.error || 'Provide valid JSON before importing.');
      }
      const res = await importCatalogBundle(parsedJsonPreview.data, uid, catalog.subjects);
      await refreshCatalog();
      showSuccess(
        `Imported ${res.streams} streams, ${res.subjects} subjects, ${res.universities} universities, and ${res.courses} courses.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(cleanExportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lanka-al-catalog.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(cleanExportPayload, null, 2));
    setCopiedExport(true);
    setTimeout(() => setCopiedExport(false), 1800);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setJsonInput(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Studio Header */}
      <div className="border-b border-[#EBE6DF] pb-6 mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#57534E] mb-2">
            Step-by-Step Catalog Builder
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">
            Catalog Studio
          </h1>
          <p className="text-sm text-[#57534E] mt-1.5 max-w-2xl">
            Add A/L streams and subjects first, register Sri Lankan universities, then attach degree programs with their valid 3-subject combinations—or import your entire dataset in Step 05.
          </p>
        </div>

        {/* Auth Status */}
        <div className="bg-white border border-[#EBE6DF] rounded-xl px-4 py-3 flex items-center justify-between gap-4 shrink-0">
          {user && isAdmin ? (
            <div className="text-xs">
              <p className="font-medium text-[#14532D]">Curator Access Active</p>
              <p className="text-[#57534E]">{user.email}</p>
            </div>
          ) : user && !isAdmin ? (
            <div className="text-xs">
              <p className="font-medium text-[#B45309]">Read-Only Session</p>
              <p className="text-[#57534E]">
                Signed in as {user.email} (Curator privileges required to publish)
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="text-xs">
                <p className="font-medium text-[#1C1917]">Curator Sign-In Required to Save</p>
                <p className="text-[#57534E]">Sign in with Google to write to Firestore</p>
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInAsCurator()}
                className="px-3.5 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] cursor-pointer whitespace-nowrap"
              >
                {signingIn ? 'Signing In…' : 'Sign In'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Stepper Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6">
        {STUDIO_STEPS.map((step) => {
          const isActive = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => {
                setActiveStep(step.id);
                setNotice(null);
              }}
              className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-white text-[#57534E] border-[#EBE6DF] hover:border-[#D6CEBE] hover:text-[#1C1917]'
              }`}
            >
              <span
                className={`font-mono-tabular ${
                  isActive ? 'text-white/80' : 'text-[#78716C]'
                }`}
              >
                {step.num}
              </span>
              <span>{step.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`mb-6 px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-4 ${
            notice.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STEP 01: STREAMS */}
      {activeStep === 'streams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveStream}
            className="lg:col-span-5 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#1C1917]">
                {editingStreamId ? 'Edit Stream' : 'Add A/L Stream'}
              </h2>
              {editingStreamId && (
                <button
                  type="button"
                  onClick={resetStreamForm}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Stream Name *
              </label>
              <input
                type="text"
                required
                value={streamName}
                onChange={(e) => setStreamName(e.target.value)}
                placeholder="e.g. Physical Science"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  value={streamCode}
                  onChange={(e) => setStreamCode(e.target.value)}
                  placeholder="e.g. PHY"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  value={streamOrder}
                  onChange={(e) => setStreamOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {!editingStreamId && (
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={streamIdInput}
                  onChange={(e) => setStreamIdInput(e.target.value)}
                  placeholder={slugifyId(streamName || 'physical-science')}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={streamDesc}
                onChange={(e) => setStreamDesc(e.target.value)}
                placeholder="Brief summary of core subjects in this stream"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={streamPublished}
                onChange={(e) => setStreamPublished(e.target.checked)}
                className="rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
              Published (visible to students)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingStreamId ? 'Update Stream' : 'Add Stream'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#EBE6DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE6DF] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Configured Streams ({catalog.streams.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveStep('subjects')}
                className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
              >
                Next: A/L Subjects →
              </button>
            </div>
            <div className="divide-y divide-[#EBE6DF]">
              {catalog.streams.length === 0 ? (
                <p className="p-8 text-sm text-[#57534E] text-center">
                  No streams added yet. Create your first A/L stream on the left or use Step 05 Bulk Import.
                </p>
              ) : (
                catalog.streams.map((st) => (
                  <div
                    key={st.id}
                    className="px-6 py-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#57534E] mb-0.5">
                        <span className="font-mono-tabular font-medium text-[#1C1917]">
                          {st.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">id: {st.id}</span>
                        {!st.isPublished && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#B45309]">Draft</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[#1C1917]">{st.name}</p>
                      {st.description && (
                        <p className="text-xs text-[#57534E] mt-0.5">{st.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editStream(st)}
                        aria-label={`Edit ${st.name}`}
                        className="p-2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStream(st)}
                        aria-label={`Delete ${st.name}`}
                        className="p-2 text-[#57534E] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 02: SUBJECTS */}
      {activeStep === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveSubject}
            className="lg:col-span-5 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#1C1917]">
                {editingSubjectId ? 'Edit A/L Subject' : 'Add A/L Subject'}
              </h2>
              {editingSubjectId && (
                <button
                  type="button"
                  onClick={resetSubjectForm}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Subject Name *
              </label>
              <input
                type="text"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="e.g. Combined Mathematics"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Subject Code *
                </label>
                <input
                  type="text"
                  required
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="e.g. 01"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              {!editingSubjectId && (
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Document ID
                  </label>
                  <input
                    type="text"
                    value={subjectIdInput}
                    onChange={(e) => setSubjectIdInput(e.target.value)}
                    placeholder={slugifyId(subjectName || 'combined-mathematics')}
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              )}
            </div>

            {/* Multi-Basket Selector (1 to 3 baskets) */}
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Assigned Baskets * (1 or more)
              </label>
              <p className="text-[11px] text-[#78716C] mb-2">
                Select one or more Baskets this subject belongs to. Students can only select a multi-basket subject once across their 3 picks.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {SUBJECT_BASKETS.map((b) => {
                  const selected = subjectBaskets.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleSubjectBasket(b.id)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-center cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF] hover:border-[#D6CEBE]'
                      }`}
                    >
                      {b.label} {selected ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-2">
                Belongs to Streams
              </label>
              {catalog.streams.length === 0 ? (
                <p className="text-xs text-[#57534E]">
                  No streams defined yet. You can still save and link streams later.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {catalog.streams.map((st) => {
                    const checked = subjectStreamIds.includes(st.id);
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          setSubjectStreamIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== st.id)
                              : [...prev, st.id]
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                            : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                        }`}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjectCommon}
                  onChange={(e) => setSubjectCommon(e.target.checked)}
                  className="rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
                Cross-stream / common subject (e.g. ICT)
              </label>
              <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjectPublished}
                  onChange={(e) => setSubjectPublished(e.target.checked)}
                  className="rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
                Published (visible to students)
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingSubjectId ? 'Update Subject' : 'Add Subject'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#EBE6DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE6DF] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Configured Subjects ({filteredAdminSubjects.length} / {catalog.subjects.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveStep('universities')}
                  className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  Next: Universities →
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={adminSubjectSearch}
                    onFocus={() => setAdminSubjectSuggestionsOpen(true)}
                    onBlur={() =>
                      setTimeout(() => setAdminSubjectSuggestionsOpen(false), 150)
                    }
                    onChange={(e) => {
                      setAdminSubjectSearch(e.target.value);
                      setAdminSubjectSuggestionsOpen(true);
                    }}
                    placeholder="Type subject name for suggestions…"
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                  />
                  {adminSubjectSearch && (
                    <button
                      type="button"
                      onClick={() => setAdminSubjectSearch('')}
                      aria-label="Clear subject filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  {adminSubjectSuggestionsOpen && adminSubjectSuggestions.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-48 overflow-y-auto divide-y divide-[#EBE6DF]">
                      {adminSubjectSuggestions.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editSubject(sub);
                            setAdminSubjectSearch(sub.name);
                            setAdminSubjectSuggestionsOpen(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-[#FBF9F5] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-[#1C1917]">{sub.name}</span>
                          <span className="text-[#57534E] font-mono-tabular">
                            {sub.code} · {formatSubjectBaskets(sub.baskets)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAdminSubjectBasketFilter('all')}
                    className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                      adminSubjectBasketFilter === 'all'
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                    }`}
                  >
                    All
                  </button>
                  {SUBJECT_BASKETS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setAdminSubjectBasketFilter(b.id)}
                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                        adminSubjectBasketFilter === b.id
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                      }`}
                    >
                      {b.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="divide-y divide-[#EBE6DF] max-h-[600px] overflow-y-auto">
              {filteredAdminSubjects.length === 0 ? (
                <p className="p-8 text-sm text-[#57534E] text-center">
                  No A/L subjects match this filter.
                </p>
              ) : (
                filteredAdminSubjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-6 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                        <span className="font-mono-tabular font-medium text-[#1C1917]">
                          {sub.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#1E3A8A]">
                          {formatSubjectBaskets(sub.baskets)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{sub.id}</span>
                        {sub.isCommon && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Common</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[#1C1917]">{sub.name}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editSubject(sub)}
                        aria-label={`Edit ${sub.name}`}
                        className="p-2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubject(sub)}
                        aria-label={`Delete ${sub.name}`}
                        className="p-2 text-[#57534E] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 03: UNIVERSITIES */}
      {activeStep === 'universities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveUniversity}
            className="lg:col-span-5 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#1C1917]">
                {editingUniId ? 'Edit University' : 'Add University'}
              </h2>
              {editingUniId && (
                <button
                  type="button"
                  onClick={resetUniForm}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                University Name *
              </label>
              <input
                type="text"
                required
                value={uniName}
                onChange={(e) => setUniName(e.target.value)}
                placeholder="e.g. University of Peradeniya"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  value={uniCode}
                  onChange={(e) => setUniCode(e.target.value)}
                  placeholder="e.g. UOP"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Institution Type *
                </label>
                <select
                  value={uniType}
                  onChange={(e) => setUniType(e.target.value as UniversityType)}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                >
                  {UNIVERSITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={uniCity}
                  onChange={(e) => setUniCity(e.target.value)}
                  placeholder="e.g. Kandy"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Province
                </label>
                <input
                  type="text"
                  value={uniProvince}
                  onChange={(e) => setUniProvince(e.target.value)}
                  placeholder="e.g. Central Province"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {!editingUniId && (
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={uniIdInput}
                  onChange={(e) => setUniIdInput(e.target.value)}
                  placeholder={slugifyId(uniCode || uniName || 'uop')}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Faculties (one per line or comma-separated)
              </label>
              <textarea
                rows={3}
                value={uniFacultiesText}
                onChange={(e) => setUniFacultiesText(e.target.value)}
                placeholder={'Faculty of Engineering\nFaculty of Medicine\nFaculty of Science'}
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Website URL
              </label>
              <input
                type="url"
                value={uniWebsite}
                onChange={(e) => setUniWebsite(e.target.value)}
                placeholder="https://pdn.ac.lk"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={uniNotes}
                onChange={(e) => setUniNotes(e.target.value)}
                placeholder="Optional institutional summary"
                className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={uniPublished}
                onChange={(e) => setUniPublished(e.target.checked)}
                className="rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
              Published (visible to students)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingUniId ? 'Update University' : 'Add University'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#EBE6DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE6DF] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Registered Universities ({catalog.universities.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveStep('courses')}
                className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
              >
                Next: Degree Courses →
              </button>
            </div>
            <div className="divide-y divide-[#EBE6DF] max-h-[640px] overflow-y-auto">
              {catalog.universities.length === 0 ? (
                <p className="p-8 text-sm text-[#57534E] text-center">
                  No universities added yet.
                </p>
              ) : (
                catalog.universities.map((uni) => (
                  <div
                    key={uni.id}
                    className="px-6 py-4 flex items-start justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#57534E] mb-0.5">
                        <span className="font-mono-tabular font-medium text-[#1C1917]">
                          {uni.shortCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{uni.type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{uni.city}</span>
                      </div>
                      <p className="text-sm font-medium text-[#1C1917]">{uni.name}</p>
                      {uni.faculties.length > 0 && (
                        <p className="text-xs text-[#57534E] mt-1">
                          {uni.faculties.length} faculties: {uni.faculties.join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editUniversity(uni)}
                        aria-label={`Edit ${uni.name}`}
                        className="p-2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteUniversity(uni)}
                        aria-label={`Delete ${uni.name}`}
                        className="p-2 text-[#57534E] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 04: DEGREE COURSES & ELIGIBILITY PATHWAYS */}
      {activeStep === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveCourse}
            className="lg:col-span-7 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#1C1917]">
                {editingCourseId ? 'Edit Degree Course' : 'Add Degree Course & Subject Rules'}
              </h2>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={resetCourseForm}
                  className="text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  University *
                </label>
                <select
                  required
                  value={courseUniId || catalog.universities[0]?.id || ''}
                  onChange={(e) => setCourseUniId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                >
                  {catalog.universities.length === 0 ? (
                    <option value="">Add a university in Step 03 first</option>
                  ) : (
                    catalog.universities.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.shortCode} — {u.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Faculty / School
                </label>
                <input
                  type="text"
                  list="university-faculties-list"
                  value={courseFaculty}
                  onChange={(e) => setCourseFaculty(e.target.value)}
                  placeholder="e.g. Faculty of Engineering"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
                <datalist id="university-faculties-list">
                  {(selectedCourseUniversity?.faculties ?? []).map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Degree Program Name *
                </label>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. B.Sc. in Computer Science"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Course Code *
                </label>
                <input
                  type="text"
                  required
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="e.g. 012"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {!editingCourseId && (
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={courseIdInput}
                  onChange={(e) => setCourseIdInput(e.target.value)}
                  placeholder={slugifyId(
                    `${courseUniId || 'uni'}-${courseName || 'course'}`
                  )}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-2">
                Allowed A/L Streams
              </label>
              <div className="flex flex-wrap gap-2">
                {catalog.streams.map((st) => {
                  const active = courseStreamIds.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setCourseStreamIds((prev) =>
                          active ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                        )
                      }
                      className={`px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Pathway 3-Basket Subject Rule Builder */}
            <div className="border-t border-[#EBE6DF] pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#1C1917]">
                    3-Basket Eligibility Pathways ({coursePathways.length}/
                    {FIELD_LIMITS.coursePathwaysMax})
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Assign subjects from all 3 Baskets (any number of subjects per Basket).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={coursePathways.length >= FIELD_LIMITS.coursePathwaysMax}
                  onClick={() =>
                    setCoursePathways((prev) =>
                      prev.length >= FIELD_LIMITS.coursePathwaysMax
                        ? prev
                        : [
                            ...prev,
                            {
                              label: `Pathway ${prev.length + 1}`,
                              streamIds: courseStreamIds,
                              basket1SubjectIds: [],
                              basket2SubjectIds: [],
                              basket3SubjectIds: [],
                            },
                          ]
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#FBF9F5] border border-[#D6CEBE] rounded-lg hover:bg-[#F4F0E8] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Pathway
                </button>
              </div>

              {/* Quick filter across all 3 basket pickers */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pathwaySubjectSearch}
                  onChange={(e) => setPathwaySubjectSearch(e.target.value)}
                  placeholder="Type subject name or code to filter subjects inside all 3 Baskets…"
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
                {pathwaySubjectSearch && (
                  <button
                    type="button"
                    onClick={() => setPathwaySubjectSearch('')}
                    aria-label="Clear pathway subject filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {coursePathways.map((pathway, pIdx) => {
                const combos = generateValidCombinationsPreview(pathway, subjectById, 6);
                const totalCombos = countTotalBasketCombinations(
                  pathway,
                  allCatalogSubjectIds
                );
                const subFilter = pathwaySubjectSearch.trim().toLowerCase();

                return (
                  <div
                    key={pIdx}
                    className="bg-[#FBF9F5] border border-[#EBE6DF] rounded-xl p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="text"
                        value={pathway.label}
                        onChange={(e) => updatePathway(pIdx, { label: e.target.value })}
                        placeholder="Pathway label (e.g. Physical Science Core)"
                        className="flex-1 px-3 py-1.5 text-sm bg-white border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                      />
                      {coursePathways.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCoursePathways((prev) =>
                              prev.filter((_, i) => i !== pIdx)
                            )
                          }
                          className="text-xs text-[#991B1B] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {/* 3 Basket Subject Pickers */}
                    <div className="space-y-3">
                      {SUBJECT_BASKETS.map((b) => {
                        const poolIds = getPathwayBasketPool(pathway, b.id);
                        const isAllMode = isAllSubjectsPool(poolIds);
                        const basketSubjects = subjectsByBasket[b.id].filter(
                          (s) =>
                            !subFilter ||
                            s.name.toLowerCase().includes(subFilter) ||
                            s.code.toLowerCase().includes(subFilter)
                        );
                        const isEmpty = !isAllMode && poolIds.length === 0;

                        return (
                          <div
                            key={b.id}
                            className={`bg-white border rounded-lg p-3 space-y-2.5 ${
                              isEmpty ? 'border-[#FDE68A]' : 'border-[#EBE6DF]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs">
                                <span className="font-semibold text-[#1C1917]">
                                  {b.label} Subjects
                                </span>{' '}
                                <span
                                  className={`font-mono-tabular ${
                                    isEmpty ? 'text-[#B45309]' : 'text-[#14532D]'
                                  }`}
                                >
                                  {isAllMode
                                    ? '(All Subjects · Existing & Future)'
                                    : `(${poolIds.length} selected · Required ≥ 1)`}
                                </span>
                              </div>
                              {!isAllMode && (
                                <div className="flex items-center gap-2 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPathwayBasketList(
                                        pIdx,
                                        b.id,
                                        subjectsByBasket[b.id].map((s) => s.id)
                                      )
                                    }
                                    className="text-[#1E3A8A] hover:underline cursor-pointer"
                                  >
                                    Select All
                                  </button>
                                  {poolIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setPathwayBasketList(pIdx, b.id, [])}
                                      className="text-[#57534E] hover:underline cursor-pointer"
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Radio Selector: Specific Subjects vs All Subjects (Existing & Future) */}
                            <div
                              role="radiogroup"
                              aria-label={`${b.label} subject mode`}
                              className="flex flex-wrap items-center gap-4 text-xs pt-0.5"
                            >
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#1C1917]">
                                <input
                                  type="radio"
                                  name={`pathway-${pIdx}-${b.id}-mode`}
                                  checked={!isAllMode}
                                  onChange={() =>
                                    setPathwayBasketAllMode(pIdx, b.id, false)
                                  }
                                  className="text-[#1E3A8A] border-[#D6CEBE] focus:ring-[#1E3A8A]"
                                />
                                <span>Specific Subjects</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#1C1917]">
                                <input
                                  type="radio"
                                  name={`pathway-${pIdx}-${b.id}-mode`}
                                  checked={isAllMode}
                                  onChange={() =>
                                    setPathwayBasketAllMode(pIdx, b.id, true)
                                  }
                                  className="text-[#1E3A8A] border-[#D6CEBE] focus:ring-[#1E3A8A]"
                                />
                                <span>
                                  All Subjects (Auto-include existing &amp; future)
                                </span>
                              </label>
                            </div>

                            {isAllMode ? (
                              <div className="rounded-md bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2 text-xs text-[#14532D] leading-relaxed">
                                All A/L subjects enabled for {b.label}. All{' '}
                                <span className="font-mono-tabular font-medium">
                                  {catalog.subjects.length}
                                </span>{' '}
                                existing subjects and any new subjects added in the future will automatically match this basket.
                              </div>
                            ) : basketSubjects.length === 0 ? (
                              <p className="text-xs text-[#78716C] py-1">
                                {subjectsByBasket[b.id].length === 0
                                  ? `No subjects assigned to ${b.label} yet. Assign subjects in Step 02 or switch to All Subjects.`
                                  : `No ${b.label} subjects match "${pathwaySubjectSearch}".`}
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                {basketSubjects.map((sub) => {
                                  const selected = poolIds.includes(sub.id);
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() =>
                                        togglePathwayBasketSubject(pIdx, b.id, sub.id)
                                      }
                                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                                        selected
                                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                                          : 'bg-[#FBF9F5] text-[#1C1917] border-[#EBE6DF] hover:border-[#D6CEBE]'
                                      }`}
                                    >
                                      {sub.name}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Live Combination Preview */}
                    <div className="pt-2 border-t border-[#EBE6DF] text-xs text-[#57534E]">
                      <span className="font-medium text-[#1C1917]">
                        Live Combination Preview
                        {totalCombos > 0 ? ` (${totalCombos} valid combinations)` : ''}:{' '}
                      </span>
                      {combos.length > 0
                        ? combos.join('  |  ')
                        : 'Select at least 1 subject (or All Subjects) for Basket 1, Basket 2, and Basket 3 above.'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Optional Stage 2 Profile Fields */}
            <details className="border-t border-[#EBE6DF] pt-4">
              <summary className="text-xs font-medium text-[#57534E] cursor-pointer hover:text-[#1C1917]">
                Optional Course Profile Details (Stage 2 Ready: Duration, Medium, Overview)
              </summary>
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1">
                      Duration (Years)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={courseDuration}
                      onChange={(e) => setCourseDuration(e.target.value)}
                      placeholder="e.g. 4"
                      className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1">
                      Medium of Instruction
                    </label>
                    <input
                      type="text"
                      value={courseMedium}
                      onChange={(e) => setCourseMedium(e.target.value)}
                      placeholder="e.g. English"
                      className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Course Overview
                  </label>
                  <textarea
                    rows={3}
                    value={courseOverview}
                    onChange={(e) => setCourseOverview(e.target.value)}
                    placeholder="Optional academic overview for Stage 2 course profile cards"
                    className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg"
                  />
                </div>
              </div>
            </details>

            <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                checked={coursePublished}
                onChange={(e) => setCoursePublished(e.target.checked)}
                className="rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
              Published (visible to students)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : editingCourseId ? 'Update Degree Course' : 'Add Degree Course'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-[#EBE6DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBE6DF] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  Degree Courses ({filteredAdminCourses.length} / {catalog.courses.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveStep('import')}
                  className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  Bulk Import →
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={adminCourseSearch}
                  onFocus={() => setAdminCourseSuggestionsOpen(true)}
                  onBlur={() =>
                    setTimeout(() => setAdminCourseSuggestionsOpen(false), 150)
                  }
                  onChange={(e) => {
                    setAdminCourseSearch(e.target.value);
                    setAdminCourseSuggestionsOpen(true);
                  }}
                  placeholder="Type course name or code for suggestions…"
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg focus:outline-none focus:border-[#1E3A8A]"
                />
                {adminCourseSearch && (
                  <button
                    type="button"
                    onClick={() => setAdminCourseSearch('')}
                    aria-label="Clear course search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                {adminCourseSuggestionsOpen && adminCourseSuggestions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-48 overflow-y-auto divide-y divide-[#EBE6DF]">
                    {adminCourseSuggestions.map((course) => {
                      const uni = universityById.get(course.universityId);
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            editCourse(course);
                            setAdminCourseSearch(course.name);
                            setAdminCourseSuggestionsOpen(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-[#FBF9F5] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-medium text-[#1C1917] truncate">
                            {course.name}
                          </span>
                          <span className="text-[#57534E] font-mono-tabular shrink-0">
                            {uni?.shortCode ?? course.universityId} · {course.courseCode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="divide-y divide-[#EBE6DF] max-h-[700px] overflow-y-auto">
              {filteredAdminCourses.length === 0 ? (
                <p className="p-8 text-sm text-[#57534E] text-center">
                  No degree courses match this search.
                </p>
              ) : (
                filteredAdminCourses.map((course) => {
                  const uni = universityById.get(course.universityId);
                  return (
                    <div
                      key={course.id}
                      className="px-6 py-4 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-0.5">
                          <span className="font-mono-tabular font-medium text-[#1C1917]">
                            {uni?.shortCode ?? course.universityId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            Code {course.courseCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {course.pathways.length} pathway
                            {course.pathways.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#1C1917]">
                          {course.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => editCourse(course)}
                          aria-label={`Edit ${course.name}`}
                          className="p-2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCourse(course)}
                          aria-label={`Delete ${course.name}`}
                          className="p-2 text-[#57534E] hover:text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 05: BULK IMPORT / EXPORT */}
      {activeStep === 'import' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-medium text-[#1C1917]">
                  Batch JSON Import
                </h2>
                <p className="text-xs text-[#57534E] mt-0.5">
                  Paste structured JSON or upload a `.json` file containing streams, subjects, universities, and courses.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setJsonInput(JSON.stringify(SRI_LANKA_STARTER_TEMPLATE, null, 2))
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917] rounded-lg hover:bg-[#F4F0E8] cursor-pointer"
                >
                  Load Sri Lankan A/L Starter Template
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917] rounded-lg hover:bg-[#F4F0E8] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={16}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='{ "streams": [...], "subjects": [...], "universities": [...], "courses": [...] }'
              className="w-full p-4 text-xs font-mono-tabular bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
            />

            {parsedJsonPreview && (
              <div
                className={`px-4 py-3 rounded-lg border text-xs ${
                  parsedJsonPreview.valid
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {parsedJsonPreview.valid && parsedJsonPreview.counts ? (
                  <span>
                    Ready to import: {parsedJsonPreview.counts.streams} streams ·{' '}
                    {parsedJsonPreview.counts.subjects} subjects ·{' '}
                    {parsedJsonPreview.counts.universities} universities ·{' '}
                    {parsedJsonPreview.counts.courses} courses
                  </span>
                ) : (
                  <span>Validation issue: {parsedJsonPreview.error}</span>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={busy || !parsedJsonPreview?.valid}
                onClick={handleBulkImport}
                className="px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Importing…' : 'Commit JSON Batch to Firestore'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-medium text-[#1C1917]">
              Backup & Export
            </h3>
            <p className="text-xs text-[#57534E] leading-relaxed">
              Export your live catalog at any time as a clean JSON file to back up your entries or share schema templates.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917] rounded-lg hover:bg-[#F4F0E8] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Catalog JSON
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#FBF9F5] border border-[#D6CEBE] text-[#1C1917] rounded-lg hover:bg-[#F4F0E8] cursor-pointer"
              >
                {copiedExport ? (
                  <>
                    <Check className="w-4 h-4 text-[#14532D]" />
                    Copied JSON
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy JSON to Clipboard
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
