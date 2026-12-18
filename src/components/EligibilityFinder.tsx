import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import {
  buildSubjectConflictMap,
  countTotalBasketCombinations,
  evaluateCourseEligibility,
  evaluatePathway,
  getCandidateSelectionConflicts,
  getPathwayBasketPool,
  hasBasketPools,
} from '../lib/eligibility';
import {
  ALSubject,
  AppSection,
  CourseMatchResult,
  formatStudentSlots,
  formatVisitorSummaryText,
  getStudentSlotLabel,
  isAllSubjectsPool,
  SUBJECT_BASKETS,
  SUBJECT_BASKET_IDS,
  SubjectBasketId,
  University,
} from '../types/catalog';

interface EligibilityFinderProps {
  onNavigate: (section: AppSection) => void;
}

export function EligibilityFinder({ onNavigate }: EligibilityFinderProps) {
  const { catalog, loading, error, refreshCatalog } = useCatalog();
  const [selectedStreamId, setSelectedStreamId] = useState<string>('all');
  const [selectedByBasket, setSelectedByBasket] = useState<Record<SubjectBasketId, string | null>>({
    'basket-1': null,
    'basket-2': null,
    'basket-3': null,
  });
  const [slotQueries, setSlotQueries] = useState<Record<SubjectBasketId, string>>({
    'basket-1': '',
    'basket-2': '',
    'basket-3': '',
  });
  const [openSlot, setOpenSlot] = useState<SubjectBasketId | null>(null);

  const [courseSearch, setCourseSearch] = useState('');
  const [courseSuggestionsOpen, setCourseSuggestionsOpen] = useState(false);
  const [universityFilter, setUniversityFilter] = useState<string>('all');
  const [showNearMatches, setShowNearMatches] = useState(true);
  const [showIneligible, setShowIneligible] = useState(false);
  const [mandatoryWarning, setMandatoryWarning] = useState(false);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  const slotInputRefs = useRef<Record<SubjectBasketId, HTMLInputElement | null>>({
    'basket-1': null,
    'basket-2': null,
    'basket-3': null,
  });
  const courseInputRef = useRef<HTMLInputElement>(null);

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

  const streamById = useMemo(() => {
    const map = new Map<string, string>();
    catalog.streams.forEach((st) => map.set(st.id, st.name));
    return map;
  }, [catalog.streams]);

  const selectedBasketOfSubject = useMemo(() => {
    const map = new Map<string, SubjectBasketId>();
    for (const bId of SUBJECT_BASKET_IDS) {
      const subId = selectedByBasket[bId];
      if (subId) map.set(subId, bId);
    }
    return map;
  }, [selectedByBasket]);

  const selectedSubjectIds = useMemo(
    () =>
      SUBJECT_BASKET_IDS.map((bId) => selectedByBasket[bId]).filter((id): id is string =>
        Boolean(id)
      ),
    [selectedByBasket]
  );

  const selectedCount = selectedSubjectIds.length;
  const isAllThreeSelected = selectedCount === 3;
  const missingBasketIds = useMemo(
    () => SUBJECT_BASKET_IDS.filter((bId) => !selectedByBasket[bId]),
    [selectedByBasket]
  );

  const matchesSelectedStream = (subject: ALSubject): boolean => {
    if (selectedStreamId === 'all') return true;
    return subject.isCommon || subject.streamIds.includes(selectedStreamId);
  };

  const getSlotDropdownData = (slotId: SubjectBasketId) => {
    const term = slotQueries[slotId].trim().toLowerCase();
    const slotPool = catalog.subjects.filter((subject) =>
      subject.baskets.includes(slotId)
    );

    if (term.length > 0) {
      const filtered = slotPool
        .filter(
          (s) =>
            s.name.toLowerCase().includes(term) ||
            s.code.toLowerCase().includes(term)
        )
        .sort((a, b) => {
          const aStarts = a.name.toLowerCase().startsWith(term) ? 0 : 1;
          const bStarts = b.name.toLowerCase().startsWith(term) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
          const aStream = matchesSelectedStream(a) ? 0 : 1;
          const bStream = matchesSelectedStream(b) ? 0 : 1;
          if (aStream !== bStream) return aStream - bStream;
          return a.name.localeCompare(b.name);
        });
      return {
        isSearching: true,
        streamSubjects: filtered,
        otherSubjects: [] as ALSubject[],
      };
    }

    if (selectedStreamId === 'all') {
      return {
        isSearching: false,
        streamSubjects: [...slotPool].sort((a, b) => a.name.localeCompare(b.name)),
        otherSubjects: [] as ALSubject[],
      };
    }

    const streamSubjects = slotPool
      .filter((s) => matchesSelectedStream(s))
      .sort((a, b) => a.name.localeCompare(b.name));
    const otherSubjects = slotPool
      .filter((s) => !matchesSelectedStream(s))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      isSearching: false,
      streamSubjects,
      otherSubjects,
    };
  };

  const getConflictsForSlotCandidate = (
    subject: ALSubject,
    slotId: SubjectBasketId
  ): ALSubject[] =>
    getCandidateSelectionConflicts(
      subject,
      selectedByBasket,
      slotId,
      subjectConflictMap,
      subjectById
    );

  const selectSubjectForSlot = (subject: ALSubject, slotId: SubjectBasketId) => {
    setMandatoryWarning(false);
    const chosenSlot = selectedBasketOfSubject.get(subject.id);

    // Prevent picking the exact same subject in two different slots
    if (chosenSlot && chosenSlot !== slotId) {
      return;
    }

    if (chosenSlot !== slotId && getConflictsForSlotCandidate(subject, slotId).length > 0) {
      return;
    }

    const nextSelected = { ...selectedByBasket, [slotId]: subject.id };
    setSelectedByBasket(nextSelected);
    setSlotQueries((prev) => ({ ...prev, [slotId]: '' }));
    setOpenSlot(null);
  };

  const clearSlot = (slotId: SubjectBasketId) => {
    setSelectedByBasket((prev) => ({ ...prev, [slotId]: null }));
    setSlotQueries((prev) => ({ ...prev, [slotId]: '' }));
  };

  const openSlotContainer = (slotId: SubjectBasketId) => {
    setOpenSlot(slotId);
    setTimeout(() => {
      slotInputRefs.current[slotId]?.focus();
    }, 0);
  };

  const handleReset = () => {
    setSelectedByBasket({ 'basket-1': null, 'basket-2': null, 'basket-3': null });
    setSlotQueries({ 'basket-1': '', 'basket-2': '', 'basket-3': '' });
    setOpenSlot(null);
    setSelectedStreamId('all');
    setCourseSearch('');
    setUniversityFilter('all');
    setShowIneligible(false);
    setMandatoryWarning(false);
    setExpandedCourseId(null);
  };

  const handleVerifySelection = () => {
    if (!isAllThreeSelected) {
      setMandatoryWarning(true);
      const firstMissing = missingBasketIds[0];
      if (firstMissing) {
        openSlotContainer(firstMissing);
      }
    } else {
      setMandatoryWarning(false);
    }
  };

  const evaluations = useMemo<CourseMatchResult[]>(() => {
    return catalog.courses.map((course) =>
      evaluateCourseEligibility(
        course,
        selectedStreamId,
        selectedByBasket,
        subjectById,
        universityById,
        streamById
      )
    );
  }, [
    catalog.courses,
    selectedStreamId,
    selectedByBasket,
    subjectById,
    universityById,
    streamById,
  ]);

  // Course typeahead suggestions as user types course name / code / university
  const courseSuggestions = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    if (!term) return [];
    return evaluations
      .filter((item) => {
        const uniName = item.university?.name.toLowerCase() ?? '';
        const uniCode = item.university?.shortCode.toLowerCase() ?? '';
        return (
          item.course.name.toLowerCase().includes(term) ||
          item.course.courseCode.toLowerCase().includes(term) ||
          uniName.includes(term) ||
          uniCode.includes(term)
        );
      })
      .sort((a, b) => {
        const aStarts = a.course.name.toLowerCase().startsWith(term) ? 0 : 1;
        const bStarts = b.course.name.toLowerCase().startsWith(term) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.course.name.localeCompare(b.course.name);
      })
      .slice(0, 8);
  }, [evaluations, courseSearch]);

  const filteredResults = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    return evaluations
      .filter((item) => {
        if (universityFilter !== 'all' && item.course.universityId !== universityFilter) {
          return false;
        }
        if (term) {
          const uniName = item.university?.name.toLowerCase() ?? '';
          const uniCode = item.university?.shortCode.toLowerCase() ?? '';
          const matchesText =
            item.course.name.toLowerCase().includes(term) ||
            item.course.courseCode.toLowerCase().includes(term) ||
            uniName.includes(term) ||
            uniCode.includes(term);
          if (!matchesText) return false;
        }

        if (!isAllThreeSelected) {
          if (selectedStreamId !== 'all') {
            return (
              item.course.allowedStreamIds.length === 0 ||
              item.course.allowedStreamIds.includes(selectedStreamId)
            );
          }
          return true;
        }

        if (item.status === 'eligible' || item.status === 'in-progress') {
          return true;
        }
        if (showNearMatches && item.status === 'near-match') {
          return true;
        }
        if (showIneligible && item.status === 'ineligible') {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        if (!isAllThreeSelected) {
          return a.course.name.localeCompare(b.course.name);
        }
        const order = { eligible: 0, 'in-progress': 1, 'near-match': 2, ineligible: 3 };
        const diff = order[a.status] - order[b.status];
        if (diff !== 0) return diff;
        return a.course.name.localeCompare(b.course.name);
      });
  }, [
    evaluations,
    universityFilter,
    courseSearch,
    isAllThreeSelected,
    selectedStreamId,
    showNearMatches,
    showIneligible,
  ]);

  const counts = useMemo(() => {
    let eligible = 0;
    let nearMatch = 0;
    const eligibleUniIds = new Set<string>();
    for (const ev of evaluations) {
      if (ev.status === 'eligible') {
        eligible += 1;
        eligibleUniIds.add(ev.course.universityId);
      } else if (ev.status === 'near-match') {
        nearMatch += 1;
      }
    }
    return {
      eligible,
      nearMatch,
      eligibleUniversities: eligibleUniIds.size,
    };
  }, [evaluations]);

  const isCatalogEmpty =
    !loading &&
    catalog.universities.length === 0 &&
    catalog.subjects.length === 0 &&
    catalog.courses.length === 0;

  const selectedStreamName =
    selectedStreamId !== 'all' ? streamById.get(selectedStreamId) ?? 'Selected Stream' : '';

  const renderSlotSubjectOption = (sub: ALSubject, slotId: SubjectBasketId) => {
    const chosenSlot = selectedBasketOfSubject.get(sub.id);
    const isSelectedHere = chosenSlot === slotId;
    const isLockedElsewhere = Boolean(chosenSlot) && chosenSlot !== slotId;
    const conflicts =
      isSelectedHere || isLockedElsewhere
        ? []
        : getConflictsForSlotCandidate(sub, slotId);
    const hasConflict = conflicts.length > 0;
    const isDisabled = isLockedElsewhere || hasConflict;

    return (
      <button
        key={sub.id}
        type="button"
        role="option"
        disabled={isDisabled}
        aria-selected={isSelectedHere}
        onMouseDown={(e) => {
          e.preventDefault();
          if (!isDisabled) {
            selectSubjectForSlot(sub, slotId);
          }
        }}
        className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-3 transition-colors ${
          isSelectedHere
            ? 'bg-[#1E3A8A]/10 dark:bg-[#2563EB]/25 text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer'
            : isDisabled
            ? 'bg-[#F6F7F9] dark:bg-[#0B111E]/70 opacity-75 cursor-not-allowed'
            : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer'
        }`}
      >
        <div className="min-w-0">
          <p className="font-semibold text-[#111827] dark:text-[#FFFFFF] truncate">
            {sub.name}
          </p>
          {isLockedElsewhere && chosenSlot ? (
            <p className="text-xs text-[#B45309] dark:text-[#FBBF24] mt-0.5">
              Already selected in {getStudentSlotLabel(chosenSlot)}
            </p>
          ) : hasConflict ? (
            <p className="text-xs text-[#B45309] dark:text-[#FBBF24] mt-0.5">
              Conflicts with {conflicts.map((c) => c.name).join(', ')}
            </p>
          ) : (
            <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] font-mono-tabular mt-0.5">
              Code {sub.code}
              {sub.baskets.length > 1 ? ` · ${formatStudentSlots(sub.baskets)}` : ''}
            </p>
          )}
        </div>
        {isSelectedHere ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] shrink-0">
            <Check className="w-4 h-4" />
            Selected
          </span>
        ) : !isDisabled ? (
          <span className="text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD] shrink-0">
            Select
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <div>
      {/* Compact Centered Editorial Hero Header Section */}
      <div className="bg-[#FFFFFF] dark:bg-[#0F172A] border-b border-[#E5E7EB] dark:border-[#1E293B] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 text-center">
          <p className="text-[11px] sm:text-xs font-semibold tracking-wider text-[#1E3A8A] dark:text-[#60A5FA] mb-1">
            Sri Lankan GCE A/L Degree Guide
          </p>
          <h1 className="font-sans text-xl sm:text-3xl font-bold text-[#111827] dark:text-[#FFFFFF] leading-tight tracking-tight max-w-2xl mx-auto mb-1.5 sm:mb-2">
            Find degree programs matching your 3 A/L subjects
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed max-w-2xl mx-auto mb-2.5 sm:mb-3.5">
            Select your academic stream and choose Subject 1, Subject 2, and Subject 3 to check eligible undergraduate degree pathways.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-4 gap-y-1 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
            <span>
              <strong className="font-mono-tabular font-semibold text-[#111827] dark:text-[#FFFFFF]">
                {catalog.universities.length}
              </strong>{' '}
              Universities
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
              ·
            </span>
            <span>
              <strong className="font-mono-tabular font-semibold text-[#111827] dark:text-[#FFFFFF]">
                {catalog.subjects.length}
              </strong>{' '}
              A/L Subjects
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
              ·
            </span>
            <span>
              <strong className="font-mono-tabular font-semibold text-[#111827] dark:text-[#FFFFFF]">
                {catalog.courses.length}
              </strong>{' '}
              Degree Courses
            </span>
          </div>
        </div>
      </div>

      {/* Main Finder Workspace on Cool Neutral / Deep Slate Canvas */}
      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-3.5 sm:space-y-4">
        {error && (
          <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#D1D5DB] dark:border-[#334155] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#111827] dark:text-[#FFFFFF]">
                Unable to load catalog records
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => refreshCatalog()}
              className="px-4 py-2 text-xs font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg transition-colors cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        )}

        {isCatalogEmpty ? (
          <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto my-8">
            <p className="text-xs font-semibold tracking-wider text-[#1E3A8A] dark:text-[#60A5FA] mb-3">
              Catalog Updates In Progress
            </p>
            <h2 className="font-sans text-2xl font-bold text-[#111827] dark:text-[#FFFFFF] mb-3">
              Universities and degree programs are being added
            </h2>
            <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] mb-6 leading-relaxed">
              Evident ClassUp is currently updating the Sri Lankan A/L university catalog. Check back soon or follow our Facebook page for new degree announcements.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="px-5 py-2.5 text-sm font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg transition-colors cursor-pointer"
            >
              About Evident ClassUp
            </button>
          </div>
        ) : (
          <>
            {/* Stream & 3-Subject Selector Panel */}
            <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-3.5 sm:p-5 space-y-3.5 transition-colors duration-200">
              {/* Step 1: A/L Stream Selection */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h2 className="font-sans text-sm sm:text-base font-bold text-[#111827] dark:text-[#FFFFFF] tracking-tight">
                      01. Select A/L Stream
                    </h2>
                    <span className="hidden sm:inline text-xs text-[#4B5563] dark:text-[#CBD5E1]">
                      Choose your stream to highlight matching subjects first
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedStreamId('all')}
                      className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedStreamId === 'all'
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                          : 'bg-[#F8FAFC] dark:bg-[#0B111E] text-[#374151] dark:text-[#CBD5E1] border-[#E5E7EB] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                      }`}
                    >
                      All Streams
                    </button>
                    {catalog.streams.map((stream) => (
                      <button
                        key={stream.id}
                        type="button"
                        onClick={() => setSelectedStreamId(stream.id)}
                        className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          selectedStreamId === stream.id
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                            : 'bg-[#F8FAFC] dark:bg-[#0B111E] text-[#374151] dark:text-[#CBD5E1] border-[#E5E7EB] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                        }`}
                      >
                        {stream.name}
                      </button>
                    ))}
                  </div>
                </div>

                {(selectedStreamId !== 'all' || selectedCount > 0) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#FFFFFF] border border-[#E5E7EB] dark:border-[#334155] rounded-lg cursor-pointer self-start lg:self-center shrink-0 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset All
                  </button>
                )}
              </div>

              <div className="border-t border-[#E5E7EB] dark:border-[#1E293B]" />

              {/* Step 2: Horizontal 3 Searchable Subject Containers */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="font-sans text-sm sm:text-base font-bold text-[#111827] dark:text-[#FFFFFF] tracking-tight">
                      02. Choose Your 3 A/L Subjects
                    </h2>
                    <p className="hidden sm:block text-xs text-[#4B5563] dark:text-[#CBD5E1]">
                      Search by subject name or code, or pick from the list
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span
                      className={`font-mono-tabular text-xs font-semibold ${
                        isAllThreeSelected
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : 'text-[#B45309] dark:text-[#FCD34D]'
                      }`}
                    >
                      {selectedCount} / 3 Selected
                    </span>
                    <button
                      type="button"
                      onClick={handleVerifySelection}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isAllThreeSelected
                          ? 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#15803D] dark:hover:bg-[#16A34A] text-white'
                          : 'bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white'
                      }`}
                    >
                      {isAllThreeSelected
                        ? 'Showing Eligibility'
                        : 'Check Eligibility'}
                    </button>
                  </div>
                </div>

                {/* 3 Searchable Subject Containers (1-col mobile, 2+1 tablet, 3-col desktop) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SUBJECT_BASKETS.map((slot, index) => {
                    const slotId = slot.id;
                    const slotLabel = getStudentSlotLabel(slotId);
                    const selectedId = selectedByBasket[slotId];
                    const selectedSub = selectedId ? subjectById.get(selectedId) : undefined;
                    const query = slotQueries[slotId];
                    const isOpen = openSlot === slotId;
                    const isMissingHighlighted = mandatoryWarning && !selectedSub;
                    const dropdownData = isOpen ? getSlotDropdownData(slotId) : null;
                    const allOptions = dropdownData
                      ? [...dropdownData.streamSubjects, ...dropdownData.otherSubjects]
                      : [];

                    return (
                      <div
                        key={slotId}
                        className={`relative ${index === 2 ? 'sm:col-span-2 lg:col-span-1' : ''}`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <label
                            htmlFor={`subject-slot-input-${slotId}`}
                            className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
                          >
                            {slotLabel}
                          </label>
                          {selectedSub ? (
                            <span className="font-mono-tabular text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">
                              Selected · {selectedSub.code}
                            </span>
                          ) : (
                            <span
                              className={`text-xs font-medium ${
                                isMissingHighlighted
                                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                                  : 'text-[#6B7280] dark:text-[#94A3B8]'
                              }`}
                            >
                              Required
                            </span>
                          )}
                        </div>

                        {/* Searchable Container Box */}
                        <div
                          onClick={() => {
                            if (!isOpen) {
                              openSlotContainer(slotId);
                            }
                          }}
                          className={`relative flex items-center min-h-[44px] rounded-xl border transition-colors ${
                            isOpen
                              ? 'bg-[#FFFFFF] dark:bg-[#0B111E] border-[#1E3A8A] dark:border-[#60A5FA] ring-2 ring-[#1E3A8A]/15 dark:ring-[#60A5FA]/20'
                              : isMissingHighlighted
                              ? 'bg-[#FFFBEB] dark:bg-[#451A03]/40 border-[#F59E0B] dark:border-[#D97706]'
                              : selectedSub
                              ? 'bg-[#F0FDF4]/80 dark:bg-[#052E16]/40 border-[#16A34A]/50 dark:border-[#22C55E]/45 hover:border-[#16A34A] dark:hover:border-[#4ADE80]'
                              : 'bg-[#F8FAFC] dark:bg-[#0B111E] border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                          }`}
                        >
                          {selectedSub && !isOpen ? (
                            <CheckCircle2
                              className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] ml-3 shrink-0 pointer-events-none"
                              aria-hidden="true"
                            />
                          ) : (
                            <Search
                              className="w-4 h-4 text-[#6B7280] dark:text-[#94A3B8] ml-3 shrink-0 pointer-events-none"
                              aria-hidden="true"
                            />
                          )}

                          {selectedSub && !isOpen ? (
                            <button
                              id={`subject-slot-input-${slotId}`}
                              type="button"
                              onClick={() => openSlotContainer(slotId)}
                              className="flex-1 min-w-0 px-2.5 py-2 text-left text-sm font-semibold text-[#111827] dark:text-[#FFFFFF] truncate cursor-pointer focus:outline-none"
                            >
                              {selectedSub.name}
                            </button>
                          ) : (
                            <input
                              id={`subject-slot-input-${slotId}`}
                              ref={(el) => {
                                slotInputRefs.current[slotId] = el;
                              }}
                              type="text"
                              value={query}
                              onFocus={() => setOpenSlot(slotId)}
                              onBlur={() =>
                                setTimeout(
                                  () => setOpenSlot((cur) => (cur === slotId ? null : cur)),
                                  150
                                )
                              }
                              onChange={(e) => {
                                setSlotQueries((prev) => ({
                                  ...prev,
                                  [slotId]: e.target.value,
                                }));
                                setOpenSlot(slotId);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setOpenSlot(null);
                                  slotInputRefs.current[slotId]?.blur();
                                } else if (e.key === 'Enter' && allOptions.length > 0) {
                                  e.preventDefault();
                                  const firstSelectable = allOptions.find((s) => {
                                    const chosen = selectedBasketOfSubject.get(s.id);
                                    if (chosen && chosen !== slotId) return false;
                                    return getConflictsForSlotCandidate(s, slotId).length === 0;
                                  });
                                  if (firstSelectable) {
                                    selectSubjectForSlot(firstSelectable, slotId);
                                  }
                                }
                              }}
                              placeholder={
                                selectedSub
                                  ? `${selectedSub.name} (type to change…)`
                                  : `Search or select subject ${index + 1}…`
                              }
                              aria-label={`Choose subject ${index + 1}`}
                              aria-expanded={isOpen}
                              className="flex-1 min-w-0 px-2.5 py-2 text-sm bg-transparent text-[#111827] dark:text-[#FFFFFF] placeholder:text-[#6B7280] dark:placeholder:text-[#94A3B8] focus:outline-none"
                            />
                          )}

                          {(selectedSub || query) ? (
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (query) {
                                  setSlotQueries((prev) => ({ ...prev, [slotId]: '' }));
                                  slotInputRefs.current[slotId]?.focus();
                                } else {
                                  clearSlot(slotId);
                                }
                              }}
                              aria-label={
                                query
                                  ? `Clear ${slotLabel} search`
                                  : `Clear ${selectedSub?.name ?? slotLabel}`
                              }
                              className="p-2.5 mr-1 text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#FFFFFF] cursor-pointer shrink-0"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          ) : (
                            <ChevronDown
                              className={`w-4 h-4 mr-3.5 text-[#6B7280] dark:text-[#94A3B8] shrink-0 pointer-events-none transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {/* In-Container Dropdown (Stream subjects first when not typing) */}
                        {isOpen && dropdownData && (
                          <div
                            role="listbox"
                            aria-label={`${slotLabel} options`}
                            className="absolute z-30 left-0 right-0 mt-1.5 bg-[#FFFFFF] dark:bg-[#161F33] border border-[#CBD5E1] dark:border-[#334155] rounded-xl shadow-xl max-h-[45vh] sm:max-h-72 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#1E293B]"
                          >
                            {loading ? (
                              <div className="px-3.5 py-3 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                                Loading subjects…
                              </div>
                            ) : allOptions.length === 0 ? (
                              <div className="px-3.5 py-3 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                                {query.trim()
                                  ? `No subjects matching "${query}" in ${slotLabel}.`
                                  : `No subjects assigned to ${slotLabel} yet.`}
                              </div>
                            ) : dropdownData.isSearching || selectedStreamId === 'all' ? (
                              allOptions.map((sub) => renderSlotSubjectOption(sub, slotId))
                            ) : (
                              <>
                                {dropdownData.streamSubjects.length > 0 && (
                                  <div>
                                    <div className="px-3.5 py-2 text-xs font-semibold bg-[#F8FAFC] dark:bg-[#0F172A] text-[#1E3A8A] dark:text-[#93C5FD] sticky top-0 border-b border-[#E5E7EB] dark:border-[#1E293B]">
                                      {selectedStreamName} Subjects
                                    </div>
                                    <div className="divide-y divide-[#E5E7EB] dark:divide-[#1E293B]">
                                      {dropdownData.streamSubjects.map((sub) =>
                                        renderSlotSubjectOption(sub, slotId)
                                      )}
                                    </div>
                                  </div>
                                )}

                                {dropdownData.otherSubjects.length > 0 && (
                                  <div>
                                    <div className="px-3.5 py-2 text-xs font-semibold bg-[#F8FAFC] dark:bg-[#0F172A] text-[#4B5563] dark:text-[#CBD5E1] sticky top-0 border-b border-[#E5E7EB] dark:border-[#1E293B]">
                                      Other Stream Subjects
                                    </div>
                                    <div className="divide-y divide-[#E5E7EB] dark:divide-[#1E293B]">
                                      {dropdownData.otherSubjects.map((sub) =>
                                        renderSlotSubjectOption(sub, slotId)
                                      )}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selectedCount > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] pt-1">
                    <span className="font-medium text-[#111827] dark:text-[#F8FAFC]">
                      Active Combination:
                    </span>
                    <span>
                      {SUBJECT_BASKETS.map((b) => {
                        const subId = selectedByBasket[b.id];
                        return subId ? subjectById.get(subId)?.name : null;
                      })
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}

                {mandatoryWarning && !isAllThreeSelected && (
                  <div className="text-xs sm:text-sm text-[#92400E] dark:text-[#FDE68A] bg-[#FFFBEB] dark:bg-[#451A03]/40 border border-[#FDE68A] dark:border-[#92400E] rounded-lg px-4 py-3">
                    Please choose{' '}
                    <strong>
                      {missingBasketIds.map((id) => getStudentSlotLabel(id)).join(', ')}
                    </strong>{' '}
                    to complete your 3-subject eligibility check.
                  </div>
                )}
              </div>
            </div>

            {/* Full-Width Matching Degree Programs Section */}
            <div className="space-y-4">
              {/* Summary & Filter Strip */}
              <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-3.5 sm:p-4 transition-colors duration-200">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB] dark:border-[#1E293B]">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 w-full">
                    {!isAllThreeSelected ? (
                      <>
                        <span className="text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-snug">
                          Showing{' '}
                          <strong className="font-mono-tabular text-[#111827] dark:text-[#FFFFFF]">
                            {filteredResults.length}
                          </strong>{' '}
                          courses ·{' '}
                          <span className="text-[#B45309] dark:text-[#FCD34D] font-medium">
                            Select {missingBasketIds.map((id) => getStudentSlotLabel(id)).join(', ')} above ({selectedCount}/3) for eligibility
                          </span>
                        </span>
                        {missingBasketIds[0] && (
                          <button
                            type="button"
                            onClick={() => openSlotContainer(missingBasketIds[0])}
                            className="w-full sm:w-auto px-3 py-1.5 sm:py-1 text-xs font-semibold text-center bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer shrink-0 transition-colors"
                          >
                            Choose {getStudentSlotLabel(missingBasketIds[0])} →
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3 text-xs sm:text-sm">
                          <span className="text-[#15803D] dark:text-[#4ADE80] font-semibold">
                            <span className="font-mono-tabular">
                              {counts.eligible}
                            </span>{' '}
                            Eligible
                          </span>
                          {counts.nearMatch > 0 && (
                            <>
                              <span aria-hidden="true" className="text-[#D1D5DB] dark:text-[#334155]">
                                ·
                              </span>
                              <span className="text-[#B45309] dark:text-[#FCD34D] font-semibold">
                                <span className="font-mono-tabular">
                                  {counts.nearMatch}
                                </span>{' '}
                                1 Subject Away
                              </span>
                            </>
                          )}
                          <span aria-hidden="true" className="text-[#D1D5DB] dark:text-[#334155]">
                            ·
                          </span>
                          <span className="text-[#4B5563] dark:text-[#CBD5E1]">
                            <span className="font-mono-tabular text-[#111827] dark:text-[#FFFFFF] font-semibold">
                              {counts.eligibleUniversities}
                            </span>{' '}
                            Universities
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNearMatches((prev) => !prev)}
                            className={`px-3 py-1.5 sm:py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                              showNearMatches
                                ? 'bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#92400E]'
                                : 'bg-[#FFFFFF] dark:bg-[#0F172A] text-[#4B5563] dark:text-[#CBD5E1] border-[#E5E7EB] dark:border-[#1E293B] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                            }`}
                          >
                            {showNearMatches ? 'Showing' : 'Show'} 1-Subject-Away
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowIneligible((prev) => !prev)}
                            className={`px-3 py-1.5 sm:py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                              showIneligible
                                ? 'bg-[#EFF1F5] dark:bg-[#1E293B] text-[#111827] dark:text-[#FFFFFF] border-[#D1D5DB] dark:border-[#334155]'
                                : 'bg-[#FFFFFF] dark:bg-[#0F172A] text-[#4B5563] dark:text-[#CBD5E1] border-[#E5E7EB] dark:border-[#1E293B] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                            }`}
                          >
                            {showIneligible ? 'Showing' : 'Show'} Non-Matching
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Course Search with Typeahead Suggestions + University Filter */}
                <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#6B7280] dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={courseInputRef}
                      type="text"
                      value={courseSearch}
                      onFocus={() => setCourseSuggestionsOpen(true)}
                      onBlur={() => setTimeout(() => setCourseSuggestionsOpen(false), 150)}
                      onChange={(e) => {
                        setCourseSearch(e.target.value);
                        setCourseSuggestionsOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setCourseSuggestionsOpen(false);
                        } else if (e.key === 'Enter' && courseSuggestions.length > 0) {
                          e.preventDefault();
                          const top = courseSuggestions[0];
                          setCourseSearch(top.course.name);
                          setExpandedCourseId(top.course.id);
                          setCourseSuggestionsOpen(false);
                        }
                      }}
                      placeholder="Type degree name, code, or university…"
                      aria-label="Search degree programs"
                      aria-expanded={courseSuggestionsOpen && courseSuggestions.length > 0}
                      className="w-full pl-9 pr-8 py-2 text-sm bg-[#F6F7F9] dark:bg-[#0B111E] border border-[#E5E7EB] dark:border-[#334155] rounded-lg text-[#1A1D20] dark:text-[#F1F5F9] placeholder:text-[#6B7280] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
                    />
                    {courseSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setCourseSearch('');
                          setCourseSuggestionsOpen(false);
                        }}
                        aria-label="Clear course search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-[#64748B] hover:text-[#1A1D20] dark:hover:text-[#F1F5F9] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Course Typeahead Suggestions Dropdown */}
                    {courseSuggestionsOpen && courseSearch.trim().length > 0 && (
                      <div
                        role="listbox"
                        aria-label="Course suggestions"
                        className="absolute z-20 left-0 right-0 mt-1 bg-[#FFFFFF] dark:bg-[#161F33] border border-[#D1D5DB] dark:border-[#334155] rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#1E293B]"
                      >
                        {courseSuggestions.length === 0 ? (
                          <div className="px-3 py-2.5 text-xs text-[#5A626A] dark:text-[#94A3B8]">
                            No degree courses matching "{courseSearch}"
                          </div>
                        ) : (
                          courseSuggestions.map((item) => (
                            <button
                              key={item.course.id}
                              type="button"
                              role="option"
                              aria-selected={expandedCourseId === item.course.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setCourseSearch(item.course.name);
                                setExpandedCourseId(item.course.id);
                                setCourseSuggestionsOpen(false);
                              }}
                              className="w-full px-3 py-2.5 text-left text-xs hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-[#1A1D20] dark:text-[#F1F5F9] truncate">
                                  {item.course.name}
                                </p>
                                <p className="text-[11px] text-[#5A626A] dark:text-[#94A3B8] truncate">
                                  {item.university?.name ?? item.course.universityId} ({item.university?.shortCode ?? item.course.universityId}) · Code{' '}
                                  {item.course.courseCode}
                                </p>
                              </div>
                              {isAllThreeSelected && (
                                <span
                                  className={`text-[11px] font-medium shrink-0 ${
                                    item.status === 'eligible'
                                      ? 'text-[#14532D] dark:text-[#4ADE80]'
                                      : item.status === 'near-match'
                                      ? 'text-[#B45309] dark:text-[#FBBF24]'
                                      : 'text-[#6B7280] dark:text-[#94A3B8]'
                                  }`}
                                >
                                  {item.status === 'eligible'
                                    ? 'Eligible'
                                    : item.status === 'near-match'
                                    ? '1 Away'
                                    : 'Not Eligible'}
                                </span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  <select
                    value={universityFilter}
                    onChange={(e) => setUniversityFilter(e.target.value)}
                    aria-label="Filter by university"
                    className="w-full min-w-0 max-w-full px-3 py-2 text-sm bg-[#F6F7F9] dark:bg-[#0B111E] border border-[#E5E7EB] dark:border-[#334155] rounded-lg text-[#1A1D20] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
                  >
                    <option value="all">All Universities ({catalog.universities.length})</option>
                    {catalog.universities.map((uni) => (
                      <option key={uni.id} value={uni.id}>
                        {uni.shortCode} — {uni.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Results List */}
              {loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-28 bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredResults.length === 0 ? (
                <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-10 text-center">
                  <h3 className="font-sans text-xl font-bold text-[#111827] dark:text-[#FFFFFF] mb-2">
                    No degree programs match this combination
                  </h3>
                  <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] max-w-md mx-auto mb-5">
                    Try switching to All Streams, enabling 1-Subject-Away suggestions, or changing one of your 3 chosen subjects.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    {!showNearMatches && (
                      <button
                        type="button"
                        onClick={() => setShowNearMatches(true)}
                        className="px-4 py-2 text-xs font-medium bg-[#FFFFFF] dark:bg-[#0F172A] border border-[#D1D5DB] dark:border-[#334155] text-[#111827] dark:text-[#FFFFFF] rounded-lg hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B] cursor-pointer"
                      >
                        Show 1-Subject-Away
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-4 py-2 text-xs font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
                    >
                      Reset Selection
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredResults.map((result) => {
                    const isExpanded = expandedCourseId === result.course.id;
                    const uni = result.university;
                    const streamLabels = result.course.allowedStreamIds
                      .map((id) => streamById.get(id) ?? id)
                      .join(', ');
                    const summaryText = result.bestPathway?.summaryText
                      ? formatVisitorSummaryText(result.bestPathway.summaryText)
                      : undefined;

                    return (
                      <article
                        key={result.course.id}
                        className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl transition-colors hover:border-[#D1D5DB] dark:hover:border-[#334155]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCourseId(isExpanded ? null : result.course.id)
                          }
                          aria-expanded={isExpanded}
                          className="group w-full text-left p-3.5 sm:p-5 pb-2.5 sm:pb-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] rounded-xl"
                        >
                          {/* Primary Degree Title */}
                          <h3 className="font-sans text-base sm:text-lg lg:text-[19px] font-bold text-[#111827] dark:text-[#FFFFFF] leading-snug tracking-tight">
                            {result.course.name}
                          </h3>

                          {/* Dream-Vibe Highlighted University Name + Faculty & Code Metadata */}
                          <div className="mt-1.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline justify-between gap-1 sm:gap-x-4">
                            <p className="inline-flex flex-wrap items-center gap-1.5 text-[13px] sm:text-[15px] font-bold text-[#6D28D9] dark:text-[#C084FC] leading-snug">
                              <GraduationCap className="w-4 h-4 shrink-0 text-[#7C3AED] dark:text-[#C084FC]" aria-hidden="true" />
                              <span>{uni?.name ?? result.course.universityId}</span>
                              {uni?.shortCode && (
                                <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-[#7C3AED] dark:text-[#D8B4FE]">
                                  ({uni.shortCode})
                                </span>
                              )}
                              {result.course.facultyName && (
                                <span className="font-normal text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                                  · {result.course.facultyName}
                                </span>
                              )}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] shrink-0">
                              <span className="font-mono-tabular font-medium text-[#111827] dark:text-[#F1F5F9]">
                                Code {result.course.courseCode}
                              </span>
                              {result.course.durationYears && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular font-medium text-[#374151] dark:text-[#CBD5E1]">
                                    {result.course.durationYears} Years
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Eligibility Status & Pathway Summary */}
                          <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                            {!isAllThreeSelected ? (
                              <span className="text-[#4B5563] dark:text-[#CBD5E1]">
                                Streams: {streamLabels || 'Any Stream'} ·{' '}
                                {result.course.pathways.length} subject pathway
                                {result.course.pathways.length === 1 ? '' : 's'}
                              </span>
                            ) : result.status === 'eligible' ? (
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-[#15803D] dark:text-[#4ADE80] font-semibold">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>Eligible</span>
                                {summaryText && (
                                  <span className="font-normal text-[#374151] dark:text-[#CBD5E1]">
                                    — {summaryText}
                                  </span>
                                )}
                              </span>
                            ) : result.status === 'near-match' ? (
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-[#B45309] dark:text-[#FBBF24] font-semibold">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>1 Subject Away</span>
                                {summaryText && (
                                  <span className="font-normal text-[#374151] dark:text-[#CBD5E1]">
                                    — {summaryText}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="inline-flex flex-wrap items-center gap-1.5 text-[#4B5563] dark:text-[#94A3B8] font-semibold">
                                <X className="w-4 h-4 shrink-0" />
                                <span>Not Eligible</span>
                                <span className="font-normal text-[#4B5563] dark:text-[#94A3B8]">
                                  —{' '}
                                  {summaryText ??
                                    'Does not match selected stream or 3 subjects'}
                                </span>
                              </span>
                            )}
                          </div>

                          {/* Bottom-Center Icon-Only Expand Indicator (when collapsed) */}
                          {!isExpanded && (
                            <div className="mt-2.5 flex justify-center">
                              <span
                                aria-hidden="true"
                                className="inline-flex items-center justify-center w-9 h-6 rounded-lg bg-[#F5F3FF] group-hover:bg-[#EDE9FE] dark:bg-[#2E1065]/45 dark:group-hover:bg-[#4C1D95]/65 border border-[#DDD6FE] dark:border-[#6D28D9]/55 text-[#6D28D9] dark:text-[#C084FC] transition-colors"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </span>
                            </div>
                          )}
                        </button>

                        {/* Expanded Details */}
                        {isExpanded && (
                          <div className="px-3.5 sm:px-5 pb-3.5 sm:pb-4 pt-3.5 sm:pt-4 border-t border-[#E5E7EB] dark:border-[#1E293B] space-y-4">
                            {result.course.overview && (
                              <p className="text-sm sm:text-[15px] text-[#1F2937] dark:text-[#E2E8F0] leading-relaxed">
                                {result.course.overview}
                              </p>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
                                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] dark:text-[#94A3B8] mb-0.5">
                                  Allowed Streams
                                </span>
                                <span className="text-sm font-semibold text-[#111827] dark:text-[#FFFFFF]">
                                  {streamLabels || 'Open'}
                                </span>
                              </div>
                              {result.course.durationYears && (
                                <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
                                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] dark:text-[#94A3B8] mb-0.5">
                                    Duration
                                  </span>
                                  <span className="font-mono-tabular text-sm font-semibold text-[#111827] dark:text-[#FFFFFF]">
                                    {result.course.durationYears} Years
                                  </span>
                                </div>
                              )}
                              {result.course.medium && (
                                <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#1E293B] rounded-lg px-3.5 py-2.5">
                                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] dark:text-[#94A3B8] mb-0.5">
                                    Medium
                                  </span>
                                  <span className="text-sm font-semibold text-[#111827] dark:text-[#FFFFFF]">
                                    {result.course.medium}
                                  </span>
                                </div>
                              )}
                            </div>

                            {isAllThreeSelected &&
                              result.bestPathway?.exclusionConflicts &&
                              result.bestPathway.exclusionConflicts.length > 0 &&
                              summaryText && (
                                <div className="bg-[#FFFBEB] dark:bg-[#451A03]/40 border border-[#FDE68A] dark:border-[#92400E] rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-[#92400E] dark:text-[#FDE68A]">
                                  <span className="font-semibold">Combination Conflict:</span>{' '}
                                  {summaryText}
                                </div>
                              )}

                            {result.course.excludedSubjectGroups &&
                              result.course.excludedSubjectGroups.length > 0 && (
                                <div className="bg-[#FFFBEB] dark:bg-[#451A03]/30 border border-[#FDE68A] dark:border-[#92400E]/60 rounded-lg p-3.5">
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#92400E] dark:text-[#FDE68A] mb-1.5">
                                    Subject Combination Restrictions (At Most 1 per Group)
                                  </h4>
                                  <ul className="space-y-1 text-xs sm:text-[13px] text-[#78350F] dark:text-[#FDE68A]/90">
                                    {result.course.excludedSubjectGroups.map((group, gIdx) => (
                                      <li key={gIdx}>
                                        <span className="font-semibold">
                                          {group.label}:
                                        </span>{' '}
                                        {group.subjectIds
                                          .map((id) => subjectById.get(id)?.name ?? id)
                                          .join(' / ')}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                            <div>
                              <h4 className="text-xs sm:text-sm font-bold text-[#111827] dark:text-[#FFFFFF] mb-2.5">
                                Accepted 3-Subject Pathways ({result.course.pathways.length})
                              </h4>
                              <div className="space-y-3">
                                {result.course.pathways.map((pathway, idx) => {
                                  const totalCombos = countTotalBasketCombinations(
                                    pathway,
                                    allCatalogSubjectIds,
                                    result.course.excludedSubjectGroups,
                                    subjectById
                                  );
                                  const pathwayEval = isAllThreeSelected
                                    ? evaluatePathway(
                                        pathway,
                                        selectedStreamId,
                                        selectedByBasket,
                                        subjectById,
                                        streamById,
                                        result.course.excludedSubjectGroups
                                      )
                                    : null;
                                  const conflictingSet = new Set(
                                    pathwayEval?.exclusionConflicts?.flatMap(
                                      (c) => c.conflictingSubjectIds
                                    ) ?? []
                                  );
                                  return (
                                    <div
                                      key={idx}
                                      className="bg-[#F8FAFC] dark:bg-[#0B111E] border border-[#CBD5E1] dark:border-[#334155] rounded-xl p-3.5 sm:p-4 space-y-3"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-bold text-[#111827] dark:text-[#FFFFFF]">
                                          {formatVisitorSummaryText(
                                            pathway.label || `Pathway ${idx + 1}`
                                          )}
                                        </p>
                                        {totalCombos > 0 && (
                                          <span className="font-mono-tabular text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                                            {totalCombos} combination{totalCombos === 1 ? '' : 's'}
                                          </span>
                                        )}
                                      </div>

                                      {hasBasketPools(pathway) && (
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                                          {SUBJECT_BASKETS.map((b) => {
                                            const poolIds = getPathwayBasketPool(pathway, b.id);
                                            const isAllMode = isAllSubjectsPool(poolIds);
                                            const basketDetail = pathwayEval?.basketDetails.find(
                                              (d) => d.basketId === b.id
                                            );
                                            const chosen =
                                              basketDetail?.selectedSubjectId ??
                                              selectedByBasket[b.id];
                                            const isMatched = basketDetail
                                              ? basketDetail.status === 'matched'
                                              : isAllMode
                                              ? Boolean(chosen)
                                              : Boolean(chosen && poolIds.includes(chosen));
                                            const isConflicting = Boolean(
                                              isAllThreeSelected &&
                                                chosen &&
                                                conflictingSet.has(chosen)
                                            );
                                            const chosenSubject =
                                              isAllThreeSelected && chosen
                                                ? subjectById.get(chosen)
                                                : undefined;
                                            const matchedSubject =
                                              isMatched && !isConflicting ? chosenSubject : undefined;
                                            return (
                                              <div
                                                key={b.id}
                                                className={`rounded-lg border px-3 py-2.5 ${
                                                  isConflicting
                                                    ? 'bg-[#FFFBEB] dark:bg-[#451A03]/40 border-[#FDE68A] dark:border-[#92400E]'
                                                    : isAllThreeSelected && isMatched
                                                    ? 'bg-[#F0FDF4] dark:bg-[#052E16]/50 border-[#86EFAC] dark:border-[#166534]'
                                                    : 'bg-[#FFFFFF] dark:bg-[#131C2E] border-[#E5E7EB] dark:border-[#1E293B]'
                                                }`}
                                              >
                                                <p className="text-xs sm:text-[13px] font-bold text-[#111827] dark:text-[#FFFFFF] mb-1">
                                                  {getStudentSlotLabel(b.id)} (
                                                  {isAllMode
                                                    ? `All ${catalog.subjects.length}`
                                                    : poolIds.length}
                                                  )
                                                </p>
                                                {isConflicting && chosenSubject ? (
                                                  <p className="text-xs font-semibold text-[#B45309] dark:text-[#FBBF24] mb-1">
                                                    Conflict: {chosenSubject.name}
                                                  </p>
                                                ) : (
                                                  matchedSubject && (
                                                    <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] mb-1">
                                                      Matched: {matchedSubject.name}
                                                    </p>
                                                  )
                                                )}
                                                <p className="text-xs sm:text-[13px] font-medium text-[#374151] dark:text-[#E2E8F0] leading-relaxed">
                                                  {isAllMode
                                                    ? 'All A/L Subjects (existing & future)'
                                                    : poolIds.length > 0
                                                    ? poolIds
                                                        .map((id) => subjectById.get(id)?.name ?? id)
                                                        .join(', ')
                                                    : '—'}
                                                </p>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Bottom-Center Icon-Only Collapse Button */}
                            <div className="pt-1 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setExpandedCourseId(null)}
                                aria-label="Collapse course pathways"
                                className="inline-flex items-center justify-center w-9 h-6 rounded-lg bg-[#F5F3FF] hover:bg-[#EDE9FE] dark:bg-[#2E1065]/45 dark:hover:bg-[#4C1D95]/65 border border-[#DDD6FE] dark:border-[#6D28D9]/55 text-[#6D28D9] dark:text-[#C084FC] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] dark:focus-visible:outline-[#C084FC]"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
