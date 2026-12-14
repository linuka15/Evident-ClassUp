import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  generateValidCombinationsPreview,
  getPathwayBasketPool,
  hasBasketPools,
} from '../lib/eligibility';
import {
  ALSubject,
  AppSection,
  CourseMatchResult,
  formatSubjectBaskets,
  getBasketLabel,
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
  const [activeBasketTab, setActiveBasketTab] = useState<SubjectBasketId | 'all'>('basket-1');
  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectSuggestionsOpen, setSubjectSuggestionsOpen] = useState(false);
  const [showAllStreamSubjects, setShowAllStreamSubjects] = useState(false);

  const [courseSearch, setCourseSearch] = useState('');
  const [courseSuggestionsOpen, setCourseSuggestionsOpen] = useState(false);
  const [universityFilter, setUniversityFilter] = useState<string>('all');
  const [showNearMatches, setShowNearMatches] = useState(true);
  const [showIneligible, setShowIneligible] = useState(false);
  const [mandatoryWarning, setMandatoryWarning] = useState(false);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  const subjectInputRef = useRef<HTMLInputElement>(null);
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

  // Subject suggestions across all 3 baskets as user types
  const subjectSuggestions = useMemo(() => {
    const term = subjectSearch.trim().toLowerCase();
    if (!term) return [];
    const scored = catalog.subjects
      .filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          s.code.toLowerCase().includes(term) ||
          formatSubjectBaskets(s.baskets).toLowerCase().includes(term)
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(term) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(term) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
    return scored.slice(0, 8);
  }, [catalog.subjects, subjectSearch]);

  const visibleSubjects = useMemo(() => {
    const term = subjectSearch.trim().toLowerCase();
    return catalog.subjects.filter((subject) => {
      const matchesBasket =
        activeBasketTab === 'all' || subject.baskets.includes(activeBasketTab);
      const matchesStream =
        showAllStreamSubjects ||
        selectedStreamId === 'all' ||
        subject.isCommon ||
        subject.streamIds.includes(selectedStreamId);
      const matchesTerm =
        !term ||
        subject.name.toLowerCase().includes(term) ||
        subject.code.toLowerCase().includes(term);
      return matchesBasket && matchesStream && matchesTerm;
    });
  }, [catalog.subjects, activeBasketTab, selectedStreamId, showAllStreamSubjects, subjectSearch]);

  const resolveTargetBasket = (subject: ALSubject): SubjectBasketId => {
    const currentBasketForSubject = SUBJECT_BASKET_IDS.find(
      (bId) => selectedByBasket[bId] === subject.id
    );
    return activeBasketTab !== 'all' && subject.baskets.includes(activeBasketTab)
      ? activeBasketTab
      : currentBasketForSubject ??
        subject.baskets.find((bId) => !selectedByBasket[bId]) ??
        subject.baskets[0] ??
        'basket-1';
  };

  const getConflictsForCandidate = (
    subject: ALSubject,
    targetBasket: SubjectBasketId
  ): ALSubject[] => {
    const conflictIds = subjectConflictMap.get(subject.id);
    if (!conflictIds || conflictIds.size === 0) return [];
    const conflicts: ALSubject[] = [];
    for (const bId of SUBJECT_BASKET_IDS) {
      if (bId === targetBasket) continue;
      const otherId = selectedByBasket[bId];
      if (otherId && conflictIds.has(otherId)) {
        const otherSub = subjectById.get(otherId);
        if (otherSub) conflicts.push(otherSub);
      }
    }
    return conflicts;
  };

  const selectSubjectInBasket = (subject: ALSubject, fromSuggestion = false) => {
    setMandatoryWarning(false);
    const currentBasketForSubject = SUBJECT_BASKET_IDS.find(
      (bId) => selectedByBasket[bId] === subject.id
    );

    const targetBasket = resolveTargetBasket(subject);

    // Prevent picking the same multi-basket subject into a second basket
    if (currentBasketForSubject && currentBasketForSubject !== targetBasket) {
      return;
    }

    const alreadyInTarget = currentBasketForSubject === targetBasket;
    if (!alreadyInTarget && getConflictsForCandidate(subject, targetBasket).length > 0) {
      return;
    }
    if (alreadyInTarget && fromSuggestion) {
      setSubjectSearch('');
      setSubjectSuggestionsOpen(false);
      return;
    }

    const nextValue = alreadyInTarget ? null : subject.id;
    const nextSelected = { ...selectedByBasket, [targetBasket]: nextValue };
    setSelectedByBasket(nextSelected);

    // Auto-advance to next unselected basket if choosing from a single basket tab
    if (nextValue && activeBasketTab !== 'all') {
      const nextMissing = SUBJECT_BASKET_IDS.find((bId) => !nextSelected[bId]);
      if (nextMissing) {
        setActiveBasketTab(nextMissing);
      }
    }

    if (fromSuggestion) {
      setSubjectSearch('');
      setSubjectSuggestionsOpen(false);
    }
  };

  const clearBasketSlot = (basketId: SubjectBasketId) => {
    setSelectedByBasket((prev) => ({ ...prev, [basketId]: null }));
    setActiveBasketTab(basketId);
  };

  const handleReset = () => {
    setSelectedByBasket({ 'basket-1': null, 'basket-2': null, 'basket-3': null });
    setActiveBasketTab('basket-1');
    setSelectedStreamId('all');
    setSubjectSearch('');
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
      if (firstMissing) setActiveBasketTab(firstMissing);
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

        // Before all 3 baskets are selected, only display courses if browsing by stream/search
        // (status shown as pending mandatory 3-basket selection)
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

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Editorial Hero Header */}
      <div className="border-b border-[#EBE6DF] pb-8 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs uppercase tracking-widest text-[#57534E] mb-2.5">
            Sri Lankan GCE A/L Degree Guide
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] leading-tight mb-3">
            Find degree programs matching your 3-Basket A/L subjects
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            Select your academic stream and choose 1 subject from each of the 3 Baskets (3 mandatory subjects) to check eligible undergraduate degree pathways.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm text-[#57534E] shrink-0">
          <div>
            <span className="block font-mono-tabular text-xl font-medium text-[#1C1917]">
              {catalog.universities.length}
            </span>
            <span className="text-xs">Universities</span>
          </div>
          <div className="h-8 w-px bg-[#EBE6DF]" aria-hidden="true" />
          <div>
            <span className="block font-mono-tabular text-xl font-medium text-[#1C1917]">
              {catalog.subjects.length}
            </span>
            <span className="text-xs">A/L Subjects</span>
          </div>
          <div className="h-8 w-px bg-[#EBE6DF]" aria-hidden="true" />
          <div>
            <span className="block font-mono-tabular text-xl font-medium text-[#1C1917]">
              {catalog.courses.length}
            </span>
            <span className="text-xs">Degree Courses</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-8 bg-white border border-[#D6CEBE] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#1C1917]">
              Unable to load catalog records
            </p>
            <p className="text-xs text-[#57534E] mt-1">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => refreshCatalog()}
            className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] transition-colors cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {isCatalogEmpty ? (
        <div className="bg-white border border-[#EBE6DF] rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto my-8">
          <p className="text-xs uppercase tracking-widest text-[#57534E] mb-3">
            Catalog Updates In Progress
          </p>
          <h2 className="font-display text-2xl font-medium text-[#1C1917] mb-3">
            Universities and degree programs are being added
          </h2>
          <p className="text-sm text-[#57534E] mb-6 leading-relaxed">
            Evident ClassUp is currently updating the Sri Lankan A/L university catalog. Check back soon or follow our Facebook page for new degree announcements.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="px-5 py-2.5 text-sm font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] transition-colors cursor-pointer"
          >
            About Evident ClassUp
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Zone: Stream & Mandatory 3-Basket Subject Selector */}
          <aside className="lg:col-span-4 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-6">
            {/* Step 1: Stream Selector */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  01. Select A/L Stream
                </h2>
                {(selectedStreamId !== 'all' || selectedCount > 0) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedStreamId('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    selectedStreamId === 'all'
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF] hover:border-[#D6CEBE] hover:text-[#1C1917]'
                  }`}
                >
                  All Streams
                </button>
                {catalog.streams.map((stream) => (
                  <button
                    key={stream.id}
                    type="button"
                    onClick={() => setSelectedStreamId(stream.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedStreamId === stream.id
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF] hover:border-[#D6CEBE] hover:text-[#1C1917]'
                    }`}
                  >
                    {stream.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#EBE6DF]" />

            {/* Step 2: Mandatory 3-Basket Selection */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  02. Choose 3 Subjects (1 per Basket)
                </h2>
                <span
                  className={`font-mono-tabular text-xs font-medium ${
                    isAllThreeSelected ? 'text-[#14532D]' : 'text-[#B45309]'
                  }`}
                >
                  {selectedCount} / 3 Required
                </span>
              </div>
              <p className="text-xs text-[#57534E] mb-3">
                Mandatory: select exactly one subject from Basket 1, Basket 2, and Basket 3.
              </p>

              {/* 3 Basket Slots Tray */}
              <div className="space-y-2 mb-3">
                {SUBJECT_BASKETS.map((basket) => {
                  const subId = selectedByBasket[basket.id];
                  const sub = subId ? subjectById.get(subId) : undefined;
                  const isMissingHighlighted = mandatoryWarning && !sub;
                  return (
                    <div
                      key={basket.id}
                      onClick={() => setActiveBasketTab(basket.id)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-sm transition-colors cursor-pointer ${
                        sub
                          ? 'bg-[#FBF9F5] border-[#D6CEBE] text-[#1C1917]'
                          : isMissingHighlighted
                          ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#92400E]'
                          : activeBasketTab === basket.id
                          ? 'bg-white border-[#1E3A8A] text-[#57534E]'
                          : 'bg-white border-dashed border-[#EBE6DF] text-[#78716C]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-mono-tabular text-xs font-semibold shrink-0 ${
                            sub
                              ? 'text-[#14532D]'
                              : isMissingHighlighted
                              ? 'text-[#B45309]'
                              : 'text-[#1E3A8A]'
                          }`}
                        >
                          {basket.shortLabel}
                        </span>
                        <span className="truncate">
                          {sub ? sub.name : `Choose ${basket.label} subject`}
                        </span>
                      </div>
                      {sub ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearBasketSlot(basket.id);
                          }}
                          aria-label={`Remove ${sub.name}`}
                          className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[11px] font-medium shrink-0 text-[#78716C]">
                          Required
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {mandatoryWarning && !isAllThreeSelected && (
                <div className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 mb-3">
                  Please choose a subject for{' '}
                  <strong>
                    {missingBasketIds.map((id) => getBasketLabel(id)).join(', ')}
                  </strong>{' '}
                  to complete your 3-subject eligibility check.
                </div>
              )}

              {/* Subject Search with Live Suggestions */}
              <div className="relative mb-3">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={subjectInputRef}
                  type="text"
                  value={subjectSearch}
                  onFocus={() => setSubjectSuggestionsOpen(true)}
                  onBlur={() => setTimeout(() => setSubjectSuggestionsOpen(false), 150)}
                  onChange={(e) => {
                    setSubjectSearch(e.target.value);
                    setSubjectSuggestionsOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSubjectSuggestionsOpen(false);
                    } else if (e.key === 'Enter' && subjectSuggestions.length > 0) {
                      e.preventDefault();
                      const firstSelectable = subjectSuggestions.find((s) => {
                        if (selectedBasketOfSubject.has(s.id)) return false;
                        return (
                          getConflictsForCandidate(s, resolveTargetBasket(s)).length === 0
                        );
                      });
                      if (firstSelectable) {
                        selectSubjectInBasket(firstSelectable, true);
                      }
                    }
                  }}
                  placeholder="Type subject name or code for suggestions…"
                  aria-label="Search A/L subjects"
                  aria-expanded={subjectSuggestionsOpen && subjectSuggestions.length > 0}
                  className="w-full pl-9 pr-8 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
                />
                {subjectSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubjectSearch('');
                      setSubjectSuggestionsOpen(false);
                    }}
                    aria-label="Clear subject search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Subject Typeahead Suggestions Dropdown */}
                {subjectSuggestionsOpen && subjectSearch.trim().length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Subject suggestions"
                    className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-[#EBE6DF]"
                  >
                    {subjectSuggestions.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-[#57534E]">
                        No subjects matching "{subjectSearch}"
                      </div>
                    ) : (
                      subjectSuggestions.map((sub) => {
                        const chosenBasket = selectedBasketOfSubject.get(sub.id);
                        const isChosen = Boolean(chosenBasket);
                        const conflicts = isChosen
                          ? []
                          : getConflictsForCandidate(sub, resolveTargetBasket(sub));
                        const hasConflict = conflicts.length > 0;
                        const isDisabled = isChosen || hasConflict;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            role="option"
                            disabled={isDisabled}
                            aria-selected={isChosen}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (!isDisabled) selectSubjectInBasket(sub, true);
                            }}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 ${
                              isDisabled
                                ? 'bg-[#FBF9F5] opacity-75 cursor-not-allowed'
                                : 'hover:bg-[#FBF9F5] cursor-pointer'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#1C1917] truncate">
                                {sub.name}
                              </p>
                              <p className="text-[11px] text-[#57534E] font-mono-tabular">
                                Code {sub.code} · {formatSubjectBaskets(sub.baskets)}
                              </p>
                            </div>
                            {chosenBasket ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14532D] shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                Selected in {getBasketLabel(chosenBasket)}
                              </span>
                            ) : hasConflict ? (
                              <span className="text-[11px] font-medium text-[#B45309] shrink-0 text-right">
                                Conflicts with {conflicts.map((c) => c.name).join(', ')}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#1E3A8A] font-medium shrink-0">
                                Select
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Basket Filter Tabs */}
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F0E8] rounded-lg border border-[#EBE6DF] mb-3">
                {SUBJECT_BASKETS.map((b) => {
                  const active = activeBasketTab === b.id;
                  const filled = Boolean(selectedByBasket[b.id]);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveBasketTab(b.id)}
                      className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-white text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {b.label} {filled ? '✓' : ''}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setActiveBasketTab('all')}
                  className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    activeBasketTab === 'all'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  All
                </button>
              </div>

              {selectedStreamId !== 'all' && (
                <label className="flex items-center gap-2 text-xs text-[#57534E] mb-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAllStreamSubjects}
                    onChange={(e) => setShowAllStreamSubjects(e.target.checked)}
                    className="rounded border-[#D6CEBE] text-[#1E3A8A] focus:ring-[#1E3A8A]"
                  />
                  Show subjects from other streams too
                </label>
              )}

              {/* Subject List for Active Basket */}
              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-10 rounded-lg bg-[#F4F0E8] animate-pulse"
                    />
                  ))
                ) : visibleSubjects.length === 0 ? (
                  <p className="text-xs text-[#57534E] py-4 text-center">
                    No subjects match this basket and stream filter.
                  </p>
                ) : (
                  visibleSubjects.map((subject) => {
                    const chosenBasket = selectedBasketOfSubject.get(subject.id);
                    const isSelectedHere =
                      activeBasketTab === 'all'
                        ? Boolean(chosenBasket)
                        : chosenBasket === activeBasketTab;
                    const isLockedElsewhere =
                      Boolean(chosenBasket) &&
                      activeBasketTab !== 'all' &&
                      chosenBasket !== activeBasketTab;
                    const targetBasket =
                      activeBasketTab !== 'all'
                        ? activeBasketTab
                        : resolveTargetBasket(subject);
                    const conflicts =
                      isSelectedHere || isLockedElsewhere
                        ? []
                        : getConflictsForCandidate(subject, targetBasket);
                    const hasConflict = conflicts.length > 0;
                    const isDisabled = isLockedElsewhere || hasConflict;

                    return (
                      <button
                        key={subject.id}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => selectSubjectInBasket(subject)}
                        className={`w-full min-h-[40px] px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 transition-colors ${
                          isSelectedHere
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] cursor-pointer'
                            : isDisabled
                            ? 'bg-[#FBF9F5] text-[#78716C] border-dashed border-[#D6CEBE] opacity-75 cursor-not-allowed'
                            : 'bg-white text-[#1C1917] border-[#EBE6DF] hover:bg-[#FBF9F5] hover:border-[#D6CEBE] cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="truncate block font-medium">{subject.name}</span>
                          {isLockedElsewhere && chosenBasket ? (
                            <span className="text-[11px] text-[#B45309] block">
                              Already selected in {getBasketLabel(chosenBasket)}
                            </span>
                          ) : hasConflict ? (
                            <span className="text-[11px] text-[#B45309] block">
                              Conflicts with {conflicts.map((c) => c.name).join(', ')}
                            </span>
                          ) : activeBasketTab === 'all' ? (
                            <span
                              className={`text-[11px] block ${
                                isSelectedHere ? 'text-white/80' : 'text-[#78716C]'
                              }`}
                            >
                              {formatSubjectBaskets(subject.baskets)}
                              {chosenBasket ? ` · Selected in ${getBasketLabel(chosenBasket)}` : ''}
                            </span>
                          ) : subject.baskets.length > 1 ? (
                            <span
                              className={`text-[11px] block ${
                                isSelectedHere ? 'text-white/80' : 'text-[#78716C]'
                              }`}
                            >
                              Also in{' '}
                              {formatSubjectBaskets(
                                subject.baskets.filter((b) => b !== activeBasketTab)
                              )}
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={`font-mono-tabular text-xs shrink-0 ${
                            isSelectedHere ? 'text-white/80' : 'text-[#78716C]'
                          }`}
                        >
                          {subject.code}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={handleVerifySelection}
                className={`w-full mt-4 py-2.5 px-4 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  isAllThreeSelected
                    ? 'bg-[#14532D] text-white hover:bg-[#166534]'
                    : 'bg-[#1E3A8A] text-white hover:bg-[#172E6E]'
                }`}
              >
                {isAllThreeSelected
                  ? '3 / 3 Basket Subjects Selected — Showing Eligibility'
                  : `Check Eligibility (${selectedCount} / 3 Selected)`}
              </button>
            </div>
          </aside>

          {/* Right Zone: Matching Degree Programs */}
          <div className="lg:col-span-8 space-y-5">
            {/* Summary & Filter Strip */}
            <div className="bg-white border border-[#EBE6DF] rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EBE6DF]">
                <div className="flex flex-wrap items-baseline gap-4 text-sm">
                  {!isAllThreeSelected ? (
                    <span className="text-[#57534E]">
                      Showing{' '}
                      <strong className="font-mono-tabular text-[#1C1917]">
                        {filteredResults.length}
                      </strong>{' '}
                      courses ·{' '}
                      <span className="text-[#B45309] font-medium">
                        Select 3 subjects (1 per Basket) for eligibility results
                      </span>
                    </span>
                  ) : (
                    <>
                      <span className="text-[#14532D] font-medium">
                        <span className="font-mono-tabular font-semibold">
                          {counts.eligible}
                        </span>{' '}
                        Eligible
                      </span>
                      {counts.nearMatch > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#D6CEBE]">
                            ·
                          </span>
                          <span className="text-[#B45309]">
                            <span className="font-mono-tabular font-semibold">
                              {counts.nearMatch}
                            </span>{' '}
                            1 Subject Away
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-[#D6CEBE]">
                        ·
                      </span>
                      <span className="text-[#57534E]">
                        <span className="font-mono-tabular text-[#1C1917]">
                          {counts.eligibleUniversities}
                        </span>{' '}
                        Universities
                      </span>
                    </>
                  )}
                </div>

                {isAllThreeSelected && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNearMatches((prev) => !prev)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        showNearMatches
                          ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                          : 'bg-white text-[#57534E] border-[#EBE6DF] hover:text-[#1C1917]'
                      }`}
                    >
                      {showNearMatches ? 'Showing' : 'Show'} 1-Subject-Away
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowIneligible((prev) => !prev)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        showIneligible
                          ? 'bg-[#F4F0E8] text-[#1C1917] border-[#D6CEBE]'
                          : 'bg-white text-[#57534E] border-[#EBE6DF] hover:text-[#1C1917]'
                      }`}
                    >
                      {showIneligible ? 'Showing' : 'Show'} Non-Matching
                    </button>
                  </div>
                )}
              </div>

              {/* Course Search with Typeahead Suggestions + University Filter */}
              <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full pl-9 pr-8 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
                  />
                  {courseSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseSearch('');
                        setCourseSuggestionsOpen(false);
                      }}
                      aria-label="Clear course search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Course Typeahead Suggestions Dropdown */}
                  {courseSuggestionsOpen && courseSearch.trim().length > 0 && (
                    <div
                      role="listbox"
                      aria-label="Course suggestions"
                      className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-[#EBE6DF]"
                    >
                      {courseSuggestions.length === 0 ? (
                        <div className="px-3 py-2.5 text-xs text-[#57534E]">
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
                            className="w-full px-3 py-2.5 text-left text-xs hover:bg-[#FBF9F5] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#1C1917] truncate">
                                {item.course.name}
                              </p>
                              <p className="text-[11px] text-[#57534E] truncate">
                                {item.university?.shortCode ?? item.course.universityId} · Code{' '}
                                {item.course.courseCode}
                              </p>
                            </div>
                            {isAllThreeSelected && (
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  item.status === 'eligible'
                                    ? 'text-[#14532D]'
                                    : item.status === 'near-match'
                                    ? 'text-[#B45309]'
                                    : 'text-[#78716C]'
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
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#1E3A8A]"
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

            {/* Mandatory 3-Basket Banner when incomplete */}
            {!loading && !isAllThreeSelected && (
              <div className="bg-[#FBF9F5] border border-[#D6CEBE] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#57534E]">
                  <span className="font-semibold text-[#1C1917]">
                    3-Basket Selection Incomplete ({selectedCount}/3):
                  </span>{' '}
                  Choose 1 subject from{' '}
                  {missingBasketIds.map((id) => getBasketLabel(id)).join(', ')} to evaluate your degree eligibility.
                </div>
                {missingBasketIds[0] && (
                  <button
                    type="button"
                    onClick={() => setActiveBasketTab(missingBasketIds[0])}
                    className="px-3 py-1.5 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] cursor-pointer shrink-0"
                  >
                    Select {getBasketLabel(missingBasketIds[0])} →
                  </button>
                )}
              </div>
            )}

            {/* Results List */}
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-[#EBE6DF] rounded-xl animate-pulse"
                  />
                ))}
              </div>
            ) : filteredResults.length === 0 ? (
              <div className="bg-white border border-[#EBE6DF] rounded-xl p-10 text-center">
                <h3 className="font-display text-xl font-medium text-[#1C1917] mb-2">
                  No degree programs match this combination
                </h3>
                <p className="text-sm text-[#57534E] max-w-md mx-auto mb-5">
                  Try switching to All Streams, enabling 1-Subject-Away suggestions, or changing one of your 3 Basket subjects.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  {!showNearMatches && (
                    <button
                      type="button"
                      onClick={() => setShowNearMatches(true)}
                      className="px-4 py-2 text-xs font-medium bg-white border border-[#D6CEBE] text-[#1C1917] rounded-lg hover:bg-[#F4F0E8] cursor-pointer"
                    >
                      Show 1-Subject-Away
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] cursor-pointer"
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

                  return (
                    <article
                      key={result.course.id}
                      className="bg-white border border-[#EBE6DF] rounded-xl transition-colors hover:border-[#D6CEBE]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCourseId(isExpanded ? null : result.course.id)
                        }
                        className="w-full text-left p-5 sm:p-6 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] rounded-xl"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-2">
                          <span className="font-mono-tabular font-medium text-[#1C1917]">
                            {uni?.shortCode ?? 'UNI'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{uni?.name ?? result.course.universityId}</span>
                          {result.course.facultyName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{result.course.facultyName}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            Code {result.course.courseCode}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-4">
                          <h3 className="font-display text-xl font-medium text-[#1C1917]">
                            {result.course.name}
                          </h3>
                          <span className="text-[#57534E] shrink-0 mt-1">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </span>
                        </div>

                        {/* Status & Pathway Summary */}
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                          {!isAllThreeSelected ? (
                            <span className="text-[#57534E]">
                              Streams: {streamLabels || 'Any Stream'} ·{' '}
                              {result.course.pathways.length} 3-basket pathway
                              {result.course.pathways.length === 1 ? '' : 's'}
                            </span>
                          ) : result.status === 'eligible' ? (
                            <span className="inline-flex items-center gap-1.5 text-[#14532D] font-medium">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Eligible</span>
                              <span className="font-normal text-[#57534E]">
                                — {result.bestPathway?.summaryText}
                              </span>
                            </span>
                          ) : result.status === 'near-match' ? (
                            <span className="inline-flex items-center gap-1.5 text-[#B45309] font-medium">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span>1 Subject Away</span>
                              <span className="font-normal text-[#57534E]">
                                — {result.bestPathway?.summaryText}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[#57534E] font-medium">
                              <X className="w-4 h-4 shrink-0" />
                              <span>Not Eligible</span>
                              <span className="font-normal text-[#57534E]">
                                —{' '}
                                {result.bestPathway?.summaryText ??
                                  'Does not match selected stream or 3-basket subjects'}
                              </span>
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Expanded Details */}
                      {isExpanded && (
                        <div className="px-5 sm:px-6 pb-6 pt-4 border-t border-[#EBE6DF] space-y-4">
                          {result.course.overview && (
                            <p className="text-sm text-[#57534E] leading-relaxed">
                              {result.course.overview}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-6 text-xs text-[#57534E]">
                            <div>
                              <span className="block text-[#78716C] mb-0.5">
                                Allowed Streams
                              </span>
                              <span className="text-[#1C1917] font-medium">
                                {streamLabels || 'Open'}
                              </span>
                            </div>
                            {result.course.durationYears && (
                              <div>
                                <span className="block text-[#78716C] mb-0.5">
                                  Duration
                                </span>
                                <span className="font-mono-tabular text-[#1C1917] font-medium">
                                  {result.course.durationYears} Years
                                </span>
                              </div>
                            )}
                            {result.course.medium && (
                              <div>
                                <span className="block text-[#78716C] mb-0.5">
                                  Medium
                                </span>
                                <span className="text-[#1C1917] font-medium">
                                  {result.course.medium}
                                </span>
                              </div>
                            )}
                          </div>

                          {isAllThreeSelected &&
                            result.bestPathway?.exclusionConflicts &&
                            result.bestPathway.exclusionConflicts.length > 0 && (
                              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3.5 py-2.5 text-xs text-[#92400E]">
                                <span className="font-semibold">Combination Conflict:</span>{' '}
                                {result.bestPathway.summaryText}
                              </div>
                            )}

                          {result.course.excludedSubjectGroups &&
                            result.course.excludedSubjectGroups.length > 0 && (
                              <div>
                                <h4 className="text-xs uppercase tracking-wider text-[#57534E] mb-1.5">
                                  Subject Combination Restrictions (At Most 1 per Group)
                                </h4>
                                <ul className="space-y-1 text-xs text-[#57534E]">
                                  {result.course.excludedSubjectGroups.map((group, gIdx) => (
                                    <li key={gIdx}>
                                      <span className="font-medium text-[#1C1917]">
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
                            <h4 className="text-xs uppercase tracking-wider text-[#57534E] mb-2">
                              Accepted 3-Basket Subject Pathways
                            </h4>
                            <div className="space-y-3">
                              {result.course.pathways.map((pathway, idx) => {
                                const combos = generateValidCombinationsPreview(
                                  pathway,
                                  subjectById,
                                  6,
                                  result.course.excludedSubjectGroups
                                );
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
                                    className="bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg px-4 py-3 text-xs space-y-2.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <p className="font-medium text-[#1C1917]">
                                        {pathway.label || `Pathway ${idx + 1}`}
                                      </p>
                                      {totalCombos > 0 && (
                                        <span className="font-mono-tabular text-[11px] text-[#57534E]">
                                          {totalCombos} combination{totalCombos === 1 ? '' : 's'}
                                        </span>
                                      )}
                                    </div>

                                    {hasBasketPools(pathway) && (
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                                              className={`rounded-md border px-2.5 py-2 ${
                                                isConflicting
                                                  ? 'bg-[#FFFBEB] border-[#FDE68A]'
                                                  : isAllThreeSelected && isMatched
                                                  ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                                                  : 'bg-white border-[#EBE6DF]'
                                              }`}
                                            >
                                              <p className="font-semibold text-[#1C1917] mb-1">
                                                {b.label} (
                                                {isAllMode
                                                  ? `All ${catalog.subjects.length}`
                                                  : poolIds.length}
                                                )
                                              </p>
                                              {isConflicting && chosenSubject ? (
                                                <p className="text-[11px] font-medium text-[#B45309] mb-1">
                                                  Conflict: {chosenSubject.name}
                                                </p>
                                              ) : (
                                                matchedSubject && (
                                                  <p className="text-[11px] font-medium text-[#14532D] mb-1">
                                                    Matched: {matchedSubject.name}
                                                  </p>
                                                )
                                              )}
                                              <p className="text-[#57534E] leading-relaxed">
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

                                    {combos.length > 0 && (
                                      <ul className="space-y-1 text-[#57534E] pt-1 border-t border-[#EBE6DF]">
                                        {combos.map((combo, cIdx) => (
                                          <li key={cIdx}>· {combo}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
