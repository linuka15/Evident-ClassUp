export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const FIELD_LIMITS = {
  idMax: 64,
  streamNameMax: 100,
  streamCodeMax: 20,
  streamDescMax: 300,
  subjectNameMax: 100,
  subjectCodeMax: 20,
  subjectStreamsMax: 10,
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
  coursePathwaysMax: 12,
  pathwayLabelMax: 140,
  pathwayRequiredMax: 3,
  pathwayElectiveMax: 20,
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
  streamIds: string[];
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
  requiredSubjectIds: string[];
  electiveSubjectIds: string[];
  electivePickCount: number;
}

export interface DegreeCourse {
  id: string;
  name: string;
  courseCode: string;
  universityId: string;
  facultyName?: string;
  allowedStreamIds: string[];
  pathways: EligibilityPathway[];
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

export interface PathwayEvaluation {
  pathway: EligibilityPathway;
  status: EligibilityStatus;
  matchedRequiredIds: string[];
  missingRequiredIds: string[];
  matchedElectiveIds: string[];
  remainingElectivesNeeded: number;
  totalMissingCount: number;
  summaryText: string;
}

export interface CourseMatchResult {
  course: DegreeCourse;
  university: University | undefined;
  status: EligibilityStatus;
  bestPathway: PathwayEvaluation | null;
  allMatchedPathways: PathwayEvaluation[];
}

export type AppSection = 'finder' | 'directory' | 'studio' | 'roadmap';
export type StudioStep = 'streams' | 'subjects' | 'universities' | 'courses' | 'import';
