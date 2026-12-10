import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCourseEligibility,
  evaluatePathway,
  generateValidCombinationsPreview,
} from '../src/lib/eligibility.ts';
import type { ALSubject, DegreeCourse, University } from '../src/types/catalog.ts';

const subjects: ALSubject[] = [
  { id: 'combined-mathematics', name: 'Combined Mathematics', code: '01', streamIds: ['physical-science'], isCommon: false, isPublished: true },
  { id: 'physics', name: 'Physics', code: '02', streamIds: ['physical-science', 'biological-science'], isCommon: false, isPublished: true },
  { id: 'chemistry', name: 'Chemistry', code: '03', streamIds: ['physical-science', 'biological-science'], isCommon: false, isPublished: true },
  { id: 'biology', name: 'Biology', code: '09', streamIds: ['biological-science'], isCommon: false, isPublished: true },
  { id: 'ict', name: 'Information & Communication Technology', code: '20', streamIds: ['physical-science', 'commerce', 'arts'], isCommon: true, isPublished: true },
  { id: 'accounting', name: 'Accounting', code: '33', streamIds: ['commerce'], isCommon: false, isPublished: true },
  { id: 'economics', name: 'Economics', code: '21', streamIds: ['commerce', 'arts'], isCommon: false, isPublished: true },
];

const subjectById = new Map(subjects.map((s) => [s.id, s]));

const streamById = new Map<string, string>([
  ['physical-science', 'Physical Science'],
  ['biological-science', 'Biological Science'],
  ['commerce', 'Commerce'],
  ['arts', 'Arts'],
]);

const universities: University[] = [
  {
    id: 'uom',
    name: 'University of Moratuwa',
    shortCode: 'UOM',
    city: 'Moratuwa',
    type: 'State University',
    faculties: ['Faculty of Engineering'],
    isPublished: true,
  },
  {
    id: 'uoc',
    name: 'University of Colombo',
    shortCode: 'UOC',
    city: 'Colombo',
    type: 'State University',
    faculties: ['School of Computing (UCSC)'],
    isPublished: true,
  },
];

const universityById = new Map(universities.map((u) => [u.id, u]));

const engineeringCourse: DegreeCourse = {
  id: 'uom-eng',
  name: 'B.Sc. Engineering (Hons)',
  courseCode: '008',
  universityId: 'uom',
  allowedStreamIds: ['physical-science'],
  pathways: [
    {
      label: 'Physical Science Core',
      streamIds: ['physical-science'],
      requiredSubjectIds: ['combined-mathematics', 'physics', 'chemistry'],
      electiveSubjectIds: [],
      electivePickCount: 0,
    },
  ],
  isPublished: true,
};

const multiPathwayComputingCourse: DegreeCourse = {
  id: 'uoc-cs',
  name: 'B.Sc. in Computer Science',
  courseCode: '012',
  universityId: 'uoc',
  allowedStreamIds: ['physical-science', 'commerce'],
  pathways: [
    {
      label: 'Physical Science Pathway',
      streamIds: ['physical-science'],
      requiredSubjectIds: ['combined-mathematics', 'physics'],
      electiveSubjectIds: ['chemistry', 'ict'],
      electivePickCount: 1,
    },
    {
      label: 'Commerce + ICT Pathway',
      streamIds: ['commerce'],
      requiredSubjectIds: ['accounting', 'ict'],
      electiveSubjectIds: ['economics'],
      electivePickCount: 1,
    },
  ],
  isPublished: true,
};

describe('Local Sri Lankan A/L Eligibility Matching Engine', () => {
  it('marks exact 3-subject match as eligible with clear explanation', () => {
    const res = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['combined-mathematics', 'physics', 'chemistry'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'eligible');
    assert.equal(res.allMatchedPathways.length, 1);
    assert.match(res.bestPathway?.summaryText ?? '', /Matched via Combined Mathematics · Physics · Chemistry/);
  });

  it('rejects incompatible A/L stream with explicit stream reason', () => {
    const res = evaluateCourseEligibility(
      engineeringCourse,
      'commerce',
      ['accounting', 'economics', 'ict'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'ineligible');
    assert.equal(res.allMatchedPathways.length, 0);
    assert.match(res.bestPathway?.summaryText ?? '', /Requires Physical Science stream/);
  });

  it('supports multiple pathways and picks the matching pathway for the student stream', () => {
    const phyIct = evaluateCourseEligibility(
      multiPathwayComputingCourse,
      'physical-science',
      ['combined-mathematics', 'physics', 'ict'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(phyIct.status, 'eligible');
    assert.equal(phyIct.bestPathway?.pathway.label, 'Physical Science Pathway');

    const comIct = evaluateCourseEligibility(
      multiPathwayComputingCourse,
      'commerce',
      ['accounting', 'ict', 'economics'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(comIct.status, 'eligible');
    assert.equal(comIct.bestPathway?.pathway.label, 'Commerce + ICT Pathway');
  });

  it('identifies 1-subject-away near matches and explains what to swap', () => {
    const nearMatch = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['combined-mathematics', 'physics', 'ict'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(nearMatch.status, 'near-match');
    assert.match(nearMatch.bestPathway?.summaryText ?? '', /Swap 1 subject for Chemistry/);
  });

  it('explains missing subjects when 2+ subjects do not match', () => {
    const ineligible = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['biology', 'ict', 'accounting'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(ineligible.status, 'ineligible');
    assert.match(
      ineligible.bestPathway?.summaryText ?? '',
      /Missing Combined Mathematics · Physics · Chemistry/
    );
  });

  it('tracks partial selection (1-2 subjects) as in-progress when achievable', () => {
    const partial = evaluateCourseEligibility(
      multiPathwayComputingCourse,
      'physical-science',
      ['combined-mathematics'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(partial.status, 'in-progress');
    assert.match(partial.bestPathway?.summaryText ?? '', /Needs Physics/);
  });

  it('deduplicates repeated subject IDs and supports elective pick counts', () => {
    const ev = evaluatePathway(
      multiPathwayComputingCourse.pathways[0],
      'physical-science',
      ['combined-mathematics', 'combined-mathematics', 'physics'],
      subjectById,
      streamById
    );
    assert.equal(ev.status, 'in-progress');
    assert.equal(ev.totalMissingCount, 1);
  });

  it('generates accurate 3-subject combination previews for pathways', () => {
    const combos = generateValidCombinationsPreview(
      multiPathwayComputingCourse.pathways[0],
      subjectById
    );
    assert.deepEqual(combos, [
      'Combined Mathematics + Physics + Chemistry',
      'Combined Mathematics + Physics + Information & Communication Technology',
    ]);
  });
});
