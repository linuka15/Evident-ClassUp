import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCourseCloneDraft,
  buildSubjectConflictMap,
  countTotalBasketCombinations,
  evaluateCourseEligibility,
  evaluatePathway,
  findExclusionConflicts,
  generateValidCombinationsPreview,
  getCandidateSelectionConflicts,
  getSymmetricSubjectConflictIds,
  groupSelectedByBasket,
  hydratePathwayToBaskets,
  resolveCandidateTargetBasket,
} from '../src/lib/eligibility.ts';
import {
  ALL_SUBJECTS_WILDCARD,
  type ALSubject,
  type DegreeCourse,
  type EligibilityPathway,
  type SubjectExclusionGroup,
  type University,
} from '../src/types/catalog.ts';

const subjects: ALSubject[] = [
  // Basket 1
  { id: 'combined-mathematics', name: 'Combined Mathematics', code: '01', baskets: ['basket-1'], streamIds: ['physical-science'], isCommon: false, isPublished: true },
  { id: 'higher-mathematics', name: 'Higher Mathematics', code: '07', baskets: ['basket-1'], streamIds: ['physical-science'], isCommon: false, isPublished: true },
  { id: 'biology', name: 'Biology', code: '09', baskets: ['basket-1'], streamIds: ['biological-science'], isCommon: false, isPublished: true },
  { id: 'accounting', name: 'Accounting', code: '33', baskets: ['basket-1'], streamIds: ['commerce'], isCommon: false, isPublished: true },
  // Basket 2 (and multi-basket subjects)
  { id: 'physics', name: 'Physics', code: '02', baskets: ['basket-2'], streamIds: ['physical-science', 'biological-science'], isCommon: false, isPublished: true },
  { id: 'business-studies', name: 'Business Studies', code: '32', baskets: ['basket-2'], streamIds: ['commerce'], isCommon: false, isPublished: true },
  { id: 'geography', name: 'Geography', code: '22', baskets: ['basket-2', 'basket-3'], streamIds: ['commerce', 'arts'], isCommon: false, isPublished: true },
  // Basket 3
  { id: 'chemistry', name: 'Chemistry', code: '03', baskets: ['basket-3'], streamIds: ['physical-science', 'biological-science'], isCommon: false, isPublished: true },
  { id: 'ict', name: 'Information & Communication Technology', code: '20', baskets: ['basket-2', 'basket-3'], streamIds: ['physical-science', 'commerce', 'arts'], isCommon: true, isPublished: true },
  { id: 'economics', name: 'Economics', code: '21', baskets: ['basket-3'], streamIds: ['commerce', 'arts'], isCommon: false, isPublished: true },
  { id: 'business-statistics', name: 'Business Statistics', code: '31', baskets: ['basket-3'], streamIds: ['commerce'], isCommon: false, isPublished: true },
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
    faculties: ['School of Computing (UCSC)', 'Faculty of Management & Finance'],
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
      basket1SubjectIds: ['combined-mathematics', 'higher-mathematics'],
      basket2SubjectIds: ['physics'],
      basket3SubjectIds: ['chemistry'],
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
      basket1SubjectIds: ['combined-mathematics', 'higher-mathematics'],
      basket2SubjectIds: ['physics'],
      basket3SubjectIds: ['chemistry', 'ict'],
    },
    {
      label: 'Commerce Multi-Subject Basket Pathway',
      streamIds: ['commerce'],
      basket1SubjectIds: ['accounting'],
      basket2SubjectIds: ['business-studies', 'geography'],
      basket3SubjectIds: ['economics', 'ict', 'business-statistics'],
    },
  ],
  isPublished: true,
};

