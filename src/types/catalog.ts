export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export type SubjectBasketId = 'basket-1' | 'basket-2' | 'basket-3';

export interface SubjectBasketMeta {
  id: SubjectBasketId;
  label: string;
  shortLabel: string;
  description: string;
}

export const SUBJECT_BASKETS: SubjectBasketMeta[] = [
  {
    id: 'basket-1',
    label: 'Basket 1',
    shortLabel: 'B1',
    description: 'Primary / Core Disciplinary Subjects',
  },
  {
    id: 'basket-2',
    label: 'Basket 2',
    shortLabel: 'B2',
    description: 'Complementary / Physical & Applied Subjects',
  },
  {
    id: 'basket-3',
    label: 'Basket 3',
    shortLabel: 'B3',
    description: 'Elective / Analytical & Extension Subjects',
  },
];

export const SUBJECT_BASKET_IDS: SubjectBasketId[] = ['basket-1', 'basket-2', 'basket-3'];

export function isSubjectBasketId(val: unknown): val is SubjectBasketId {
  return val === 'basket-1' || val === 'basket-2' || val === 'basket-3';
}

export function getBasketLabel(basketId: SubjectBasketId): string {
  return SUBJECT_BASKETS.find((b) => b.id === basketId)?.label ?? 'Basket 1';
}

export function sortBasketIds(ids: Iterable<SubjectBasketId>): SubjectBasketId[] {
  const set = new Set(ids);
  return SUBJECT_BASKET_IDS.filter((id) => set.has(id));
}

export function formatSubjectBaskets(baskets: SubjectBasketId[]): string {
  const sorted = sortBasketIds(baskets);
  return sorted.map((b) => getBasketLabel(b)).join(', ');
}

export function getStudentSlotLabel(basketId: SubjectBasketId): string {
  switch (basketId) {
    case 'basket-1':
      return 'Subject 1';
    case 'basket-2':
      return 'Subject 2';
    case 'basket-3':
      return 'Subject 3';
  }
}

export function getStudentSlotShortLabel(basketId: SubjectBasketId): string {
  switch (basketId) {
    case 'basket-1':
      return 'S1';
    case 'basket-2':
      return 'S2';
    case 'basket-3':
      return 'S3';
  }
}

export function formatStudentSlots(baskets: SubjectBasketId[]): string {
  const sorted = sortBasketIds(baskets);
  return sorted.map((b) => getStudentSlotLabel(b)).join(', ');
}

export function formatVisitorSummaryText(summaryText: string): string {
  return summaryText
    .replace(/\bBasket\s+([123])\s+subject\b/gi, 'Subject $1')
    .replace(/\bBasket\s+([123])\b/gi, 'Subject $1')
    .replace(/\b3-?[Bb]askets?\b/g, '3-Subject')
    .replace(/\b3\s+[Bb]askets\b/g, '3 Subjects');
}

export const ALL_SUBJECTS_WILDCARD = '__ALL_SUBJECTS__';

export function isAllSubjectsPool(ids: readonly string[] | undefined): boolean {
  return Boolean(ids?.includes(ALL_SUBJECTS_WILDCARD));
}

const DEFAULT_BASKET_MAP: Record<string, SubjectBasketId> = {
  // Basket 1
  'combined-mathematics': 'basket-1',
  'higher-mathematics': 'basket-1',
  biology: 'basket-1',
  accounting: 'basket-1',
  'engineering-technology': 'basket-1',
  'biosystems-technology': 'basket-1',
  sinhala: 'basket-1',
  tamil: 'basket-1',
  english: 'basket-1',
  // Basket 2
  physics: 'basket-2',
  'business-studies': 'basket-2',
  'science-for-technology': 'basket-2',
  geography: 'basket-2',
  history: 'basket-2',
  'logic-and-scientific-method': 'basket-2',
  'political-science': 'basket-2',
  // Basket 3
  chemistry: 'basket-3',
  ict: 'basket-3',
  economics: 'basket-3',
  'agricultural-science': 'basket-3',
  'business-statistics': 'basket-3',
  'home-economics': 'basket-3',
  'communication-and-media-studies': 'basket-3',
};

export function inferDefaultBasket(subject: {
  id?: string;
  code?: string;
  name?: string;
}): SubjectBasketId {
  const cleanId = (subject.id ?? '').trim().toLowerCase();
  if (cleanId && DEFAULT_BASKET_MAP[cleanId]) {
    return DEFAULT_BASKET_MAP[cleanId];
  }
  const cleanName = (subject.name ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (cleanName && DEFAULT_BASKET_MAP[cleanName]) {
    return DEFAULT_BASKET_MAP[cleanName];
  }
  const seed = cleanId || cleanName || (subject.code ?? 'sub');
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash + seed.charCodeAt(i)) % 3;
  }
  return SUBJECT_BASKET_IDS[hash] ?? 'basket-1';
}

