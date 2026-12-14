import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import {
  generateValidCombinationsPreview,
  getPathwayBasketPool,
  hasBasketPools,
} from '../lib/eligibility';
import {
  ALSubject,
  AppSection,
  formatSubjectBaskets,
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

  const subjectById = useMemo(() => {
    const map = new Map<string, ALSubject>();
    catalog.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [catalog.subjects]);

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
          formatSubjectBaskets(sub.baskets).toLowerCase().includes(q)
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
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="border-b border-[#EBE6DF] pb-6 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#57534E] mb-2">
            Institutional Directory
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">
            Universities & Subject Index
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F0E8] rounded-lg border border-[#EBE6DF]">
          <button
            type="button"
            onClick={() => setViewMode('universities')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'universities'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Universities ({catalog.universities.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('subjects')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'subjects'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            A/L Subjects ({catalog.subjects.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 bg-white border border-[#EBE6DF] rounded-xl animate-pulse" />
      ) : viewMode === 'universities' ? (
        catalog.universities.length === 0 ? (
          <div className="bg-white border border-[#EBE6DF] rounded-xl p-10 text-center max-w-xl mx-auto">
            <h2 className="font-display text-xl font-medium text-[#1C1917] mb-2">
              University directory is being updated
            </h2>
            <p className="text-sm text-[#57534E] mb-5">
              Sri Lankan universities and degree programs will appear here once published.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('finder')}
              className="px-4 py-2 text-xs font-medium bg-[#1E3A8A] text-white rounded-lg hover:bg-[#172E6E] cursor-pointer"
            >
              Back to Eligibility Finder
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* University & Course Search List */}
            <div className="lg:col-span-4 bg-white border border-[#EBE6DF] rounded-xl p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full pl-9 pr-8 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setUniSuggestionsOpen(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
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
                      className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-[#EBE6DF]"
                    >
                      {uniAndCourseSuggestions.universities.map((uni) => (
                        <button
                          key={`u-${uni.id}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedUniId(uni.id);
                            setSearch(uni.name);
                            setUniSuggestionsOpen(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-[#FBF9F5] cursor-pointer"
                        >
                          <p className="font-medium text-[#1C1917]">{uni.name}</p>
                          <p className="text-[11px] text-[#57534E]">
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
                              setSelectedUniId(course.universityId);
                              setSearch(course.name);
                              setUniSuggestionsOpen(false);
                            }}
                            className="w-full px-3 py-2 text-left text-xs hover:bg-[#FBF9F5] cursor-pointer"
                          >
                            <p className="font-medium text-[#1C1917]">{course.name}</p>
                            <p className="text-[11px] text-[#57534E]">
                              Course ({course.courseCode}) · {uni?.shortCode ?? course.universityId}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>

              <div className="space-y-1.5 max-h-[560px] overflow-y-auto">
                {filteredUniversities.map((uni) => {
                  const isActive = activeUniversity?.id === uni.id;
                  const courseCount = catalog.courses.filter(
                    (c) => c.universityId === uni.id
                  ).length;
                  return (
                    <button
                      key={uni.id}
                      type="button"
                      onClick={() => setSelectedUniId(uni.id)}
                      className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-white text-[#1C1917] border-[#EBE6DF] hover:bg-[#FBF9F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span
                          className={`font-mono-tabular ${
                            isActive ? 'text-white/80' : 'text-[#57534E]'
                          }`}
                        >
                          {uni.shortCode}
                        </span>
                        <span
                          className={`font-mono-tabular ${
                            isActive ? 'text-white/80' : 'text-[#78716C]'
                          }`}
                        >
                          {courseCount} course{courseCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <p className="text-sm font-medium leading-snug">{uni.name}</p>
                      <p
                        className={`text-xs mt-0.5 ${
                          isActive ? 'text-white/75' : 'text-[#57534E]'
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
            <div className="lg:col-span-8">
              {activeUniversity && (
                <div className="bg-white border border-[#EBE6DF] rounded-xl p-6 sm:p-8 space-y-6">
                  <div className="border-b border-[#EBE6DF] pb-6">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-2">
                      <span className="font-mono-tabular font-medium text-[#1C1917]">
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

                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917]">
                        {activeUniversity.name}
                      </h2>
                      {activeUniversity.website && /^https?:\/\//i.test(activeUniversity.website) && (
                        <a
                          href={activeUniversity.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A] hover:underline"
                        >
                          Official Website
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {activeUniversity.notes && (
                      <p className="text-sm text-[#57534E] mt-3 leading-relaxed">
                        {activeUniversity.notes}
                      </p>
                    )}

                    {activeUniversity.faculties.length > 0 && (
                      <div className="mt-4 text-xs text-[#57534E]">
                        <span className="font-medium text-[#1C1917]">Faculties: </span>
                        {activeUniversity.faculties.join(' · ')}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs uppercase tracking-widest text-[#57534E] mb-4">
                      Degree Programs ({coursesForActiveUni.length})
                    </h3>

                    {coursesForActiveUni.length === 0 ? (
                      <p className="text-sm text-[#57534E] py-6">
                        No degree programs linked to this university yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#EBE6DF]">
                        {coursesForActiveUni.map((course) => (
                          <div key={course.id} className="py-4 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                              <h4 className="font-display text-lg font-medium text-[#1C1917]">
                                {course.name}
                              </h4>
                              <span className="font-mono-tabular text-xs text-[#57534E]">
                                Code {course.courseCode}
                              </span>
                            </div>
                            <p className="text-xs text-[#57534E] mb-2">
                              {course.facultyName ? `${course.facultyName} · ` : ''}
                              Streams:{' '}
                              {course.allowedStreamIds
                                .map((id) => streamById.get(id) ?? id)
                                .join(', ') || 'Open'}
                            </p>
                            <div className="space-y-2 text-xs text-[#1C1917]">
                              {course.pathways.map((p, idx) => {
                                const combos = generateValidCombinationsPreview(
                                  p,
                                  subjectById,
                                  4,
                                  course.excludedSubjectGroups
                                );
                                return (
                                  <div key={idx} className="text-[#57534E]">
                                    <p>
                                      <span className="font-medium text-[#1C1917]">
                                        {p.label}:
                                      </span>{' '}
                                      {combos.join(' | ')}
                                    </p>
                                    {hasBasketPools(p) && (
                                      <p className="text-[11px] text-[#78716C] mt-0.5">
                                        {SUBJECT_BASKETS.map((b) => {
                                          const ids = getPathwayBasketPool(p, b.id);
                                          return `${b.shortLabel}: ${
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
          <div className="bg-white border border-[#EBE6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className="w-full pl-9 pr-8 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
              />
              {subjectSearch && (
                <button
                  type="button"
                  onClick={() => setSubjectSearch('')}
                  aria-label="Clear subject search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {subjectSuggestionsOpen && subjectSuggestions.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Subject index suggestions"
                  className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D6CEBE] rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-[#EBE6DF]"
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
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[#FBF9F5] flex items-center justify-between gap-2 cursor-pointer"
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

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBasketFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  basketFilter === 'all'
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                    : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                }`}
              >
                All Baskets
              </button>
              {SUBJECT_BASKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBasketFilter(b.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    basketFilter === b.id
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-[#FBF9F5] text-[#57534E] border-[#EBE6DF]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#EBE6DF] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#EBE6DF] bg-[#FBF9F5] text-xs uppercase tracking-wider text-[#57534E]">
                    <th className="py-3 px-5 font-medium">Code</th>
                    <th className="py-3 px-5 font-medium">Subject</th>
                    <th className="py-3 px-5 font-medium">Basket</th>
                    <th className="py-3 px-5 font-medium">Streams</th>
                    <th className="py-3 px-5 font-medium text-right">
                      Linked Courses
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBE6DF]">
                  {filteredSubjects.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#57534E]">
                        No A/L subjects match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjects.map((sub) => (
                      <tr key={sub.id} className="hover:bg-[#FBF9F5]">
                        <td className="py-3.5 px-5 font-mono-tabular text-xs text-[#57534E]">
                          {sub.code}
                        </td>
                        <td className="py-3.5 px-5 font-medium text-[#1C1917]">
                          {sub.name}
                          {sub.isCommon && (
                            <span className="ml-2 text-xs font-normal text-[#57534E]">
                              · Cross-stream
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-xs font-medium text-[#1E3A8A]">
                          {formatSubjectBaskets(sub.baskets)}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#57534E]">
                          {sub.streamIds.map((id) => streamById.get(id) ?? id).join(' · ') ||
                            'General'}
                        </td>
                        <td className="py-3.5 px-5 font-mono-tabular text-right text-[#1C1917]">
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
  );
}
