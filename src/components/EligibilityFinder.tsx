import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { evaluateCourseEligibility, generateValidCombinationsPreview } from '../lib/eligibility';
import { ALSubject, AppSection, CourseMatchResult, University } from '../types/catalog';

interface EligibilityFinderProps {
  onNavigate: (section: AppSection) => void;
}

export function EligibilityFinder({ onNavigate }: EligibilityFinderProps) {
  const { catalog, loading, error, refreshCatalog } = useCatalog();
  const [selectedStreamId, setSelectedStreamId] = useState<string>('all');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [subjectSearch, setSubjectSearch] = useState('');
  const [showAllStreamSubjects, setShowAllStreamSubjects] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [universityFilter, setUniversityFilter] = useState<string>('all');
  const [showNearMatches, setShowNearMatches] = useState(true);
  const [showIneligible, setShowIneligible] = useState(false);
  const [limitNotice, setLimitNotice] = useState(false);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  const subjectById = useMemo(() => {
    const map = new Map<string, ALSubject>();
    catalog.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [catalog.subjects]);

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

  const visibleSubjects = useMemo(() => {
    const term = subjectSearch.trim().toLowerCase();
    return catalog.subjects.filter((subject) => {
      const matchesStream =
        showAllStreamSubjects ||
        selectedStreamId === 'all' ||
        subject.isCommon ||
        subject.streamIds.includes(selectedStreamId);
      const matchesTerm =
        !term ||
        subject.name.toLowerCase().includes(term) ||
        subject.code.toLowerCase().includes(term);
      return matchesStream && matchesTerm;
    });
  }, [catalog.subjects, selectedStreamId, showAllStreamSubjects, subjectSearch]);

  const toggleSubject = (subjectId: string) => {
    setLimitNotice(false);
    setSelectedSubjectIds((prev) => {
      if (prev.includes(subjectId)) {
        return prev.filter((id) => id !== subjectId);
      }
      if (prev.length >= 3) {
        setLimitNotice(true);
        return prev;
      }
      return [...prev, subjectId];
    });
  };

  const handleReset = () => {
    setSelectedSubjectIds([]);
    setSelectedStreamId('all');
    setCourseSearch('');
    setUniversityFilter('all');
    setShowIneligible(false);
    setLimitNotice(false);
  };

  const evaluations = useMemo<CourseMatchResult[]>(() => {
    return catalog.courses.map((course) =>
      evaluateCourseEligibility(
        course,
        selectedStreamId,
        selectedSubjectIds,
        subjectById,
        universityById,
        streamById
      )
    );
  }, [catalog.courses, selectedStreamId, selectedSubjectIds, subjectById, universityById, streamById]);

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

        if (selectedSubjectIds.length === 0) {
          return showIneligible || item.status !== 'ineligible';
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
        const order = { eligible: 0, 'in-progress': 1, 'near-match': 2, ineligible: 3 };
        const diff = order[a.status] - order[b.status];
        if (diff !== 0) return diff;
        return a.course.name.localeCompare(b.course.name);
      });
  }, [evaluations, universityFilter, courseSearch, selectedSubjectIds.length, showNearMatches]);

  const counts = useMemo(() => {
    let eligible = 0;
    let inProgress = 0;
    let nearMatch = 0;
    const eligibleUniIds = new Set<string>();
    for (const ev of evaluations) {
      if (ev.status === 'eligible') {
        eligible += 1;
        eligibleUniIds.add(ev.course.universityId);
      } else if (ev.status === 'in-progress') {
        inProgress += 1;
      } else if (ev.status === 'near-match') {
        nearMatch += 1;
      }
    }
    return {
      eligible,
      inProgress,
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
            Find degree programs matching your three A/L subjects
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            Select your academic stream and up to three A/L subjects to filter eligible undergraduate degree pathways across registered universities.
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
          {/* Left Zone: Stream & 3-Subject Selector */}
          <aside className="lg:col-span-4 bg-white border border-[#EBE6DF] rounded-xl p-6 space-y-6">
            {/* Step 1: Stream Selector */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  01. Select A/L Stream
                </h2>
                {(selectedStreamId !== 'all' || selectedSubjectIds.length > 0) && (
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

            {/* Selected 3 Subjects Tray */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  02. Choose 3 A/L Subjects
                </h2>
                <span className="font-mono-tabular text-xs text-[#57534E]">
                  {selectedSubjectIds.length} / 3
                </span>
              </div>

              <div className="space-y-2 mb-3">
                {[0, 1, 2].map((slotIdx) => {
                  const subId = selectedSubjectIds[slotIdx];
                  const sub = subId ? subjectById.get(subId) : undefined;
                  return (
                    <div
                      key={slotIdx}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-sm ${
                        sub
                          ? 'bg-[#FBF9F5] border-[#D6CEBE] text-[#1C1917]'
                          : 'bg-white border-dashed border-[#EBE6DF] text-[#78716C]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-xs text-[#78716C] shrink-0">
                          0{slotIdx + 1}
                        </span>
                        <span className="truncate">
                          {sub ? sub.name : 'Select a subject below'}
                        </span>
                      </div>
                      {sub && (
                        <button
                          type="button"
                          onClick={() => toggleSubject(sub.id)}
                          aria-label={`Remove ${sub.name}`}
                          className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {limitNotice && (
                <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 mb-3">
                  Maximum 3 A/L subjects selected. Remove one above to swap in another subject.
                </p>
              )}

              {/* Subject Search */}
              <div className="relative mb-3">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                  placeholder="Filter subjects by name or code…"
                  aria-label="Filter A/L subjects"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
                />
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

              {/* Subject List */}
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
                    No subjects match this filter.
                  </p>
                ) : (
                  visibleSubjects.map((subject) => {
                    const isSelected = selectedSubjectIds.includes(subject.id);
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        onClick={() => toggleSubject(subject.id)}
                        className={`w-full min-h-[40px] px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                            : 'bg-white text-[#1C1917] border-[#EBE6DF] hover:bg-[#FBF9F5] hover:border-[#D6CEBE]'
                        }`}
                      >
                        <span className="truncate font-medium">{subject.name}</span>
                        <span
                          className={`font-mono-tabular text-xs shrink-0 ${
                            isSelected ? 'text-white/80' : 'text-[#78716C]'
                          }`}
                        >
                          {subject.code}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* Right Zone: Matching Degree Programs */}
          <div className="lg:col-span-8 space-y-5">
            {/* Summary & Filter Strip */}
            <div className="bg-white border border-[#EBE6DF] rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EBE6DF]">
                <div className="flex flex-wrap items-baseline gap-4 text-sm">
                  {selectedSubjectIds.length === 0 ? (
                    <span className="text-[#57534E]">
                      Showing{' '}
                      <strong className="font-mono-tabular text-[#1C1917]">
                        {filteredResults.length}
                      </strong>{' '}
                      degree programs{' '}
                      {selectedStreamId !== 'all'
                        ? `in ${streamById.get(selectedStreamId) ?? 'selected stream'}`
                        : 'across all streams'}
                    </span>
                  ) : (
                    <>
                      <span className="text-[#14532D] font-medium">
                        <span className="font-mono-tabular font-semibold">
                          {counts.eligible}
                        </span>{' '}
                        Eligible
                      </span>
                      {selectedSubjectIds.length < 3 && (
                        <>
                          <span aria-hidden="true" className="text-[#D6CEBE]">
                            ·
                          </span>
                          <span className="text-[#1E3A8A] font-medium">
                            <span className="font-mono-tabular font-semibold">
                              {counts.inProgress}
                            </span>{' '}
                            Achievable
                          </span>
                        </>
                      )}
                      {counts.nearMatch > 0 && (
                        <>
                          <span aria-hidden="true" className="text-[#D6CEBE]">
                            ·
                          </span>
                          <span className="text-[#B45309]">
                            <span className="font-mono-tabular font-semibold">
                              {counts.nearMatch}
                            </span>{' '}
                            Near Matches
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
              </div>

              <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    placeholder="Search degree title, code, or university…"
                    aria-label="Search degree programs"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
                  />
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
                  Try switching to All Streams, enabling 1-Subject-Away suggestions, or swapping one of your selected A/L subjects.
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
                        {/* Quiet unboxed metadata line */}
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
                          {selectedSubjectIds.length === 0 ? (
                            <span className="text-[#57534E]">
                              Streams: {streamLabels || 'Any Stream'} ·{' '}
                              {result.course.pathways.length} eligibility pathway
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
                          ) : result.status === 'in-progress' ? (
                            <span className="inline-flex items-center gap-1.5 text-[#1E3A8A] font-medium">
                              <Clock className="w-4 h-4 shrink-0" />
                              <span>Achievable</span>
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
                                — {result.bestPathway?.summaryText ?? 'Does not match selected stream or subjects'}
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

                          <div>
                            <h4 className="text-xs uppercase tracking-wider text-[#57534E] mb-2">
                              Accepted 3-Subject Pathways
                            </h4>
                            <div className="space-y-2">
                              {result.course.pathways.map((pathway, idx) => {
                                const combos = generateValidCombinationsPreview(
                                  pathway,
                                  subjectById,
                                  6
                                );
                                return (
                                  <div
                                    key={idx}
                                    className="bg-[#FBF9F5] border border-[#EBE6DF] rounded-lg px-4 py-3 text-xs"
                                  >
                                    <p className="font-medium text-[#1C1917] mb-1">
                                      {pathway.label || `Pathway ${idx + 1}`}
                                    </p>
                                    {combos.length > 0 ? (
                                      <ul className="space-y-1 text-[#57534E]">
                                        {combos.map((combo, cIdx) => (
                                          <li key={cIdx}>· {combo}</li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="text-[#57534E]">
                                        Any valid stream subject combination
                                      </p>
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