export function normalizeSubjectBaskets(raw: {
  baskets?: unknown;
  basket?: unknown;
  id?: string;
  code?: string;
  name?: string;
}): SubjectBasketId[] {
  if (Array.isArray(raw.baskets)) {
    const valid = raw.baskets.filter(isSubjectBasketId);
    if (valid.length > 0) {
      return sortBasketIds(valid);
    }
  }
  if (isSubjectBasketId(raw.basket)) {
    return [raw.basket];
  }
  return [inferDefaultBasket(raw)];
}

export const FIELD_LIMITS = {
  idMax: 64,
  streamNameMax: 100,
  streamCodeMax: 20,
  streamDescMax: 300,
  subjectNameMax: 100,
  subjectCodeMax: 20,
  subjectStreamsMax: 10,
  subjectConflictsMax: 20,
  universityNameMax: 160,
  universityCodeMax: 20,
  universityCityMax: 80,
  universityProvinceMax: 80,
  universityFacultiesMax: 25,
  universityWebsiteMax: 250,
  universityNotesMax: 500,
  courseNameMax: 180,
  courseCodeMax: 30,
  facultyNameMax: 120,
  courseStreamsMax: 10,
  coursePathwaysMax: 8,
  pathwayLabelMax: 140,
  pathwayBasketMax: 100,
  pathwayRequiredMax: 3,
  pathwayElectiveMax: 20,
  courseExclusionGroupsMax: 12,
  exclusionGroupSubjectsMax: 20,
  exclusionGroupLabelMax: 80,
  mediumMax: 60,
  overviewMax: 1200,
} as const;

export type UniversityType =
  | 'State University'
  | 'Institute'
  | 'Campus'
  | 'Private / Degree Awarding'
  | 'Other';

export const UNIVERSITY_TYPES: UniversityType[] = [
  'State University',
  'Institute',
  'Campus',
  'Private / Degree Awarding',
  'Other',
];

export interface AcademicStream {
  id: string;
  name: string;
  code: string;
  description?: string;
  sortOrder: number;
  isPublished: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ALSubject {
  id: string;
  name: string;
  code: string;
  baskets: SubjectBasketId[];
  basket?: SubjectBasketId;
  streamIds: string[];
  cannotCombineWithIds?: string[];
  isCommon: boolean;
  isPublished: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface University {
  id: string;
  name: string;
  shortCode: string;
  city: string;
  province?: string;
  type: UniversityType;
  faculties: string[];
  website?: string;
  notes?: string;
  isPublished: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EligibilityPathway {
  label: string;
  streamIds: string[];
  basket1SubjectIds: string[];
  basket2SubjectIds: string[];
  basket3SubjectIds: string[];
  requiredSubjectIds?: string[];
  electiveSubjectIds?: string[];
  electivePickCount?: number;
}

export interface SubjectExclusionGroup {
  label: string;
  subjectIds: string[];
}

export interface ExclusionConflict {
  groupLabel: string;
  conflictingSubjectIds: string[];
}

export interface DegreeCourse {
  id: string;
  name: string;
  courseCode: string;
  universityId: string;
  facultyName?: string;
  allowedStreamIds: string[];
  pathways: EligibilityPathway[];
  excludedSubjectGroups?: SubjectExclusionGroup[];
  durationYears?: number;
  medium?: string;
  overview?: string;
  isPublished: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogData {
  streams: AcademicStream[];
  subjects: ALSubject[];
  universities: University[];
  courses: DegreeCourse[];
}

export type EligibilityStatus = 'eligible' | 'in-progress' | 'near-match' | 'ineligible';

export interface BasketMatchDetail {
  basketId: SubjectBasketId;
  selectedSubjectId: string | null;
  allowedSubjectIds: string[];
  status: 'matched' | 'unselected' | 'mismatched';
}

export interface PathwayEvaluation {
  pathway: EligibilityPathway;
  status: EligibilityStatus;
  basketDetails: BasketMatchDetail[];
  matchedRequiredIds: string[];
  missingRequiredIds: string[];
  matchedElectiveIds: string[];
  remainingElectivesNeeded: number;
  totalMissingCount: number;
  exclusionConflicts?: ExclusionConflict[];
  summaryText: string;
}

export interface CourseMatchResult {
  course: DegreeCourse;
  university: University | undefined;
  status: EligibilityStatus;
  bestPathway: PathwayEvaluation | null;
  allMatchedPathways: PathwayEvaluation[];
}

export type AppSection = 'finder' | 'directory' | 'about';
export type StudioStep = 'streams' | 'subjects' | 'universities' | 'courses' | 'import';