describe('Local Sri Lankan A/L 3-Basket Eligibility Matching Engine', () => {
  it('marks 3 subjects chosen from all 3 baskets as eligible when each basket matches', () => {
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

  it('supports multiple subjects assigned per basket inside a course pathway', () => {
    const commercePathway = multiPathwayComputingCourse.pathways[1];
    assert.equal(countTotalBasketCombinations(commercePathway), 6); // 1 x 2 x 3

    const res = evaluateCourseEligibility(
      multiPathwayComputingCourse,
      'commerce',
      ['accounting', 'geography', 'business-statistics'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'eligible');
    assert.equal(res.bestPathway?.pathway.label, 'Commerce Multi-Subject Basket Pathway');
  });

  it('rejects incompatible A/L stream with explicit stream reason', () => {
    const res = evaluateCourseEligibility(
      engineeringCourse,
      'commerce',
      ['accounting', 'business-studies', 'economics'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'ineligible');
    assert.equal(res.allMatchedPathways.length, 0);
    assert.match(res.bestPathway?.summaryText ?? '', /Requires Physical Science stream/);
  });

  it('identifies 1-basket-away near matches and explains which basket to swap', () => {
    const nearMatch = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['combined-mathematics', 'physics', 'ict'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(nearMatch.status, 'near-match');
    assert.match(nearMatch.bestPathway?.summaryText ?? '', /Swap Basket 3 subject for Chemistry/);
  });

  it('explains missing baskets when 2 or more baskets do not match', () => {
    const ineligible = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['biology', 'business-studies', 'ict'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(ineligible.status, 'ineligible');
    assert.match(ineligible.bestPathway?.summaryText ?? '', /Missing Basket 1/);
    assert.match(ineligible.bestPathway?.summaryText ?? '', /Basket 2/);
  });

  it('tracks incomplete basket selections (< 3 baskets) as in-progress', () => {
    const partial = evaluateCourseEligibility(
      engineeringCourse,
      'physical-science',
      ['combined-mathematics'],
      subjectById,
      universityById,
      streamById
    );
    assert.equal(partial.status, 'in-progress');
    assert.match(partial.bestPathway?.summaryText ?? '', /Needs Basket 2 \(Physics\) \+ Basket 3 \(Chemistry\)/);
  });

  it('hydrates legacy pathways cleanly into 3-basket pools', () => {
    const hydrated = hydratePathwayToBaskets(
      {
        label: 'Legacy Phy',
        streamIds: ['physical-science'],
        basket1SubjectIds: [],
        basket2SubjectIds: [],
        basket3SubjectIds: [],
        requiredSubjectIds: ['combined-mathematics', 'physics'],
        electiveSubjectIds: ['chemistry', 'ict'],
        electivePickCount: 1,
      },
      subjectById
    );
    assert.deepEqual(hydrated.basket1SubjectIds, ['combined-mathematics']);
    assert.deepEqual(hydrated.basket2SubjectIds, ['physics', 'ict']);
    assert.deepEqual(hydrated.basket3SubjectIds, ['chemistry']);
  });

  it('generates 3-basket combination previews up to maxSamples', () => {
    const combos = generateValidCombinationsPreview(
      multiPathwayComputingCourse.pathways[0],
      subjectById,
      10
    );
    assert.deepEqual(combos, [
      'Combined Mathematics + Physics + Chemistry',
      'Combined Mathematics + Physics + Information & Communication Technology',
      'Higher Mathematics + Physics + Chemistry',
      'Higher Mathematics + Physics + Information & Communication Technology',
    ]);
  });

  it('retains deterministic legacy evaluation when basket pools are empty', () => {
    const ev = evaluatePathway(
      {
        label: 'Legacy Fallback',
        streamIds: ['physical-science'],
        basket1SubjectIds: [],
        basket2SubjectIds: [],
        basket3SubjectIds: [],
        requiredSubjectIds: ['combined-mathematics', 'physics'],
        electiveSubjectIds: ['chemistry', 'ict'],
        electivePickCount: 1,
      },
      'physical-science',
      ['combined-mathematics', 'physics', 'ict'],
      subjectById,
      streamById
    );
    assert.equal(ev.status, 'eligible');
  });

  it('prevents the same multi-basket subject from occupying multiple baskets in groupSelectedByBasket', () => {
    const groupedFromMap = groupSelectedByBasket(
      {
        'basket-1': 'accounting',
        'basket-2': 'ict',
        'basket-3': 'ict',
      },
      subjectById
    );
    assert.deepEqual(groupedFromMap, {
      'basket-1': 'accounting',
      'basket-2': 'ict',
      'basket-3': null,
    });

    const groupedFromArray = groupSelectedByBasket(
      ['combined-mathematics', 'ict', 'ict', 'physics'],
      subjectById
    );
    assert.deepEqual(groupedFromArray, {
      'basket-1': 'combined-mathematics',
      'basket-2': 'physics',
      'basket-3': 'ict',
    });
  });

  it('matches multi-basket subjects across allowed basket permutations without requiring slot order parity', () => {
    const res = evaluateCourseEligibility(
      multiPathwayComputingCourse,
      'commerce',
      {
        'basket-1': 'accounting',
        'basket-2': 'ict', // ICT selected in Basket 2, Geography selected in Basket 3
        'basket-3': 'geography',
      },
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'eligible');
    assert.equal(res.bestPathway?.pathway.label, 'Commerce Multi-Subject Basket Pathway');
  });

  it('deduplicates self-repeats and reordered triples in multi-basket combination counts and previews', () => {
    const overlappingPathway: EligibilityPathway = {
      label: 'Overlapping ICT & Geography',
      streamIds: ['commerce'],
      basket1SubjectIds: ['accounting'],
      basket2SubjectIds: ['ict', 'geography'],
      basket3SubjectIds: ['ict', 'geography'],
    };
    assert.equal(countTotalBasketCombinations(overlappingPathway), 1);
    assert.deepEqual(
      generateValidCombinationsPreview(overlappingPathway, subjectById, 10),
      ['Accounting + Information & Communication Technology + Geography']
    );
  });
});

describe('All-Subjects (Existing & Future) Basket Wildcard Support', () => {
  const wildcardCourse: DegreeCourse = {
    id: 'uoc-physical-open',
    name: 'B.Sc. in Physical Science (Open Elective Baskets)',
    courseCode: '013',
    universityId: 'uoc',
    allowedStreamIds: [],
    pathways: [
      {
        label: 'At least one Core Maths/Physics + Any 2 Subjects',
        streamIds: [],
        basket1SubjectIds: ['higher-mathematics', 'combined-mathematics', 'physics'],
        basket2SubjectIds: [ALL_SUBJECTS_WILDCARD],
        basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
      },
    ],
    isPublished: true,
  };

  it('matches any existing subject and automatically matches newly added future subjects without editing the course', () => {
    const resExisting = evaluateCourseEligibility(
      wildcardCourse,
      'all',
      {
        'basket-1': 'combined-mathematics',
        'basket-2': 'business-studies',
        'basket-3': 'economics',
      },
      subjectById,
      universityById,
      streamById
    );
    assert.equal(resExisting.status, 'eligible');

    // Simulate adding a brand-new subject in the future without touching wildcardCourse
    const futureSubject: ALSubject = {
      id: 'logic-scientific-method',
      name: 'Logic & Scientific Method',
      code: '24',
      baskets: ['basket-2', 'basket-3'],
      streamIds: ['arts'],
      isCommon: false,
      isPublished: true,
    };
    const extendedSubjectById = new Map(subjectById);
    extendedSubjectById.set(futureSubject.id, futureSubject);

    const resFuture = evaluateCourseEligibility(
      wildcardCourse,
      'all',
      {
        'basket-1': 'higher-mathematics',
        'basket-2': 'biology',
        'basket-3': futureSubject.id,
      },
      extendedSubjectById,
      universityById,
      streamById
    );
    assert.equal(resFuture.status, 'eligible');
    assert.match(
      resFuture.bestPathway?.summaryText ?? '',
      /Matched via Higher Mathematics · Biology · Logic & Scientific Method/
    );
  });

  it('supports permutation matching when a required Basket 1 subject is selected inside another basket', () => {
    const res = evaluateCourseEligibility(
      wildcardCourse,
      'all',
      {
        'basket-1': 'biology',
        'basket-2': 'physics',
        'basket-3': 'economics',
      },
      subjectById,
      universityById,
      streamById
    );
    assert.equal(res.status, 'eligible');
  });

  it('never leaks __ALL_SUBJECTS__ in near-match, in-progress, or preview strings', () => {
    const nearMatch = evaluateCourseEligibility(
      wildcardCourse,
      'all',
      {
        'basket-1': 'biology',
        'basket-2': 'business-studies',
        'basket-3': 'economics',
      },
      subjectById,
      universityById,
      streamById
    );
    assert.equal(nearMatch.status, 'near-match');
    assert.doesNotMatch(nearMatch.bestPathway?.summaryText ?? '', /__ALL_SUBJECTS__/);
    assert.match(nearMatch.bestPathway?.summaryText ?? '', /Swap Basket 1 subject/);

    const inProgress = evaluateCourseEligibility(
      wildcardCourse,
      'all',
      {
        'basket-1': 'combined-mathematics',
        'basket-2': null,
        'basket-3': null,
      },
      subjectById,
      universityById,
      streamById
    );
    assert.equal(inProgress.status, 'in-progress');
    assert.equal(
      inProgress.bestPathway?.summaryText,
      'Needs Any Basket 2 subject + Any Basket 3 subject'
    );

    const previews = generateValidCombinationsPreview(
      wildcardCourse.pathways[0],
      subjectById,
      5
    );
    assert.ok(previews.length > 0);
    for (const line of previews) {
      assert.doesNotMatch(line, /__ALL_SUBJECTS__/);
    }
  });

  it('computes exact combination counts dynamically when catalog subjects grow', () => {
    const pathway = wildcardCourse.pathways[0];
    const idsInitial = Array.from(subjectById.keys());
    const initialCount = countTotalBasketCombinations(pathway, idsInitial);
    // Brute-force check against C(11, 3) minus C(8, 3) = 165 - 56 = 109
    assert.equal(initialCount, 109);

    const idsAfterAddingFuture = [...idsInitial, 'future-french'];
    const updatedCount = countTotalBasketCombinations(pathway, idsAfterAddingFuture);
    // C(12, 3) - C(9, 3) = 220 - 84 = 136
    assert.equal(updatedCount, 136);

    const allThreeWildcard: EligibilityPathway = {
      label: 'Any 3 Subjects',
      streamIds: [],
      basket1SubjectIds: [ALL_SUBJECTS_WILDCARD],
      basket2SubjectIds: [ALL_SUBJECTS_WILDCARD],
      basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
    };
    assert.equal(countTotalBasketCombinations(allThreeWildcard, idsInitial), 165); // C(11, 3)

    const oneWildcardPathway: EligibilityPathway = {
      label: '1 Wildcard',
      streamIds: [],
      basket1SubjectIds: ['combined-mathematics'],
      basket2SubjectIds: ['physics'],
      basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
    };
    assert.equal(countTotalBasketCombinations(oneWildcardPathway, idsInitial), 9); // 11 - 2 remaining
  });

  it('evaluates Moratuwa IT-style configuration (4 Basket-1 subjects + All Subjects in B2 & B3) as eligible regardless of slot placement', () => {
    const allThreeBasketSubjects: ALSubject[] = subjects.map((s) => ({
      ...s,
      baskets: ['basket-1', 'basket-2', 'basket-3'],
    }));
    const allBasketMap = new Map(allThreeBasketSubjects.map((s) => [s.id, s]));
    const mrtItCourse: DegreeCourse = {
      id: 'mrt-information-technology-it',
      name: 'Information Technology (IT)',
      courseCode: '026G',
      universityId: 'uom',
      allowedStreamIds: [],
      pathways: [
        {
          label: 'Primary 3-Basket Pathway',
          streamIds: [],
          basket1SubjectIds: ['higher-mathematics', 'combined-mathematics', 'physics'],
          basket2SubjectIds: [ALL_SUBJECTS_WILDCARD],
          basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
        },
      ],
      isPublished: true,
    };

    const direct = evaluateCourseEligibility(
      mrtItCourse,
      'physical-science',
      { 'basket-1': 'combined-mathematics', 'basket-2': 'physics', 'basket-3': 'chemistry' },
      allBasketMap,
      universityById,
      streamById
    );
    assert.equal(direct.status, 'eligible');

    const swapped = evaluateCourseEligibility(
      mrtItCourse,
      'commerce',
      { 'basket-1': 'accounting', 'basket-2': 'economics', 'basket-3': 'physics' },
      allBasketMap,
      universityById,
      streamById
    );
    assert.equal(swapped.status, 'eligible');
    assert.equal(
      swapped.bestPathway?.basketDetails.find((d) => d.basketId === 'basket-1')?.selectedSubjectId,
      'physics'
    );
  });

  it('accurately and instantaneously counts 100-subject baskets and matches brute-force counts on overlapping pools', () => {
    const bruteForceCount = (b1: string[], b2: string[], b3: string[]) => {
      const seen = new Set<string>();
      for (const a of b1) {
        for (const b of b2) {
          if (b === a) continue;
          for (const c of b3) {
            if (c === a || c === b) continue;
            seen.add([a, b, c].sort().join('|'));
          }
        }
      }
      return seen.size;
    };

    const overlappingCases: [string[], string[], string[]][] = [
      [['s1', 's2', 's3'], ['s2', 's3', 's4'], ['s3', 's4', 's5']],
      [['s1', 's2', 's3', 's4'], ['s1', 's2', 's3', 's4'], ['s1', 's2', 's3', 's4']],
      [['s1', 's2'], ['s2', 's3', 's4', 's5'], ['s1', 's4', 's6']],
    ];
    for (const [b1, b2, b3] of overlappingCases) {
      assert.equal(
        countTotalBasketCombinations({
          label: 'Overlap',
          streamIds: [],
          basket1SubjectIds: b1,
          basket2SubjectIds: b2,
          basket3SubjectIds: b3,
        }),
        bruteForceCount(b1, b2, b3)
      );
    }

    // 100 disjoint subjects in each of 3 baskets -> 100 * 100 * 100 = 1,000,000 combinations
    const b1Large = Array.from({ length: 100 }, (_, i) => `b1-sub-${i}`);
    const b2Large = Array.from({ length: 100 }, (_, i) => `b2-sub-${i}`);
    const b3Large = Array.from({ length: 100 }, (_, i) => `b3-sub-${i}`);
    assert.equal(
      countTotalBasketCombinations({
        label: 'Large 100-per-basket',
        streamIds: [],
        basket1SubjectIds: b1Large,
        basket2SubjectIds: b2Large,
        basket3SubjectIds: b3Large,
      }),
      1_000_000
    );

    // 100 subjects shared across all 3 baskets -> C(100, 3) = 161,700 combinations
    assert.equal(
      countTotalBasketCombinations({
        label: 'Shared 100-per-basket',
        streamIds: [],
        basket1SubjectIds: b1Large,
        basket2SubjectIds: b1Large,
        basket3SubjectIds: b1Large,
      }),
      161_700
    );
  });

  it('clones a degree course draft cleanly with fresh arrays, blank course code, and next unused university', () => {
    const sourceCourse: DegreeCourse = {
      id: 'uoc-llb',
      name: 'Bachelor of Laws',
      courseCode: '031C',
      universityId: 'uoc',
      facultyName: 'Faculty of Law',
      allowedStreamIds: ['arts', 'commerce'],
      pathways: [
        {
          label: 'Pathway A',
          streamIds: ['arts'],
          basket1SubjectIds: ['accounting', 'biology'],
          basket2SubjectIds: ['physics'],
          basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
        },
      ],
      durationYears: 4,
      medium: 'English',
      overview: 'LL.B. Honours program',
      isPublished: true,
    };

    const draft = buildCourseCloneDraft(
      sourceCourse,
      universities,
      [sourceCourse],
      subjectById
    );

    assert.equal(draft.name, 'Bachelor of Laws');
    assert.equal(draft.courseCode, '');
    assert.equal(draft.universityId, 'uom'); // advances to the university that does not yet have Bachelor of Laws
    assert.equal(draft.facultyName, 'Faculty of Law');
    assert.equal(draft.durationYears, '4');
    assert.equal(draft.medium, 'English');
    assert.equal(draft.overview, 'LL.B. Honours program');
    assert.equal(draft.isPublished, true);
    assert.deepEqual(draft.allowedStreamIds, ['arts', 'commerce']);
    assert.deepEqual(draft.pathways, sourceCourse.pathways);

    // Mutating the cloned draft must not mutate the source course
    draft.allowedStreamIds.push('physical-science');
    draft.pathways[0].basket1SubjectIds.push('ict');
    assert.deepEqual(sourceCourse.allowedStreamIds, ['arts', 'commerce']);
    assert.deepEqual(sourceCourse.pathways[0].basket1SubjectIds, ['accounting', 'biology']);
  });
});

describe('Degree-Level Mutually Exclusive Subject Groups', () => {
  const lawSubjects: ALSubject[] = [
    ...subjects,
    { id: 'buddhism', name: 'Buddhism', code: '41', baskets: ['basket-2', 'basket-3'], streamIds: ['arts'], isCommon: false, isPublished: true },
    { id: 'buddhist-civilization', name: 'Buddhist Civilization', code: '42', baskets: ['basket-2', 'basket-3'], streamIds: ['arts'], isCommon: false, isPublished: true },
    { id: 'christianity', name: 'Christianity', code: '43', baskets: ['basket-2', 'basket-3'], streamIds: ['arts'], isCommon: false, isPublished: true },
    { id: 'christian-civilization', name: 'Christian Civilization', code: '44', baskets: ['basket-2', 'basket-3'], streamIds: ['arts'], isCommon: false, isPublished: true },
    { id: 'sinhala', name: 'Sinhala', code: '71', baskets: ['basket-2', 'basket-3'], streamIds: ['arts'], isCommon: false, isPublished: true },
    { id: 'mathematics', name: 'Mathematics', code: '10', baskets: ['basket-1', 'basket-2'], streamIds: ['arts', 'physical-science'], isCommon: false, isPublished: true },
  ];
  const lawSubjectMap = new Map(lawSubjects.map((s) => [s.id, s]));

  const llbCourse: DegreeCourse = {
    id: 'uoc-llb-honours',
    name: 'Bachelor of Laws',
    courseCode: '031C',
    universityId: 'uoc',
    allowedStreamIds: ['arts', 'commerce', 'physical-science'],
    pathways: [
      {
        label: 'Rule (b): 1 or 2 List (a) + Remaining from List (b)',
        streamIds: ['arts', 'commerce', 'physical-science'],
        basket1SubjectIds: ['accounting', 'economics', 'combined-mathematics', 'mathematics'],
        basket2SubjectIds: ['buddhism', 'buddhist-civilization', 'christianity', 'christian-civilization', 'sinhala', 'economics', 'mathematics'],
        basket3SubjectIds: ['buddhism', 'buddhist-civilization', 'christianity', 'christian-civilization', 'sinhala'],
      },
    ],
    excludedSubjectGroups: [
      { label: 'Buddhism / Buddhist Civilization', subjectIds: ['buddhism', 'buddhist-civilization'] },
      { label: 'Christianity / Christian Civilization', subjectIds: ['christianity', 'christian-civilization'] },
      { label: 'Mathematics / Combined Mathematics', subjectIds: ['mathematics', 'combined-mathematics'] },
    ],
    isPublished: true,
  };

  it('prevents combining Buddhism and Buddhist Civilization across Basket 2 & Basket 3 while allowing valid pairs', () => {
    const conflictRes = evaluateCourseEligibility(
      llbCourse,
      'arts',
      {
        'basket-1': 'economics',
        'basket-2': 'buddhism',
        'basket-3': 'buddhist-civilization',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.equal(conflictRes.status, 'near-match');
    assert.equal(conflictRes.allMatchedPathways.length, 0);
    assert.equal(conflictRes.bestPathway?.exclusionConflicts?.length, 1);
    assert.match(
      conflictRes.bestPathway?.summaryText ?? '',
      /Cannot combine Buddhism and Buddhist Civilization together/
    );

    // Selecting Mathematics + Combined Mathematics + another subject also blocked
    const mathsConflictRes = evaluateCourseEligibility(
      llbCourse,
      'physical-science',
      {
        'basket-1': 'combined-mathematics',
        'basket-2': 'mathematics',
        'basket-3': 'sinhala',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.equal(mathsConflictRes.status, 'near-match');
    assert.match(
      mathsConflictRes.bestPathway?.summaryText ?? '',
      /Cannot combine Mathematics and Combined Mathematics together/
    );

    // Replacing Buddhist Civilization with Sinhala makes it eligible
    const validRes = evaluateCourseEligibility(
      llbCourse,
      'arts',
      {
        'basket-1': 'economics',
        'basket-2': 'buddhism',
        'basket-3': 'sinhala',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.equal(validRes.status, 'eligible');
    assert.equal(validRes.allMatchedPathways.length, 1);
    assert.equal(validRes.bestPathway?.exclusionConflicts, undefined);

    // Choosing both subjects from the same exclusion group before all 3 baskets are picked is NOT in-progress
    const partialConflictRes = evaluateCourseEligibility(
      llbCourse,
      'arts',
      {
        'basket-1': null,
        'basket-2': 'buddhism',
        'basket-3': 'buddhist-civilization',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.notEqual(partialConflictRes.status, 'eligible');
    assert.notEqual(partialConflictRes.status, 'in-progress');

    // Exclusion conflict + basket mismatch yields ineligible
    const doubleProblemRes = evaluateCourseEligibility(
      llbCourse,
      'arts',
      {
        'basket-1': 'biology',
        'basket-2': 'buddhism',
        'basket-3': 'buddhist-civilization',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.equal(doubleProblemRes.status, 'ineligible');
  });

  it('enforces degree exclusions even when wildcard __ALL_SUBJECTS__ is used in a basket', () => {
    const openWithExclusions: DegreeCourse = {
      ...llbCourse,
      id: 'uoc-open-excl',
      pathways: [
        {
          label: '1 Core + Any 2 (Excluding conflicting pairs)',
          streamIds: [],
          basket1SubjectIds: ['accounting', 'economics'],
          basket2SubjectIds: [ALL_SUBJECTS_WILDCARD],
          basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
        },
      ],
    };

    const res = evaluateCourseEligibility(
      openWithExclusions,
      'all',
      {
        'basket-1': 'accounting',
        'basket-2': 'buddhism',
        'basket-3': 'buddhist-civilization',
      },
      lawSubjectMap,
      universityById,
      streamById
    );
    assert.equal(res.status, 'near-match');
    assert.equal(res.allMatchedPathways.length, 0);
  });

  it('matches brute-force counts and omits conflicting combinations from previews', () => {
    const bruteForceWithExclusions = (
      b1: string[],
      b2: string[],
      b3: string[],
      groups: SubjectExclusionGroup[]
    ) => {
      const seen = new Set<string>();
      for (const a of b1) {
        for (const b of b2) {
          if (b === a) continue;
          for (const c of b3) {
            if (c === a || c === b) continue;
            if (findExclusionConflicts([a, b, c], groups).length > 0) continue;
            seen.add([a, b, c].sort().join('|'));
          }
        }
      }
      return seen.size;
    };

    // Case 1: Law pathway with 3 exclusion groups
    const p = llbCourse.pathways[0];
    const groups = llbCourse.excludedSubjectGroups!;
    assert.equal(
      countTotalBasketCombinations(p, undefined, groups),
      bruteForceWithExclusions(p.basket1SubjectIds, p.basket2SubjectIds, p.basket3SubjectIds, groups)
    );

    // Case 2: Overlapping + 3-item exclusion groups on overlapping pools
    const overlapGroups: SubjectExclusionGroup[] = [
      { label: 'G1', subjectIds: ['s1', 's2', 's3'] },
      { label: 'G2', subjectIds: ['s2', 's4'] },
      { label: 'G3', subjectIds: ['s4', 's5'] },
    ];
    const overlapPathway: EligibilityPathway = {
      label: 'Overlap',
      streamIds: [],
      basket1SubjectIds: ['s1', 's2', 's3', 's6'],
      basket2SubjectIds: ['s2', 's3', 's4', 's5', 's6'],
      basket3SubjectIds: ['s1', 's4', 's5', 's6', 's7'],
    };
    assert.equal(
      countTotalBasketCombinations(overlapPathway, undefined, overlapGroups),
      bruteForceWithExclusions(
        overlapPathway.basket1SubjectIds,
        overlapPathway.basket2SubjectIds,
        overlapPathway.basket3SubjectIds,
        overlapGroups
      )
    );

    // Case 3: Wildcard + exclusions parity
    const allIds = lawSubjects.map((s) => s.id);
    const wildcardPathway: EligibilityPathway = {
      label: 'Wildcard + Excl',
      streamIds: [],
      basket1SubjectIds: ['accounting', 'economics'],
      basket2SubjectIds: [ALL_SUBJECTS_WILDCARD],
      basket3SubjectIds: [ALL_SUBJECTS_WILDCARD],
    };
    assert.equal(
      countTotalBasketCombinations(wildcardPathway, allIds, groups),
      bruteForceWithExclusions(wildcardPathway.basket1SubjectIds, allIds, allIds, groups)
    );

    // Preview omits conflicting pairs
    const simpleConflictPathway: EligibilityPathway = {
      label: 'Preview Excl',
      streamIds: ['arts'],
      basket1SubjectIds: ['economics'],
      basket2SubjectIds: ['buddhism'],
      basket3SubjectIds: ['buddhist-civilization', 'sinhala'],
    };
    assert.deepEqual(
      generateValidCombinationsPreview(simpleConflictPathway, lawSubjectMap, 10, groups),
      ['Economics + Buddhism + Sinhala']
    );
  });

  it('deep-clones excludedSubjectGroups when duplicating a degree course', () => {
    const draft = buildCourseCloneDraft(llbCourse, universities, [llbCourse], lawSubjectMap);
    assert.deepEqual(draft.excludedSubjectGroups, llbCourse.excludedSubjectGroups);
    draft.excludedSubjectGroups[0].subjectIds.push('sinhala');
    assert.deepEqual(llbCourse.excludedSubjectGroups?.[0].subjectIds, [
      'buddhism',
      'buddhist-civilization',
    ]);
  });
});

describe('Subject-Level Cannot Combine With (Bidirectional Exclusions)', () => {
  const symmetricSubjects: ALSubject[] = [
    ...subjects,
    {
      id: 'buddhism',
      name: 'Buddhism',
      code: '41',
      baskets: ['basket-1', 'basket-2', 'basket-3'],
      streamIds: ['arts'],
      cannotCombineWithIds: ['buddhist-civilization'],
      isCommon: false,
      isPublished: true,
    },
    {
      id: 'buddhist-civilization',
      name: 'Buddhist Civilization',
      code: '42',
      baskets: ['basket-1', 'basket-2', 'basket-3'],
      streamIds: ['arts'],
      // Intentionally omitted on this side to verify symmetric map resolution
      isCommon: false,
      isPublished: true,
    },
    {
      id: 'sinhala',
      name: 'Sinhala',
      code: '71',
      baskets: ['basket-1', 'basket-2', 'basket-3'],
      streamIds: ['arts'],
      isCommon: false,
      isPublished: true,
    },
  ];
  const symMap = new Map(symmetricSubjects.map((s) => [s.id, s]));

  const openArtsCourse: DegreeCourse = {
    id: 'uoc-arts',
    name: 'Bachelor of Arts',
    courseCode: '019',
    universityId: 'uoc',
    allowedStreamIds: ['arts'],
    pathways: [
      {
        label: 'Arts General',
        streamIds: ['arts'],
        basket1SubjectIds: ['economics', 'sinhala'],
        basket2SubjectIds: ['buddhism', 'buddhist-civilization'],
        basket3SubjectIds: ['buddhism', 'buddhist-civilization', 'sinhala'],
      },
    ],
    isPublished: true,
  };

  it('resolves subject conflicts symmetrically even if only one subject stores cannotCombineWithIds', () => {
    const conflictMap = buildSubjectConflictMap(symmetricSubjects);
    assert.deepEqual(getSymmetricSubjectConflictIds('buddhism', conflictMap), [
      'buddhist-civilization',
    ]);
    assert.deepEqual(
      getSymmetricSubjectConflictIds('buddhist-civilization', conflictMap),
      ['buddhism']
    );
    assert.deepEqual(getSymmetricSubjectConflictIds('sinhala', conflictMap), []);
  });

  it('blocks conflicting subject combinations in evaluation, counts, and previews alongside course exclusions without double-counting', () => {
    const conflictRes = evaluateCourseEligibility(
      openArtsCourse,
      'arts',
      {
        'basket-1': 'economics',
        'basket-2': 'buddhism',
        'basket-3': 'buddhist-civilization',
      },
      symMap,
      universityById,
      streamById
    );
    assert.equal(conflictRes.status, 'near-match');
    assert.equal(conflictRes.bestPathway?.exclusionConflicts?.length, 1);
    assert.match(
      conflictRes.bestPathway?.summaryText ?? '',
      /Cannot combine Buddhism and Buddhist Civilization together/
    );

    // Deduplicates when both subject-level cannotCombineWithIds AND course-level excludedSubjectGroups cover the same pair
    const duplicateGroups: SubjectExclusionGroup[] = [
      { label: 'Buddhism / Buddhist Civilization', subjectIds: ['buddhism', 'buddhist-civilization'] },
    ];
    const dedupedConflicts = findExclusionConflicts(
      ['economics', 'buddhism', 'buddhist-civilization'],
      duplicateGroups,
      symMap
    );
    assert.equal(dedupedConflicts.length, 1);

    // Count matches brute force both with subject-level conflicts alone and combined with course exclusions
    const pathway = openArtsCourse.pathways[0];
    assert.equal(countTotalBasketCombinations(pathway, undefined, undefined, symMap), 2);
    assert.equal(countTotalBasketCombinations(pathway, undefined, duplicateGroups, symMap), 2);

    // Previews omit Buddhism + Buddhist Civilization
    const previews = generateValidCombinationsPreview(pathway, symMap, 10);
    assert.deepEqual(previews, [
      'Economics + Buddhism + Sinhala',
      'Economics + Buddhist Civilization + Sinhala',
    ]);
  });

  it('disables conflicting candidates across other baskets and in All/Search mode even when all 3 slots are filled', () => {
    const conflictMap = buildSubjectConflictMap(symmetricSubjects);
    const buddhism = symMap.get('buddhism')!;
    const buddhistCiv = symMap.get('buddhist-civilization')!;

    // Scenario 1: Buddhism selected in Basket 1, browsing Basket 2 or Basket 3 -> Buddhist Civilization disabled
    const selB1 = { 'basket-1': 'buddhism', 'basket-2': null, 'basket-3': null };
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB1, 'basket-2', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB1, 'basket-3', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB1, 'all', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );

    // Scenario 2: Buddhism selected in Basket 2, browsing Basket 1 or Basket 3 -> Buddhist Civilization disabled
    const selB2 = { 'basket-1': null, 'basket-2': 'buddhism', 'basket-3': null };
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB2, 'basket-1', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB2, 'basket-3', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );

    // Scenario 3: All 3 baskets filled (Buddhism in Basket 1), viewing All tab -> Buddhist Civilization still reports conflict
    const selAllFull = { 'basket-1': 'buddhism', 'basket-2': 'sinhala', 'basket-3': 'economics' };
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selAllFull, 'all', conflictMap, symMap).map((s) => s.id),
      ['buddhism']
    );

    // Scenario 4: Targeting the exact basket currently holding Buddhism allows direct replacement in that single slot
    assert.equal(resolveCandidateTargetBasket(buddhistCiv, selB1, 'basket-1'), 'basket-1');
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhistCiv, selB1, 'basket-1', conflictMap, symMap),
      []
    );

    // Scenario 5: Already-selected subject itself is never flagged as self-conflicting
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhism, selB1, 'basket-1', conflictMap, symMap),
      []
    );
    assert.deepEqual(
      getCandidateSelectionConflicts(buddhism, selB1, 'all', conflictMap, symMap),
      []
    );
  });
});



