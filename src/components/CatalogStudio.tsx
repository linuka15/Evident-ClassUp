import React, { useMemo, useRef, useState } from 'react';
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
  buildCompactPublishedSnapshotData,
  getCurrentSnapshotVersion,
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
  buildCourseCloneDraft,
  buildSubjectConflictMap,
  countTotalBasketCombinations,
  generateValidCombinationsPreview,
  getPathwayBasketPool,
  getSymmetricSubjectConflictIds,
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
  SubjectExclusionGroup,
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
  const [subjectConflictIds, setSubjectConflictIds] = useState<string[]>([]);
  const [subjectConflictSearch, setSubjectConflictSearch] = useState('');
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
  const [courseExclusionGroups, setCourseExclusionGroups] = useState<SubjectExclusionGroup[]>(
    []
  );
  const [exclusionSubjectSearch, setExclusionSubjectSearch] = useState('');
  const [savedBasketDrafts, setSavedBasketDrafts] = useState<Record<string, string[]>>({});
  const [clonedFromLabel, setClonedFromLabel] = useState<string | null>(null);
  const [keepCourseDraftAfterSave, setKeepCourseDraftAfterSave] = useState(false);
  const courseFormRef = useRef<HTMLFormElement | null>(null);
  const courseCodeInputRef = useRef<HTMLInputElement | null>(null);

  // --- Step 5: Bulk Import/Export state ---
  const [jsonInput, setJsonInput] = useState('');
  const [copiedExport, setCopiedExport] = useState(false);

  const subjectById = useMemo(() => {
    const map = new Map<string, ALSubject>();
    catalog.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [catalog.subjects]);

  const subjectConflictMap = useMemo(
    () => buildSubjectConflictMap(catalog.subjects),
    [catalog.subjects]
  );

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

  const availableExclusionPresets = useMemo<SubjectExclusionGroup[]>(() => {
    const presetDefs: { label: string; pairMatchers: [string[], string[]] }[] = [
      {
        label: 'Buddhism / Buddhist Civilization',
        pairMatchers: [
          ['buddhism'],
          ['buddhist civilization', 'buddhist-civilization', 'buddhist_civilization'],
        ],
      },
      {
        label: 'Christianity / Christian Civilization',
        pairMatchers: [
          ['christianity'],
          ['christian civilization', 'christian-civilization', 'christian_civilization'],
        ],
      },
      {
        label: 'Islam / Islamic Civilization',
        pairMatchers: [
          ['islam'],
          ['islamic civilization', 'islamic-civilization', 'islamic_civilization'],
        ],
      },
      {
        label: 'Hinduism / Hindu Civilization',
        pairMatchers: [
          ['hinduism'],
          ['hindu civilization', 'hindu-civilization', 'hindu_civilization'],
        ],
      },
      {
        label: 'Mathematics / Combined Mathematics',
        pairMatchers: [
          ['mathematics'],
          ['combined mathematics', 'combined-mathematics', 'combined-maths'],
        ],
      },
    ];

    const findMatch = (keys: string[]) =>
      catalog.subjects.find((s) => {
        const nameLower = s.name.trim().toLowerCase();
        const idLower = s.id.trim().toLowerCase();
        return keys.includes(nameLower) || keys.includes(idLower);
      });

    const out: SubjectExclusionGroup[] = [];
    for (const def of presetDefs) {
      const first = findMatch(def.pairMatchers[0]);
      const second = findMatch(def.pairMatchers[1]);
      if (first && second && first.id !== second.id) {
        out.push({
          label: def.label,
          subjectIds: [first.id, second.id],
        });
      }
    }
    return out;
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
      await refreshCatalog({ broadcast: true });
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
      await refreshCatalog({ broadcast: true });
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
    setSubjectConflictIds([]);
    setSubjectConflictSearch('');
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

  const toggleSubjectConflict = (targetId: string) => {
    if (!subjectConflictIds.includes(targetId) && subjectConflictIds.length >= FIELD_LIMITS.subjectConflictsMax) {
      setNotice({
        type: 'error',
        text: `Maximum ${FIELD_LIMITS.subjectConflictsMax} conflicting subjects allowed per subject.`,
      });
      return;
    }
    setSubjectConflictIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId]
    );
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      const id = editingSubjectId ?? (subjectIdInput.trim() || slugifyId(subjectName));
      const cleanConflicts = subjectConflictIds.filter((cId) => cId !== id);
      await saveSubject(
        {
          id,
          name: subjectName,
          code: subjectCode,
          baskets: subjectBaskets,
          streamIds: subjectStreamIds,
          ...(cleanConflicts.length > 0 ? { cannotCombineWithIds: cleanConflicts } : {}),
          isCommon: subjectCommon,
          isPublished: subjectPublished,
        },
        uid,
        !editingSubjectId,
        catalog.subjects
      );
      await refreshCatalog({ broadcast: true });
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
    setSubjectConflictIds(
      getSymmetricSubjectConflictIds(sub.id, subjectConflictMap).filter((cId) => cId !== sub.id)
    );
    setSubjectConflictSearch('');
    setSubjectCommon(sub.isCommon);
    setSubjectPublished(sub.isPublished);
  };

  const deleteSubject = async (sub: ALSubject) => {
    setNotice(null);
    setBusy(true);
    try {
      const uid = requireAdmin();
      await removeSubject(sub.id, catalog.subjects, uid);
      await refreshCatalog({ broadcast: true });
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
      await refreshCatalog({ broadcast: true });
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
      await refreshCatalog({ broadcast: true });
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
    setExclusionSubjectSearch('');
    setSavedBasketDrafts({});
    setClonedFromLabel(null);
    setCoursePathways([
      {
        label: 'Primary 3-Basket Pathway',
        streamIds: [],
        basket1SubjectIds: [],
        basket2SubjectIds: [],
        basket3SubjectIds: [],
      },
    ]);
    setCourseExclusionGroups([]);
  };

  const applyCourseCloneDraft = (
    source: DegreeCourse,
    existingCoursesOverride?: DegreeCourse[]
  ) => {
    const draft = buildCourseCloneDraft(
      source,
      catalog.universities,
      existingCoursesOverride ?? catalog.courses,
      subjectById
    );
    setEditingCourseId(null);
    setCourseIdInput('');
    setCourseName(draft.name);
    setCourseCode(draft.courseCode);
    setCourseUniId(draft.universityId);
    setCourseFaculty(draft.facultyName);
    setCourseStreamIds(draft.allowedStreamIds);
    setCourseDuration(draft.durationYears);
    setCourseMedium(draft.medium);
    setCourseOverview(draft.overview);
    setCoursePublished(draft.isPublished);
    setPathwaySubjectSearch('');
    setExclusionSubjectSearch('');
    setSavedBasketDrafts({});
    setCoursePathways(draft.pathways);
    setCourseExclusionGroups(draft.excludedSubjectGroups);
  };

  const cloneCourse = (course: DegreeCourse) => {
    const uni = universityById.get(course.universityId);
    const sourceTag = `${course.name} (${uni?.shortCode ?? course.universityId} · ${course.courseCode})`;
    applyCourseCloneDraft(course);
    setClonedFromLabel(sourceTag);
    showSuccess(
      `Copied "${course.name}" details into a new course draft. Choose the new University, enter the Course Code, and save.`
    );
    courseFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => courseCodeInputRef.current?.focus(), 120);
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

    const existingList = (coursePathways[pathwayIdx]?.[key] ?? []).filter(
      (id) => id !== ALL_SUBJECTS_WILDCARD
    );
    if (
      !existingList.includes(subjectId) &&
      existingList.length >= FIELD_LIMITS.pathwayBasketMax
    ) {
      setNotice({
        type: 'error',
        text: `Maximum ${FIELD_LIMITS.pathwayBasketMax} specific subjects allowed per Basket. Switch to "All Subjects (Auto-include existing & future)" to include all subjects automatically.`,
      });
      return;
    }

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
    if (ids.length > FIELD_LIMITS.pathwayBasketMax) {
      setNotice({
        type: 'error',
        text: `Selected the first ${FIELD_LIMITS.pathwayBasketMax} subjects (per-basket maximum). Switch to "All Subjects (Auto-include existing & future)" to include all ${ids.length} subjects automatically.`,
      });
    }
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

  const toggleExclusionGroupSubject = (groupIdx: number, subjectId: string) => {
    const existingIds = courseExclusionGroups[groupIdx]?.subjectIds ?? [];
    if (
      !existingIds.includes(subjectId) &&
      existingIds.length >= FIELD_LIMITS.exclusionGroupSubjectsMax
    ) {
      setNotice({
        type: 'error',
        text: `Maximum ${FIELD_LIMITS.exclusionGroupSubjectsMax} subjects allowed per mutually exclusive group.`,
      });
      return;
    }
    setCourseExclusionGroups((prev) =>
      prev.map((g, i) => {
        if (i !== groupIdx) return g;
        const exists = g.subjectIds.includes(subjectId);
        return {
          ...g,
          subjectIds: exists
            ? g.subjectIds.filter((id) => id !== subjectId)
            : [...g.subjectIds, subjectId],
        };
      })
    );
  };

  const addExclusionPreset = (preset: SubjectExclusionGroup) => {
    setCourseExclusionGroups((prev) => {
      if (prev.length >= FIELD_LIMITS.courseExclusionGroupsMax) return prev;
      const targetKey = [...preset.subjectIds].sort().join('|');
      const alreadyExists = prev.some(
        (g) => [...g.subjectIds].sort().join('|') === targetKey
      );
      if (alreadyExists) return prev;
      return [
        ...prev,
        { label: preset.label, subjectIds: [...preset.subjectIds] },
      ];
    });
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
      for (let i = 0; i < courseExclusionGroups.length; i++) {
        const g = courseExclusionGroups[i];
        if (g.subjectIds.length < 2) {
          throw new Error(
            `Mutually exclusive group ${i + 1} ("${
              g.label.trim() || `Exclusion Group ${i + 1}`
            }") must select at least 2 subjects, or remove the empty group.`
          );
        }
      }

      const id =
        editingCourseId ??
        (courseIdInput.trim() || slugifyId(`${targetUniId}-${courseName}`));

      const parsedDuration = courseDuration ? Number(courseDuration) : undefined;

      const normalizedExclusions: SubjectExclusionGroup[] = courseExclusionGroups.map(
        (g, idx) => ({
          label: g.label.trim() || `Exclusion Group ${idx + 1}`,
          subjectIds: [...g.subjectIds],
        })
      );

      const courseToSave: Omit<DegreeCourse, 'createdAt' | 'updatedAt' | 'createdBy'> = {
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
        ...(normalizedExclusions.length > 0
          ? { excludedSubjectGroups: normalizedExclusions }
          : {}),
        durationYears:
          parsedDuration && Number.isFinite(parsedDuration) ? parsedDuration : undefined,
        medium: courseMedium,
        overview: courseOverview,
        isPublished: coursePublished,
      };

      await saveCourse(courseToSave, uid, !editingCourseId);
      await refreshCatalog({ broadcast: true });
      if (!editingCourseId && keepCourseDraftAfterSave) {
        const savedUni = universityById.get(targetUniId);
        applyCourseCloneDraft(courseToSave, [...catalog.courses, courseToSave]);
        setClonedFromLabel(
          `${courseToSave.name} (${savedUni?.shortCode ?? targetUniId} · ${courseToSave.courseCode})`
        );
        showSuccess(
          'Degree course added. Details kept—select the next University, enter the new Course Code, and save.'
        );
        setTimeout(() => courseCodeInputRef.current?.focus(), 80);
      } else {
        showSuccess(editingCourseId ? 'Degree course updated.' : 'Degree course added.');
        resetCourseForm();
      }
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const editCourse = (course: DegreeCourse) => {
    setEditingCourseId(course.id);
    setClonedFromLabel(null);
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
    setExclusionSubjectSearch('');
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
    setCourseExclusionGroups(
      (course.excludedSubjectGroups ?? []).map((g) => ({
        label: g.label,
        subjectIds: [...g.subjectIds],
      }))
    );
  };

  const deleteCourse = async (course: DegreeCourse) => {
    setNotice(null);
    setBusy(true);
    try {
      requireAdmin();
      await removeCourse(course.id);
      await refreshCatalog({ broadcast: true });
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
      subjects: catalog.subjects.map(({ id, name, code, baskets, streamIds, isCommon, isPublished }) => {
        const symmetricConflicts = getSymmetricSubjectConflictIds(id, subjectConflictMap);
        return {
          id,
          name,
          code,
          baskets,
          streamIds,
          ...(symmetricConflicts.length > 0 ? { cannotCombineWithIds: symmetricConflicts } : {}),
          isCommon,
          isPublished,
        };
      }),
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
          excludedSubjectGroups,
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
          ...(excludedSubjectGroups && excludedSubjectGroups.length > 0
            ? { excludedSubjectGroups }
            : {}),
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
      await refreshCatalog({ broadcast: true });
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

  const handleDownloadStaticSnapshot = async () => {
    const version = await getCurrentSnapshotVersion();
    const compact = buildCompactPublishedSnapshotData(catalog);
    const payload = { version, ...compact };
    const blob = new Blob([JSON.stringify(payload)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalog-snapshot.json';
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
      <div className="border-b border-[#243044] pb-6 mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#94A3B8] mb-2">
            Step-by-Step Catalog Builder
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F1F5F9]">
            Catalog Studio
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1.5 max-w-2xl">
            Add A/L streams and subjects first, register Sri Lankan universities, then attach degree programs with their valid 3-subject combinations—or import your entire dataset in Step 05.
          </p>
        </div>

        {/* Auth Status */}
        <div className="bg-[#131A26] border border-[#243044] rounded-xl px-4 py-3 flex items-center justify-between gap-4 shrink-0">
          {user && isAdmin ? (
            <div className="text-xs">
              <p className="font-medium text-[#4ADE80]">Curator Access Active</p>
              <p className="text-[#94A3B8]">{user.email}</p>
            </div>
          ) : user && !isAdmin ? (
            <div className="text-xs">
              <p className="font-medium text-[#FBBF24]">Read-Only Session</p>
              <p className="text-[#94A3B8]">
                Signed in as {user.email} (Curator privileges required to publish)
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="text-xs">
                <p className="font-medium text-[#F1F5F9]">Curator Sign-In Required to Save</p>
                <p className="text-[#94A3B8]">Sign in with Google to write to Firestore</p>
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInAsCurator()}
                className="px-3.5 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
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
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-[#131A26] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
              }`}
            >
              <span
                className={`font-mono-tabular ${
                  isActive ? 'text-white/80' : 'text-[#64748B]'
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
              ? 'bg-[#052E16]/70 border-[#166534] text-[#86EFAC]'
              : 'bg-[#450A0A]/60 border-[#991B1B] text-[#FCA5A5]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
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
            className="lg:col-span-5 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#F1F5F9]">
                {editingStreamId ? 'Edit Stream' : 'Add A/L Stream'}
              </h2>
              {editingStreamId && (
                <button
                  type="button"
                  onClick={resetStreamForm}
                  className="text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Stream Name *
              </label>
              <input
                type="text"
                required
                value={streamName}
                onChange={(e) => setStreamName(e.target.value)}
                placeholder="e.g. Physical Science"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  value={streamCode}
                  onChange={(e) => setStreamCode(e.target.value)}
                  placeholder="e.g. PHY"
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  value={streamOrder}
                  onChange={(e) => setStreamOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            </div>

            {!editingStreamId && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={streamIdInput}
                  onChange={(e) => setStreamIdInput(e.target.value)}
                  placeholder={slugifyId(streamName || 'physical-science')}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={streamDesc}
                onChange={(e) => setStreamDesc(e.target.value)}
                placeholder="Brief summary of core subjects in this stream"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={streamPublished}
                onChange={(e) => setStreamPublished(e.target.checked)}
                className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
              />
              Published (visible to students)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {busy ? 'Saving…' : editingStreamId ? 'Update Stream' : 'Add Stream'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#131A26] border border-[#243044] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#243044] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Configured Streams ({catalog.streams.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveStep('subjects')}
                className="text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
              >
                Next: A/L Subjects →
              </button>
            </div>
            <div className="divide-y divide-[#243044]">
              {catalog.streams.length === 0 ? (
                <p className="p-8 text-sm text-[#94A3B8] text-center">
                  No streams added yet. Create your first A/L stream on the left or use Step 05 Bulk Import.
                </p>
              ) : (
                catalog.streams.map((st) => (
                  <div
                    key={st.id}
                    className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#192233]/50 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8] mb-0.5">
                        <span className="font-mono-tabular font-medium text-[#F1F5F9]">
                          {st.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">id: {st.id}</span>
                        {!st.isPublished && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FBBF24]">Draft</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm font-medium text-[#F1F5F9]">{st.name}</p>
                      {st.description && (
                        <p className="text-xs text-[#94A3B8] mt-0.5">{st.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editStream(st)}
                        aria-label={`Edit ${st.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStream(st)}
                        aria-label={`Delete ${st.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F87171] cursor-pointer"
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
            className="lg:col-span-5 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#F1F5F9]">
                {editingSubjectId ? 'Edit A/L Subject' : 'Add A/L Subject'}
              </h2>
              {editingSubjectId && (
                <button
                  type="button"
                  onClick={resetSubjectForm}
                  className="text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Subject Name *
              </label>
              <input
                type="text"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="e.g. Combined Mathematics"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Subject Code *
                </label>
                <input
                  type="text"
                  required
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="e.g. 01"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
              {!editingSubjectId && (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Document ID
                  </label>
                  <input
                    type="text"
                    value={subjectIdInput}
                    onChange={(e) => setSubjectIdInput(e.target.value)}
                    placeholder={slugifyId(subjectName || 'combined-mathematics')}
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                  />
                </div>
              )}
            </div>

            {/* Multi-Basket Selector (1 to 3 baskets) */}
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Assigned Baskets * (1 or more)
              </label>
              <p className="text-[11px] text-[#94A3B8] mb-2">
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
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#0F1520] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {b.label} {selected ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-2">
                Belongs to Streams
              </label>
              {catalog.streams.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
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
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-[#0F1520] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cannot Combine With (Subject-Level Mutual Exclusions) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  Cannot combine with (Optional)
                </label>
                <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                  {subjectConflictIds.length}/{FIELD_LIMITS.subjectConflictsMax} selected
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] mb-2">
                Select subjects that cannot be taken together with this subject across baskets (e.g. Buddhism ↔ Buddhist Civilization). Syncs automatically on both subjects.
              </p>

              {subjectConflictIds.length > 0 && (
                <p className="text-[11px] text-[#94A3B8] mb-2">
                  Conflicts with:{' '}
                  <span className="font-medium text-[#FBBF24]">
                    {subjectConflictIds
                      .map((cId) => subjectById.get(cId)?.name ?? cId)
                      .join(' · ')}
                  </span>
                </p>
              )}

              {catalog.subjects.filter((s) => s.id !== editingSubjectId).length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Add more subjects first to link conflicting pairs.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={subjectConflictSearch}
                      onChange={(e) => setSubjectConflictSearch(e.target.value)}
                      placeholder="Filter subjects to mark as conflicting…"
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                    />
                    {subjectConflictSearch && (
                      <button
                        type="button"
                        onClick={() => setSubjectConflictSearch('')}
                        aria-label="Clear conflicting subject filter"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto bg-[#0F1520] border border-[#243044] rounded-lg p-2.5">
                    {catalog.subjects
                      .filter((s) => {
                        if (s.id === editingSubjectId) return false;
                        const term = subjectConflictSearch.trim().toLowerCase();
                        if (!term) return true;
                        return (
                          s.name.toLowerCase().includes(term) ||
                          s.code.toLowerCase().includes(term) ||
                          subjectConflictIds.includes(s.id)
                        );
                      })
                      .map((otherSub) => {
                        const checked = subjectConflictIds.includes(otherSub.id);
                        return (
                          <button
                            key={otherSub.id}
                            type="button"
                            onClick={() => toggleSubjectConflict(otherSub.id)}
                            className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-[#131A26] text-[#CBD5E1] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                            }`}
                          >
                            {otherSub.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjectCommon}
                  onChange={(e) => setSubjectCommon(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
                />
                Cross-stream / common subject (e.g. ICT)
              </label>
              <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjectPublished}
                  onChange={(e) => setSubjectPublished(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
                />
                Published (visible to students)
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {busy ? 'Saving…' : editingSubjectId ? 'Update Subject' : 'Add Subject'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#131A26] border border-[#243044] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#243044] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">
                  Configured Subjects ({filteredAdminSubjects.length} / {catalog.subjects.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveStep('universities')}
                  className="text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Next: Universities →
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                  />
                  {adminSubjectSearch && (
                    <button
                      type="button"
                      onClick={() => setAdminSubjectSearch('')}
                      aria-label="Clear subject filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  {adminSubjectSuggestionsOpen && adminSubjectSuggestions.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-[#161F30] border border-[#334155] rounded-lg shadow-xl max-h-48 overflow-y-auto divide-y divide-[#243044]">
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
                          className="w-full px-3 py-2 text-left text-xs hover:bg-[#1E293B] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-[#F1F5F9]">{sub.name}</span>
                          <span className="text-[#94A3B8] font-mono-tabular">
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
                    className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                      adminSubjectBasketFilter === 'all'
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-[#0F1520] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                    }`}
                  >
                    All
                  </button>
                  {SUBJECT_BASKETS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setAdminSubjectBasketFilter(b.id)}
                      className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                        adminSubjectBasketFilter === b.id
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#0F1520] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {b.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="divide-y divide-[#243044] max-h-[600px] overflow-y-auto">
              {filteredAdminSubjects.length === 0 ? (
                <p className="p-8 text-sm text-[#94A3B8] text-center">
                  No A/L subjects match this filter.
                </p>
              ) : (
                filteredAdminSubjects.map((sub) => {
                  const symmetricConflictIds = getSymmetricSubjectConflictIds(
                    sub.id,
                    subjectConflictMap
                  );
                  return (
                    <div
                      key={sub.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#192233]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                          <span className="font-mono-tabular font-medium text-[#F1F5F9]">
                            {sub.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#60A5FA]">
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
                        <p className="text-sm font-medium text-[#F1F5F9]">{sub.name}</p>
                        {symmetricConflictIds.length > 0 && (
                          <p className="text-xs text-[#FBBF24] mt-0.5">
                            Cannot combine with:{' '}
                            {symmetricConflictIds
                              .map((cId) => subjectById.get(cId)?.name ?? cId)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editSubject(sub)}
                        aria-label={`Edit ${sub.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSubject(sub)}
                        aria-label={`Delete ${sub.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F87171] cursor-pointer"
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

      {/* STEP 03: UNIVERSITIES */}
      {activeStep === 'universities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveUniversity}
            className="lg:col-span-5 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#F1F5F9]">
                {editingUniId ? 'Edit University' : 'Add University'}
              </h2>
              {editingUniId && (
                <button
                  type="button"
                  onClick={resetUniForm}
                  className="text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                University Name *
              </label>
              <input
                type="text"
                required
                value={uniName}
                onChange={(e) => setUniName(e.target.value)}
                placeholder="e.g. University of Peradeniya"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  value={uniCode}
                  onChange={(e) => setUniCode(e.target.value)}
                  placeholder="e.g. UOP"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Institution Type *
                </label>
                <select
                  value={uniType}
                  onChange={(e) => setUniType(e.target.value as UniversityType)}
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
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
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={uniCity}
                  onChange={(e) => setUniCity(e.target.value)}
                  placeholder="e.g. Kandy"
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Province
                </label>
                <input
                  type="text"
                  value={uniProvince}
                  onChange={(e) => setUniProvince(e.target.value)}
                  placeholder="e.g. Central Province"
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            </div>

            {!editingUniId && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={uniIdInput}
                  onChange={(e) => setUniIdInput(e.target.value)}
                  placeholder={slugifyId(uniCode || uniName || 'uop')}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Faculties (one per line or comma-separated)
              </label>
              <textarea
                rows={3}
                value={uniFacultiesText}
                onChange={(e) => setUniFacultiesText(e.target.value)}
                placeholder={'Faculty of Engineering\nFaculty of Medicine\nFaculty of Science'}
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Website URL
              </label>
              <input
                type="url"
                value={uniWebsite}
                onChange={(e) => setUniWebsite(e.target.value)}
                placeholder="https://pdn.ac.lk"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={uniNotes}
                onChange={(e) => setUniNotes(e.target.value)}
                placeholder="Optional institutional summary"
                className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={uniPublished}
                onChange={(e) => setUniPublished(e.target.checked)}
                className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
              />
              Published (visible to students)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {busy ? 'Saving…' : editingUniId ? 'Update University' : 'Add University'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#131A26] border border-[#243044] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#243044] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">
                Registered Universities ({catalog.universities.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveStep('courses')}
                className="text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
              >
                Next: Degree Courses →
              </button>
            </div>
            <div className="divide-y divide-[#243044] max-h-[640px] overflow-y-auto">
              {catalog.universities.length === 0 ? (
                <p className="p-8 text-sm text-[#94A3B8] text-center">
                  No universities added yet.
                </p>
              ) : (
                catalog.universities.map((uni) => (
                  <div
                    key={uni.id}
                    className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-[#192233]/50 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8] mb-0.5">
                        <span className="font-mono-tabular font-medium text-[#F1F5F9]">
                          {uni.shortCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{uni.type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{uni.city}</span>
                      </div>
                      <p className="text-sm font-medium text-[#F1F5F9]">{uni.name}</p>
                      {uni.faculties.length > 0 && (
                        <p className="text-xs text-[#94A3B8] mt-1">
                          {uni.faculties.length} faculties: {uni.faculties.join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => editUniversity(uni)}
                        aria-label={`Edit ${uni.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteUniversity(uni)}
                        aria-label={`Delete ${uni.name}`}
                        className="p-2 text-[#94A3B8] hover:text-[#F87171] cursor-pointer"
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
            ref={courseFormRef}
            onSubmit={handleSaveCourse}
            className="lg:col-span-7 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-medium text-[#F1F5F9]">
                {editingCourseId ? 'Edit Degree Course' : 'Add Degree Course & Subject Rules'}
              </h2>
              {editingCourseId ? (
                <button
                  type="button"
                  onClick={resetCourseForm}
                  className="text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel Edit
                </button>
              ) : (
                clonedFromLabel && (
                  <button
                    type="button"
                    onClick={resetCourseForm}
                    className="text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear Copied Draft
                  </button>
                )
              )}
            </div>

            {!editingCourseId && catalog.courses.length > 0 && (
              <div className="rounded-lg border border-[#243044] bg-[#0F1520] p-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="copy-existing-course-select"
                    className="text-xs font-medium text-[#F1F5F9] shrink-0"
                  >
                    Quick Fill from Existing Degree
                  </label>
                  <select
                    id="copy-existing-course-select"
                    value=""
                    onChange={(e) => {
                      const src = catalog.courses.find((c) => c.id === e.target.value);
                      if (src) cloneCourse(src);
                    }}
                    className="w-full sm:w-auto sm:min-w-[260px] max-w-full px-3 py-1.5 text-xs bg-[#131A26] text-[#F1F5F9] border border-[#2D3B52] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                  >
                    <option value="">Select a degree to copy subjects &amp; details…</option>
                    {catalog.courses.map((c) => {
                      const u = universityById.get(c.universityId);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({u?.shortCode ?? c.universityId} · {c.courseCode})
                        </option>
                      );
                    })}
                  </select>
                </div>
                {clonedFromLabel && (
                  <p className="text-[11px] text-[#4ADE80]">
                    Loaded template from <span className="font-medium">{clonedFromLabel}</span> — change University &amp; Course Code, then save.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  University *
                </label>
                <select
                  required
                  value={courseUniId || catalog.universities[0]?.id || ''}
                  onChange={(e) => setCourseUniId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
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
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Faculty / School
                </label>
                <input
                  type="text"
                  list="university-faculties-list"
                  value={courseFaculty}
                  onChange={(e) => setCourseFaculty(e.target.value)}
                  placeholder="e.g. Faculty of Engineering"
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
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
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Degree Program Name *
                </label>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. B.Sc. in Computer Science"
                  className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Course Code *
                </label>
                <input
                  ref={courseCodeInputRef}
                  type="text"
                  required
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="e.g. 012"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            </div>

            {!editingCourseId && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Document ID (optional, auto-generated)
                </label>
                <input
                  type="text"
                  value={courseIdInput}
                  onChange={(e) => setCourseIdInput(e.target.value)}
                  placeholder={slugifyId(
                    `${courseUniId || 'uni'}-${courseName || 'course'}`
                  )}
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-2">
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
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#0F1520] text-[#94A3B8] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Pathway 3-Basket Subject Rule Builder */}
            <div className="border-t border-[#243044] pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    3-Basket Eligibility Pathways ({coursePathways.length}/
                    {FIELD_LIMITS.coursePathwaysMax})
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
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
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#0F1520] text-[#E2E8F0] border border-[#2D3B52] rounded-lg hover:bg-[#192233] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Pathway
                </button>
              </div>

              {/* Quick filter across all 3 basket pickers */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pathwaySubjectSearch}
                  onChange={(e) => setPathwaySubjectSearch(e.target.value)}
                  placeholder="Type subject name or code to filter subjects inside all 3 Baskets…"
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
                {pathwaySubjectSearch && (
                  <button
                    type="button"
                    onClick={() => setPathwaySubjectSearch('')}
                    aria-label="Clear pathway subject filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {coursePathways.map((pathway, pIdx) => {
                const combos = generateValidCombinationsPreview(
                  pathway,
                  subjectById,
                  6,
                  courseExclusionGroups
                );
                const totalCombos = countTotalBasketCombinations(
                  pathway,
                  allCatalogSubjectIds,
                  courseExclusionGroups,
                  subjectById
                );
                const subFilter = pathwaySubjectSearch.trim().toLowerCase();

                return (
                  <div
                    key={pIdx}
                    className="bg-[#0F1520] border border-[#243044] rounded-xl p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="text"
                        value={pathway.label}
                        onChange={(e) => updatePathway(pIdx, { label: e.target.value })}
                        placeholder="Pathway label (e.g. Physical Science Core)"
                        className="flex-1 px-3 py-1.5 text-sm bg-[#131A26] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                      />
                      {coursePathways.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCoursePathways((prev) =>
                              prev.filter((_, i) => i !== pIdx)
                            )
                          }
                          className="text-xs text-[#F87171] hover:underline cursor-pointer"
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
                            className={`bg-[#131A26] border rounded-lg p-3 space-y-2.5 ${
                              isEmpty ? 'border-[#92400E]' : 'border-[#243044]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs">
                                <span className="font-semibold text-[#F1F5F9]">
                                  {b.label} Subjects
                                </span>{' '}
                                <span
                                  className={`font-mono-tabular ${
                                    isEmpty ? 'text-[#FBBF24]' : 'text-[#4ADE80]'
                                  }`}
                                >
                                  {isAllMode
                                    ? '(All Subjects · Existing & Future)'
                                    : `(${poolIds.length}/${FIELD_LIMITS.pathwayBasketMax} selected · Required ≥ 1)`}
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
                                    className="text-[#60A5FA] hover:underline cursor-pointer"
                                  >
                                    Select All
                                  </button>
                                  {poolIds.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setPathwayBasketList(pIdx, b.id, [])}
                                      className="text-[#94A3B8] hover:underline cursor-pointer"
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
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#E2E8F0]">
                                <input
                                  type="radio"
                                  name={`pathway-${pIdx}-${b.id}-mode`}
                                  checked={!isAllMode}
                                  onChange={() =>
                                    setPathwayBasketAllMode(pIdx, b.id, false)
                                  }
                                  className="text-[#3B82F6] border-[#334155] focus:ring-[#3B82F6]"
                                />
                                <span>Specific Subjects</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#E2E8F0]">
                                <input
                                  type="radio"
                                  name={`pathway-${pIdx}-${b.id}-mode`}
                                  checked={isAllMode}
                                  onChange={() =>
                                    setPathwayBasketAllMode(pIdx, b.id, true)
                                  }
                                  className="text-[#3B82F6] border-[#334155] focus:ring-[#3B82F6]"
                                />
                                <span>
                                  All Subjects (Auto-include existing &amp; future)
                                </span>
                              </label>
                            </div>

                            {isAllMode ? (
                              <div className="rounded-md bg-[#052E16]/70 border border-[#166534] px-3 py-2 text-xs text-[#86EFAC] leading-relaxed">
                                All A/L subjects enabled for {b.label}. All{' '}
                                <span className="font-mono-tabular font-medium">
                                  {catalog.subjects.length}
                                </span>{' '}
                                existing subjects and any new subjects added in the future will automatically match this basket.
                              </div>
                            ) : basketSubjects.length === 0 ? (
                              <p className="text-xs text-[#94A3B8] py-1">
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
                                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                          : 'bg-[#0F1520] text-[#CBD5E1] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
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
                    <div className="pt-2 border-t border-[#243044] text-xs text-[#94A3B8]">
                      <span className="font-medium text-[#F1F5F9]">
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

            {/* Mutually Exclusive Subject Groups (Optional) */}
            <div className="border-t border-[#243044] pt-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    Mutually Exclusive Subject Groups ({courseExclusionGroups.length}/
                    {FIELD_LIMITS.courseExclusionGroupsMax})
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Optional: prevent combining certain subjects across any baskets (at most 1 subject allowed from each group, e.g. Buddhism &amp; Buddhist Civilization).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    courseExclusionGroups.length >= FIELD_LIMITS.courseExclusionGroupsMax
                  }
                  onClick={() =>
                    setCourseExclusionGroups((prev) =>
                      prev.length >= FIELD_LIMITS.courseExclusionGroupsMax
                        ? prev
                        : [
                            ...prev,
                            {
                              label: `Exclusion Group ${prev.length + 1}`,
                              subjectIds: [],
                            },
                          ]
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#0F1520] text-[#E2E8F0] border border-[#2D3B52] rounded-lg hover:bg-[#192233] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Exclusion Group
                </button>
              </div>

              {availableExclusionPresets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#94A3B8] mr-1">
                    Quick presets:
                  </span>
                  {availableExclusionPresets.map((preset) => {
                    const key = [...preset.subjectIds].sort().join('|');
                    const added = courseExclusionGroups.some(
                      (g) => [...g.subjectIds].sort().join('|') === key
                    );
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={
                          added ||
                          courseExclusionGroups.length >=
                            FIELD_LIMITS.courseExclusionGroupsMax
                        }
                        onClick={() => addExclusionPreset(preset)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                          added
                            ? 'bg-[#052E16]/70 text-[#86EFAC] border-[#166534] cursor-default'
                            : 'bg-[#0F1520] text-[#60A5FA] border-[#2D3B52] hover:bg-[#192233] cursor-pointer disabled:opacity-50'
                        }`}
                      >
                        {added ? `✓ ${preset.label}` : `+ ${preset.label}`}
                      </button>
                    );
                  })}
                </div>
              )}

              {courseExclusionGroups.length > 0 && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={exclusionSubjectSearch}
                      onChange={(e) => setExclusionSubjectSearch(e.target.value)}
                      placeholder="Filter subjects inside exclusion groups…"
                      className="w-full pl-8 pr-8 py-1.5 text-xs bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                    />
                    {exclusionSubjectSearch && (
                      <button
                        type="button"
                        onClick={() => setExclusionSubjectSearch('')}
                        aria-label="Clear exclusion subject filter"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {courseExclusionGroups.map((group, gIdx) => {
                    const term = exclusionSubjectSearch.trim().toLowerCase();
                    const filteredSubs = catalog.subjects.filter(
                      (s) =>
                        !term ||
                        s.name.toLowerCase().includes(term) ||
                        s.code.toLowerCase().includes(term) ||
                        group.subjectIds.includes(s.id)
                    );
                    const needsMore = group.subjectIds.length < 2;
                    return (
                      <div
                        key={gIdx}
                        className={`bg-[#0F1520] border rounded-xl p-4 space-y-3 ${
                          needsMore ? 'border-[#92400E]' : 'border-[#243044]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={group.label}
                            maxLength={FIELD_LIMITS.exclusionGroupLabelMax}
                            onChange={(e) =>
                              setCourseExclusionGroups((prev) =>
                                prev.map((item, i) =>
                                  i === gIdx ? { ...item, label: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Rule label (e.g. Buddhism / Buddhist Civilization)"
                            className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-[#131A26] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                          />
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`font-mono-tabular text-[11px] ${
                                needsMore ? 'text-[#FBBF24]' : 'text-[#4ADE80]'
                              }`}
                            >
                              {group.subjectIds.length}/{FIELD_LIMITS.exclusionGroupSubjectsMax}{' '}
                              selected (min 2)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCourseExclusionGroups((prev) =>
                                  prev.filter((_, i) => i !== gIdx)
                                )
                              }
                              className="text-xs text-[#F87171] hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        {group.subjectIds.length > 0 && (
                          <p className="text-[11px] text-[#94A3B8]">
                            Cannot combine:{' '}
                            <span className="font-medium text-[#FBBF24]">
                              {group.subjectIds
                                .map((id) => subjectById.get(id)?.name ?? id)
                                .join(' · ')}
                            </span>
                          </p>
                        )}

                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto bg-[#131A26] border border-[#243044] rounded-lg p-2.5">
                          {filteredSubs.length === 0 ? (
                            <p className="text-xs text-[#94A3B8] py-1">
                              No subjects match "{exclusionSubjectSearch}".
                            </p>
                          ) : (
                            filteredSubs.map((sub) => {
                              const active = group.subjectIds.includes(sub.id);
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => toggleExclusionGroupSubject(gIdx, sub.id)}
                                  className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                      : 'bg-[#0F1520] text-[#CBD5E1] border-[#243044] hover:border-[#334155] hover:text-[#F1F5F9]'
                                  }`}
                                >
                                  {sub.name}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Optional Stage 2 Profile Fields */}
            <details className="border-t border-[#243044] pt-4">
              <summary className="text-xs font-medium text-[#94A3B8] cursor-pointer hover:text-[#F1F5F9]">
                Optional Course Profile Details (Stage 2 Ready: Duration, Medium, Overview)
              </summary>
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                      Duration (Years)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={courseDuration}
                      onChange={(e) => setCourseDuration(e.target.value)}
                      placeholder="e.g. 4"
                      className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                      Medium of Instruction
                    </label>
                    <input
                      type="text"
                      value={courseMedium}
                      onChange={(e) => setCourseMedium(e.target.value)}
                      placeholder="e.g. English"
                      className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Course Overview
                  </label>
                  <textarea
                    rows={3}
                    value={courseOverview}
                    onChange={(e) => setCourseOverview(e.target.value)}
                    placeholder="Optional academic overview for Stage 2 course profile cards"
                    className="w-full px-3 py-2 text-sm bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                  />
                </div>
              </div>
            </details>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={coursePublished}
                  onChange={(e) => setCoursePublished(e.target.checked)}
                  className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
                />
                Published (visible to students)
              </label>

              {!editingCourseId && (
                <label className="flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepCourseDraftAfterSave}
                    onChange={(e) => setKeepCourseDraftAfterSave(e.target.checked)}
                    className="rounded border-[#334155] bg-[#0F1520] text-[#3B82F6]"
                  />
                  Keep details after saving for next university
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {busy ? 'Saving…' : editingCourseId ? 'Update Degree Course' : 'Add Degree Course'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-[#131A26] border border-[#243044] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#243044] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">
                  Degree Courses ({filteredAdminCourses.length} / {catalog.courses.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveStep('import')}
                  className="text-xs font-medium text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Bulk Import →
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#0F1520] text-[#F1F5F9] placeholder:text-[#64748B] border border-[#243044] rounded-lg focus:outline-none focus:border-[#60A5FA]"
                />
                {adminCourseSearch && (
                  <button
                    type="button"
                    onClick={() => setAdminCourseSearch('')}
                    aria-label="Clear course search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                {adminCourseSuggestionsOpen && adminCourseSuggestions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-[#161F30] border border-[#334155] rounded-lg shadow-xl max-h-48 overflow-y-auto divide-y divide-[#243044]">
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
                          className="w-full px-3 py-2 text-left text-xs hover:bg-[#1E293B] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-medium text-[#F1F5F9] truncate">
                            {course.name}
                          </span>
                          <span className="text-[#94A3B8] font-mono-tabular shrink-0">
                            {uni?.shortCode ?? course.universityId} · {course.courseCode}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="divide-y divide-[#243044] max-h-[700px] overflow-y-auto">
              {filteredAdminCourses.length === 0 ? (
                <p className="p-8 text-sm text-[#94A3B8] text-center">
                  No degree courses match this search.
                </p>
              ) : (
                filteredAdminCourses.map((course) => {
                  const uni = universityById.get(course.universityId);
                  return (
                    <div
                      key={course.id}
                      className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-[#192233]/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8] mb-0.5">
                          <span className="font-mono-tabular font-medium text-[#F1F5F9]">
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
                        <p className="text-sm font-medium text-[#F1F5F9]">
                          {course.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => cloneCourse(course)}
                          title="Copy details to add for another university"
                          aria-label={`Duplicate ${course.name}`}
                          className="p-2 text-[#94A3B8] hover:text-[#60A5FA] cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => editCourse(course)}
                          aria-label={`Edit ${course.name}`}
                          className="p-2 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCourse(course)}
                          aria-label={`Delete ${course.name}`}
                          className="p-2 text-[#94A3B8] hover:text-[#F87171] cursor-pointer"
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
          <div className="lg:col-span-8 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-medium text-[#F1F5F9]">
                  Batch JSON Import
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Paste structured JSON or upload a `.json` file containing streams, subjects, universities, and courses.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setJsonInput(JSON.stringify(SRI_LANKA_STARTER_TEMPLATE, null, 2))
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-[#0F1520] border border-[#2D3B52] text-[#E2E8F0] rounded-lg hover:bg-[#192233] cursor-pointer"
                >
                  Load Sri Lankan A/L Starter Template
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F1520] border border-[#2D3B52] text-[#E2E8F0] rounded-lg hover:bg-[#192233] cursor-pointer">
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
              className="w-full p-4 text-xs font-mono-tabular bg-[#0F1520] border border-[#243044] rounded-lg text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#60A5FA]"
            />

            {parsedJsonPreview && (
              <div
                className={`px-4 py-3 rounded-lg border text-xs ${
                  parsedJsonPreview.valid
                    ? 'bg-[#052E16]/70 border-[#166534] text-[#86EFAC]'
                    : 'bg-[#450A0A]/60 border-[#991B1B] text-[#FCA5A5]'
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
                className="px-5 py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer transition-colors"
              >
                {busy ? 'Importing…' : 'Commit JSON Batch to Firestore'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#131A26] border border-[#243044] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-medium text-[#F1F5F9]">
              Backup & Export
            </h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Export your live catalog at any time as a clean JSON file to back up your entries or share schema templates.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#0F1520] border border-[#2D3B52] text-[#E2E8F0] rounded-lg hover:bg-[#192233] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Catalog JSON
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadStaticSnapshot()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#0F1520] border border-[#2D3B52] text-[#E2E8F0] rounded-lg hover:bg-[#192233] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Static Snapshot (public/)
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#0F1520] border border-[#2D3B52] text-[#E2E8F0] rounded-lg hover:bg-[#192233] cursor-pointer"
              >
                {copiedExport ? (
                  <>
                    <Check className="w-4 h-4 text-[#4ADE80]" />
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
