import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  countTotalBasketCombinations,
  evaluateCourseEligibility,
  evaluatePathway,
  generateValidCombinationsPreview,
  groupSelectedByBasket,
  hydratePathwayToBaskets,
} from '../src/lib/eligibility.ts';
import { ALL_SUBJECTS_WILDCARD, type ALSubject, type DegreeCourse, type EligibilityPathway, type University } from '../src/types/catalog.ts';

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
});


