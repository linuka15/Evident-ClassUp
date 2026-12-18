import React, { useMemo, useRef, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import {
  countTotalBasketCombinations,
  getPathwayBasketPool,
  hasBasketPools,
} from '../lib/eligibility';
import {
  ALSubject,
  AppSection,
  formatStudentSlots,
  formatVisitorSummaryText,
  getStudentSlotLabel,
  getStudentSlotShortLabel,
  isAllSubjectsPool,
  SUBJECT_BASKETS,
  SubjectBasketId,
} from '../types/catalog';

interface UniversityDirectoryProps {
  onNavigate: (section: AppSection) => void;
}

export function UniversityDirectory({ onNavigate }: UniversityDirectoryProps) {
  const { catalog, loading } = useCatalog();
  const [viewMode, setViewMode] = useState<'universities' | 'subjects'>('universities');
  const [selectedUniId, setSelectedUniId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [uniSuggestionsOpen, setUniSuggestionsOpen] = useState(false);

  const [subjectSearch, setSubjectSearch] = useState('');
  const [subjectSuggestionsOpen, setSubjectSuggestionsOpen] = useState(false);
  const [basketFilter, setBasketFilter] = useState<SubjectBasketId | 'all'>('all');
  const prospectusRef = useRef<HTMLDivElement>(null);

  const handleSelectUniversity = (uniId: string) => {
    setSelectedUniId(uniId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        prospectusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const subjectById = useMemo(() => {
    const map = new Map<string, ALSubject>();
    catalog.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [catalog.subjects]);

  const allCatalogSubjectIds = useMemo(
    () => catalog.subjects.map((s) => s.id),
    [catalog.subjects]
  );

  const streamById = useMemo(() => {
    const map = new Map<string, string>();
    catalog.streams.forEach((st) => map.set(st.id, st.name));
    return map;
  }, [catalog.streams]);

  const universityById = useMemo(() => {
    const map = new Map<string, (typeof catalog.universities)[number]>();
    catalog.universities.forEach((u) => map.set(u.id, u));
    return map;
  }, [catalog.universities]);

  const filteredUniversities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog.universities;
    const matchingUniIdsFromCourses = new Set(
      catalog.courses
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q)
        )
        .map((c) => c.universityId)
    );
    return catalog.universities.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.shortCode.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        matchingUniIdsFromCourses.has(u.id)
    );
  }, [catalog.universities, catalog.courses, search]);

  const uniAndCourseSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { universities: [], courses: [] };
    const universities = catalog.universities
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.shortCode.toLowerCase().includes(q) ||
          u.city.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const courses = catalog.courses
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q)
      )
      .slice(0, 6);
    return { universities, courses };
  }, [catalog.universities, catalog.courses, search]);

  const activeUniversity = useMemo(() => {
    if (selectedUniId) {
      const found = filteredUniversities.find((u) => u.id === selectedUniId);
      if (found) return found;
    }
    return filteredUniversities[0] ?? null;
  }, [filteredUniversities, selectedUniId]);

  const coursesForActiveUni = useMemo(() => {
    if (!activeUniversity) return [];
    const q = search.trim().toLowerCase();
    const uniCourses = catalog.courses.filter(
      (c) => c.universityId === activeUniversity.id
    );
    if (!q) return uniCourses;
    const matched = uniCourses.filter(
      (c) => c.name.toLowerCase().includes(q) || c.courseCode.toLowerCase().includes(q)
    );
    return matched.length > 0 ? matched : uniCourses;
  }, [catalog.courses, activeUniversity, search]);

  const subjectCourseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const course of catalog.courses) {
      const referenced = new Set<string>();
      let includesAllSubjects = false;
      for (const p of course.pathways) {
        for (const pool of [
          p.basket1SubjectIds ?? [],
          p.basket2SubjectIds ?? [],
          p.basket3SubjectIds ?? [],
        ]) {
          if (isAllSubjectsPool(pool)) {
            includesAllSubjects = true;
          } else {
            pool.forEach((id) => referenced.add(id));
          }
        }
        (p.requiredSubjectIds ?? []).forEach((id) => referenced.add(id));
        (p.electiveSubjectIds ?? []).forEach((id) => referenced.add(id));
      }
      if (includesAllSubjects) {
        catalog.subjects.forEach((sub) => referenced.add(sub.id));
      }
      referenced.forEach((subId) => {
        counts.set(subId, (counts.get(subId) ?? 0) + 1);
      });
    }
    return counts;
  }, [catalog.courses, catalog.subjects]);

  const subjectSuggestions = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return [];
    return catalog.subjects
      .filter(
        (sub) =>
          sub.name.toLowerCase().includes(q) ||
          sub.code.toLowerCase().includes(q) ||
          formatStudentSlots(sub.baskets).toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [catalog.subjects, subjectSearch]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    return catalog.subjects.filter((sub) => {
      const matchesBasket =
        basketFilter === 'all' || sub.baskets.includes(basketFilter);
      const matchesQuery =
        !q ||
        sub.name.toLowerCase().includes(q) ||
        sub.code.toLowerCase().includes(q);
      return matchesBasket && matchesQuery;
    });
  }, [catalog.subjects, basketFilter, subjectSearch]);

  return (
    <div>
      {/* Alternating Institutional Directory Header */}
      <div className="bg-[#FFFFFF] dark:bg-[#0F172A] border-b border-[#E5E7EB] dark:border-[#1E293B] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold tracking-wider text-[#1E3A8A] dark:text-[#60A5FA] mb-1">
              Institutional Directory
            </p>
            <h1 className="font-sans text-xl sm:text-3xl font-bold text-[#111827] dark:text-[#FFFFFF] tracking-tight">
              Universities &amp; Subject Index
            </h1>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-1 p-1 bg-[#EFF1F5] dark:bg-[#131C2E] rounded-lg border border-[#E5E7EB] dark:border-[#1E293B] w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewMode('universities')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap text-center ${
                  viewMode === 'universities'
                    ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#111827] dark:text-[#FFFFFF] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                }`}
              >
                Universities ({catalog.universities.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('subjects')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap text-center ${
                  viewMode === 'subjects'
                    ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#111827] dark:text-[#FFFFFF] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#FFFFFF]'
                }`}
              >
                A/L Subjects ({catalog.subjects.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Directory Content Workspace */}
      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8">
        {loading ? (
          <div className="h-64 bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl animate-pulse" />
        ) : viewMode === 'universities' ? (
          catalog.universities.length === 0 ? (
            <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-10 text-center max-w-xl mx-auto">
              <h2 className="font-sans text-xl font-bold text-[#111827] dark:text-[#FFFFFF] mb-2">
                University directory is being updated
              </h2>
              <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] mb-5">
                Sri Lankan universities and degree programs will appear here once published.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('finder')}
                className="px-4 py-2 text-xs font-semibold bg-[#1E3A8A] hover:bg-[#172554] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white rounded-lg cursor-pointer"
              >
                Back to Eligibility Finder
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
              {/* University & Course Search List */}
              <div className="lg:col-span-4 bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-3.5 sm:p-4 space-y-3 transition-colors duration-200">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7280] dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onFocus={() => setUniSuggestionsOpen(true)}
                    onBlur={() => setTimeout(() => setUniSuggestionsOpen(false), 150)}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setUniSuggestionsOpen(true);
                    }}
                    placeholder="Type university or course name…"
                    aria-label="Search universities or degree courses"
                    className="w-full pl-9 pr-8 py-2 text-sm bg-[#F6F7F9] dark:bg-[#0B111E] border border-[#E5E7EB] dark:border-[#334155] rounded-lg text-[#1A1D20] dark:text-[#F1F5F9] placeholder:text-[#6B7280] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setUniSuggestionsOpen(false);
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-[#64748B] hover:text-[#1A1D20] dark:hover:text-[#F1F5F9] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {uniSuggestionsOpen &&
                    search.trim().length > 0 &&
                    (uniAndCourseSuggestions.universities.length > 0 ||
                      uniAndCourseSuggestions.courses.length > 0) && (
                      <div
                        role="listbox"
                        aria-label="University and course suggestions"
                        className="absolute z-20 left-0 right-0 mt-1 bg-[#FFFFFF] dark:bg-[#161F33] border border-[#D1D5DB] dark:border-[#334155] rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#1E293B]"
                      >
                        {uniAndCourseSuggestions.universities.map((uni) => (
                          <button
                            key={`u-${uni.id}`}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectUniversity(uni.id);
                              setSearch(uni.name);
                              setUniSuggestionsOpen(false);
                            }}
                            className="w-full px-3 py-2 text-left text-xs hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B] cursor-pointer"
                          >
                            <p className="font-medium text-[#1A1D20] dark:text-[#F1F5F9]">{uni.name}</p>
                            <p className="text-[11px] text-[#5A626A] dark:text-[#94A3B8]">
                              University · {uni.shortCode} · {uni.city}
                            </p>
                          </button>
                        ))}
                        {uniAndCourseSuggestions.courses.map((course) => {
                          const uni = universityById.get(course.universityId);
                          return (
                            <button
                              key={`c-${course.id}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectUniversity(course.universityId);
                                setSearch(course.name);
                                setUniSuggestionsOpen(false);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B] cursor-pointer"
                            >
                              <p className="font-medium text-[#1A1D20] dark:text-[#F1F5F9]">{course.name}</p>
                              <p className="text-[11px] text-[#5A626A] dark:text-[#94A3B8]">
                                Course ({course.courseCode}) · {uni?.shortCode ?? course.universityId}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2 max-h-60 sm:max-h-72 lg:max-h-[560px] overflow-y-auto">
                  {filteredUniversities.map((uni) => {
                    const isActive = activeUniversity?.id === uni.id;
                    const courseCount = catalog.courses.filter(
                      (c) => c.universityId === uni.id
                    ).length;
                    return (
                      <button
                        key={uni.id}
                        type="button"
                        onClick={() => handleSelectUniversity(uni.id)}
                        className={`w-full text-left px-3 sm:px-3.5 py-2.5 sm:py-3 rounded-lg border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                            : 'bg-[#FFFFFF] dark:bg-[#0F172A] text-[#1A1D20] dark:text-[#F1F5F9] border-[#E5E7EB] dark:border-[#1E293B] hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span
                            className={`font-mono-tabular font-bold ${
                              isActive ? 'text-white/95' : 'text-[#6D28D9] dark:text-[#C084FC]'
                            }`}
                          >
                            {uni.shortCode}
                          </span>
                          <span
                            className={`font-mono-tabular ${
                              isActive ? 'text-white/85' : 'text-[#4B5563] dark:text-[#94A3B8]'
                            }`}
                          >
                            {courseCount} course{courseCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        <p className="text-sm sm:text-[15px] font-semibold leading-snug">{uni.name}</p>
                        <p
                          className={`text-xs mt-1 ${
                            isActive ? 'text-white/85' : 'text-[#4B5563] dark:text-[#CBD5E1]'
                          }`}
                        >
                          {uni.city}
                          {uni.province ? ` · ${uni.province}` : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active University Prospectus */}
              <div ref={prospectusRef} className="lg:col-span-8 scroll-mt-24">
                {activeUniversity && (
                  <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 transition-colors duration-200">
                    <div className="border-b border-[#E5E7EB] dark:border-[#1E293B] pb-5 sm:pb-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] mb-2">
                        <span className="font-mono-tabular font-bold text-[#6D28D9] dark:text-[#C084FC]">
                          {activeUniversity.shortCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeUniversity.type}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {activeUniversity.city}
                          {activeUniversity.province
                            ? `, ${activeUniversity.province}`
                            : ''}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-2.5 sm:gap-4">
                        <h2 className="font-sans text-xl sm:text-2xl lg:text-3xl font-bold text-[#6D28D9] dark:text-[#C084FC] tracking-tight">
                          {activeUniversity.name}
                        </h2>
                        {activeUniversity.website && /^https?:\/\//i.test(activeUniversity.website) && (
                          <a
                            href={activeUniversity.website}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:text-[#172554] dark:hover:text-[#BFDBFE] hover:underline shrink-0"
                          >
                            Official Website
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      {activeUniversity.notes && (
                        <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] mt-3 leading-relaxed">
                          {activeUniversity.notes}
                        </p>
                      )}

                      {activeUniversity.faculties.length > 0 && (
                        <div className="mt-4 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                          <span className="font-semibold text-[#111827] dark:text-[#FFFFFF]">Faculties: </span>
                          {activeUniversity.faculties.join(' · ')}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold tracking-wider text-[#4B5563] dark:text-[#CBD5E1] mb-4">
                        Degree Programs ({coursesForActiveUni.length})
                      </h3>

                      {coursesForActiveUni.length === 0 ? (
                        <p className="text-sm text-[#5A626A] dark:text-[#94A3B8] py-6">
                          No degree programs linked to this university yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#E5E7EB] dark:divide-[#1E293B]">
                          {coursesForActiveUni.map((course) => (
                            <div key={course.id} className="py-4 sm:py-5 first:pt-0 last:pb-0">
                              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline justify-between gap-1 sm:gap-2 mb-1.5">
                                <h4 className="font-sans text-base sm:text-lg lg:text-xl font-bold text-[#111827] dark:text-[#FFFFFF] leading-snug tracking-tight">
                                  {course.name}
                                </h4>
                                <div className="flex items-center gap-2 font-mono-tabular text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] shrink-0">
                                  <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                                    Code {course.courseCode}
                                  </span>
                                  {course.durationYears && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-[#374151] dark:text-[#CBD5E1] font-medium">
                                        {course.durationYears} Years
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <p className="text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1] mb-2.5">
                                {course.facultyName ? `${course.facultyName} · ` : ''}
                                Streams:{' '}
                                {course.allowedStreamIds
                                  .map((id) => streamById.get(id) ?? id)
                                  .join(', ') || 'Open'}
                              </p>
                              <div className="space-y-2 text-xs text-[#1A1D20] dark:text-[#F1F5F9]">
                                {course.pathways.map((p, idx) => {
                                  const totalCombos = countTotalBasketCombinations(
                                    p,
                                    allCatalogSubjectIds,
                                    course.excludedSubjectGroups,
                                    subjectById
                                  );
                                  return (
                                    <div key={idx} className="text-[#5A626A] dark:text-[#94A3B8]">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-medium text-[#1A1D20] dark:text-[#F1F5F9]">
                                          {formatVisitorSummaryText(
                                            p.label || `Pathway ${idx + 1}`
                                          )}
                                        </p>
                                        {totalCombos > 0 && (
                                          <span className="font-mono-tabular text-[11px] text-[#5A626A] dark:text-[#94A3B8]">
                                            {totalCombos} combination{totalCombos === 1 ? '' : 's'}
                                          </span>
                                        )}
                                      </div>
                                      {hasBasketPools(p) && (
                                        <p className="text-[11px] text-[#6B7280] dark:text-[#64748B] mt-0.5">
                                          {SUBJECT_BASKETS.map((b) => {
                                            const ids = getPathwayBasketPool(p, b.id);
                                            return `${getStudentSlotShortLabel(b.id)}: ${
                                              isAllSubjectsPool(ids)
                                                ? 'All Subjects (existing & future)'
                                                : ids
                                                    .map((id) => subjectById.get(id)?.name ?? id)
                                                    .join(', ')
                                            }`;
                                          }).join('  ·  ')}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        ) : (
          /* Subjects Index Table with Basket categorization and typeahead search */
          <div className="space-y-4">
            <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors duration-200">
              <div className="relative w-full lg:flex-1 lg:min-w-[220px]">
                <Search className="w-4 h-4 text-[#6B7280] dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={subjectSearch}
                  onFocus={() => setSubjectSuggestionsOpen(true)}
                  onBlur={() => setTimeout(() => setSubjectSuggestionsOpen(false), 150)}
                  onChange={(e) => {
                    setSubjectSearch(e.target.value);
                    setSubjectSuggestionsOpen(true);
                  }}
                  placeholder="Type subject name or code for suggestions…"
                  aria-label="Filter subjects index"
                  className="w-full pl-9 pr-8 py-2 text-sm bg-[#F6F7F9] dark:bg-[#0B111E] border border-[#E5E7EB] dark:border-[#334155] rounded-lg text-[#1A1D20] dark:text-[#F1F5F9] placeholder:text-[#6B7280] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#60A5FA]"
                />
                {subjectSearch && (
                  <button
                    type="button"
                    onClick={() => setSubjectSearch('')}
                    aria-label="Clear subject search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-[#64748B] hover:text-[#1A1D20] dark:hover:text-[#F1F5F9] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {subjectSuggestionsOpen && subjectSuggestions.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Subject index suggestions"
                    className="absolute z-20 left-0 right-0 mt-1 bg-[#FFFFFF] dark:bg-[#161F33] border border-[#D1D5DB] dark:border-[#334155] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#1E293B]"
                  >
                    {subjectSuggestions.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSubjectSearch(sub.name);
                          setBasketFilter(sub.baskets[0] ?? 'all');
                          setSubjectSuggestionsOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-medium text-[#1A1D20] dark:text-[#F1F5F9]">{sub.name}</span>
                        <span className="text-[#5A626A] dark:text-[#94A3B8] font-mono-tabular">
                          {sub.code} · {formatStudentSlots(sub.baskets)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBasketFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                    basketFilter === 'all'
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                      : 'bg-[#F6F7F9] dark:bg-[#0B111E] text-[#5A626A] dark:text-[#94A3B8] border-[#E5E7EB] dark:border-[#1E293B] hover:text-[#1A1D20] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  All Subjects
                </button>
                {SUBJECT_BASKETS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBasketFilter(b.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                      basketFilter === b.id
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-[#2563EB] dark:border-[#2563EB]'
                        : 'bg-[#F6F7F9] dark:bg-[#0B111E] text-[#5A626A] dark:text-[#94A3B8] border-[#E5E7EB] dark:border-[#1E293B] hover:text-[#1A1D20] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {getStudentSlotLabel(b.id)}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#FFFFFF] dark:bg-[#131C2E] border border-[#E5E7EB] dark:border-[#1E293B] rounded-xl overflow-hidden transition-colors duration-200">
              {/* Mobile & Small Tablet Cards */}
              <div className="md:hidden divide-y divide-[#E5E7EB] dark:divide-[#1E293B]">
                {filteredSubjects.length === 0 ? (
                  <div className="py-10 px-4 text-center text-sm text-[#5A626A] dark:text-[#94A3B8]">
                    No A/L subjects match this filter.
                  </div>
                ) : (
                  filteredSubjects.map((sub) => (
                    <div key={sub.id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-[#111827] dark:text-[#FFFFFF] leading-snug">
                          {sub.name}
                        </p>
                        <span className="font-mono-tabular text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] shrink-0">
                          {sub.code}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                          {formatStudentSlots(sub.baskets)}
                        </span>
                        <span className="font-mono-tabular text-[#4B5563] dark:text-[#CBD5E1]">
                          {subjectCourseCounts.get(sub.id) ?? 0} linked courses
                        </span>
                      </div>
                      <p className="text-xs text-[#5A626A] dark:text-[#94A3B8]">
                        {sub.streamIds.map((id) => streamById.get(id) ?? id).join(' · ') || 'General'}
                        {sub.isCommon ? ' · Cross-stream' : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Tablet (md+) & Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] dark:border-[#1E293B] bg-[#F6F7F9] dark:bg-[#0F172A] text-xs font-semibold tracking-wider text-[#5A626A] dark:text-[#94A3B8]">
                      <th className="py-3 px-5 font-semibold">Code</th>
                      <th className="py-3 px-5 font-semibold">Subject</th>
                      <th className="py-3 px-5 font-semibold">Subject Slot</th>
                      <th className="py-3 px-5 font-semibold">Streams</th>
                      <th className="py-3 px-5 font-semibold text-right">
                        Linked Courses
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#1E293B]">
                    {filteredSubjects.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-[#5A626A] dark:text-[#94A3B8]">
                          No A/L subjects match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredSubjects.map((sub) => (
                        <tr key={sub.id} className="hover:bg-[#F6F7F9] dark:hover:bg-[#1E293B]/60 transition-colors">
                          <td className="py-3.5 px-5 font-mono-tabular text-xs text-[#5A626A] dark:text-[#94A3B8]">
                            {sub.code}
                          </td>
                          <td className="py-3.5 px-5 font-medium text-[#1A1D20] dark:text-[#F1F5F9]">
                            {sub.name}
                            {sub.isCommon && (
                              <span className="ml-2 text-xs font-normal text-[#5A626A] dark:text-[#94A3B8]">
                                · Cross-stream
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-xs font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
                            {formatStudentSlots(sub.baskets)}
                          </td>
                          <td className="py-3.5 px-5 text-xs text-[#5A626A] dark:text-[#94A3B8]">
                            {sub.streamIds.map((id) => streamById.get(id) ?? id).join(' · ') ||
                              'General'}
                          </td>
                          <td className="py-3.5 px-5 font-mono-tabular text-right text-[#1A1D20] dark:text-[#F1F5F9]">
                            {subjectCourseCounts.get(sub.id) ?? 0}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
