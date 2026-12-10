import type {
  ALSubject,
  CourseMatchResult,
  DegreeCourse,
  EligibilityPathway,
  EligibilityStatus,
  PathwayEvaluation,
  University,
} from '../types/catalog';

function statusRank(status: EligibilityStatus): number {
  switch (status) {
    case 'eligible':
      return 0;
    case 'in-progress':
      return 1;
    case 'near-match':
      return 2;
    case 'ineligible':
      return 3;
  }
}

export function evaluatePathway(
  pathway: EligibilityPathway,
  selectedStreamId: string,
  selectedSubjectIds: string[],
  subjectById: Map<string, ALSubject>,
  streamById?: Map<string, string>
): PathwayEvaluation {
  const uniqueSelectedIds = Array.from(new Set(selectedSubjectIds)).slice(0, 3);

  const streamAllowed =
    selectedStreamId === 'all' ||
    pathway.streamIds.length === 0 ||
    pathway.streamIds.includes(selectedStreamId);

  if (!streamAllowed) {
    const streamNames = pathway.streamIds
      .map((id) => streamById?.get(id) ?? id)
      .join(' or ');
    return {
      pathway,
      status: 'ineligible',
      matchedRequiredIds: [],
      missingRequiredIds: pathway.requiredSubjectIds,
      matchedElectiveIds: [],
      remainingElectivesNeeded: pathway.electivePickCount,
      totalMissingCount: pathway.requiredSubjectIds.length + pathway.electivePickCount + 1,
      summaryText: streamNames
        ? `Requires ${streamNames} stream`
        : 'Requires a different A/L stream',
    };
  }

  const selectedSet = new Set(uniqueSelectedIds);
  const requiredSet = new Set(pathway.requiredSubjectIds);

  const matchedRequiredIds = pathway.requiredSubjectIds.filter((id) => selectedSet.has(id));
  const missingRequiredIds = pathway.requiredSubjectIds.filter((id) => !selectedSet.has(id));

  let matchedElectiveIds: string[] = [];
  if (pathway.electivePickCount > 0) {
    if (pathway.electiveSubjectIds.length === 0) {
      // Any additional subject not already counted as required satisfies the elective pick
      matchedElectiveIds = uniqueSelectedIds.filter((id) => !requiredSet.has(id));
    } else {
      matchedElectiveIds = pathway.electiveSubjectIds.filter(
        (id) => !requiredSet.has(id) && selectedSet.has(id)
      );
    }
  }

  const remainingElectivesNeeded = Math.max(
    0,
    pathway.electivePickCount - matchedElectiveIds.length
  );
  const totalMissingCount = missingRequiredIds.length + remainingElectivesNeeded;

  const remainingSlots = Math.max(0, 3 - uniqueSelectedIds.length);
  let status: EligibilityStatus = 'ineligible';

  if (uniqueSelectedIds.length === 0) {
    status = 'in-progress';
  } else if (totalMissingCount === 0) {
    status = 'eligible';
  } else if (uniqueSelectedIds.length < 3) {
    if (totalMissingCount <= remainingSlots) {
      status = 'in-progress';
    } else if (totalMissingCount === remainingSlots + 1) {
      status = 'near-match';
    } else {
      status = 'ineligible';
    }
  } else {
    status = totalMissingCount === 1 ? 'near-match' : 'ineligible';
  }

  const formatNames = (ids: string[]) =>
    ids.map((id) => subjectById.get(id)?.name ?? id).join(' · ');

  const describeMissingParts = () => {
    const parts: string[] = [];
    if (missingRequiredIds.length > 0) {
      parts.push(formatNames(missingRequiredIds));
    }
    if (remainingElectivesNeeded > 0) {
      if (pathway.electiveSubjectIds.length > 0) {
        const availableElectives = pathway.electiveSubjectIds.filter(
          (id) => !selectedSet.has(id) && !requiredSet.has(id)
        );
        if (availableElectives.length > 0) {
          parts.push(
            `${remainingElectivesNeeded} from ${availableElectives
              .slice(0, 4)
              .map((id) => subjectById.get(id)?.name ?? id)
              .join(' / ')}${availableElectives.length > 4 ? '…' : ''}`
          );
        } else {
          parts.push(
            `${remainingElectivesNeeded} elective${remainingElectivesNeeded > 1 ? 's' : ''}`
          );
        }
      } else {
        parts.push(
          `any ${remainingElectivesNeeded} more subject${remainingElectivesNeeded > 1 ? 's' : ''}`
        );
      }
    }
    return parts;
  };

  let summaryText = '';
  if (status === 'eligible') {
    const usedIds = [
      ...matchedRequiredIds,
      ...matchedElectiveIds.slice(0, pathway.electivePickCount),
    ];
    summaryText =
      usedIds.length > 0
        ? `Matched via ${formatNames(usedIds)}`
        : pathway.label || 'Matches pathway requirements';
  } else if (status === 'in-progress') {
    const neededParts = describeMissingParts();
    summaryText =
      neededParts.length > 0
        ? `Needs ${neededParts.join(' + ')}`
        : 'Selectable with remaining picks';
  } else if (status === 'near-match') {
    if (missingRequiredIds.length === 1 && remainingElectivesNeeded === 0) {
      summaryText = `Swap 1 subject for ${
        subjectById.get(missingRequiredIds[0])?.name ?? missingRequiredIds[0]
      }`;
    } else if (remainingElectivesNeeded === 1) {
      if (pathway.electiveSubjectIds.length > 0) {
        const candidates = pathway.electiveSubjectIds
          .filter((id) => !selectedSet.has(id) && !requiredSet.has(id))
          .slice(0, 3)
          .map((id) => subjectById.get(id)?.name ?? id)
          .join(' or ');
        summaryText = candidates ? `Needs 1 elective (${candidates})` : '1 subject away';
      } else {
        summaryText = '1 subject away';
      }
    } else {
      summaryText = '1 subject away';
    }
  } else {
    const missingParts = describeMissingParts();
    summaryText =
      missingParts.length > 0
        ? `Missing ${missingParts.join(' + ')}`
        : 'Does not match selected combination';
  }

  return {
    pathway,
    status,
    matchedRequiredIds,
    missingRequiredIds,
    matchedElectiveIds,
    remainingElectivesNeeded,
    totalMissingCount,
    summaryText,
  };
}

export function evaluateCourseEligibility(
  course: DegreeCourse,
  selectedStreamId: string,
  selectedSubjectIds: string[],
  subjectById: Map<string, ALSubject>,
  universityById: Map<string, University>,
  streamById?: Map<string, string>
): CourseMatchResult {
  const university = universityById.get(course.universityId);
  const streamEligibleAtCourseLevel =
    selectedStreamId === 'all' ||
    course.allowedStreamIds.length === 0 ||
    course.allowedStreamIds.includes(selectedStreamId);

  if (!streamEligibleAtCourseLevel) {
    const allowedStreamNames = course.allowedStreamIds
      .map((id) => streamById?.get(id) ?? id)
      .join(' or ');
    const fallbackPathway = course.pathways[0] ?? {
      label: 'Stream Requirement',
      streamIds: course.allowedStreamIds,
      requiredSubjectIds: [],
      electiveSubjectIds: [],
      electivePickCount: 0,
    };
    return {
      course,
      university,
      status: 'ineligible',
      bestPathway: {
        pathway: fallbackPathway,
        status: 'ineligible',
        matchedRequiredIds: [],
        missingRequiredIds: fallbackPathway.requiredSubjectIds,
        matchedElectiveIds: [],
        remainingElectivesNeeded: fallbackPathway.electivePickCount,
        totalMissingCount: 3,
        summaryText: allowedStreamNames
          ? `Requires ${allowedStreamNames} stream`
          : 'Requires a different A/L stream',
      },
      allMatchedPathways: [],
    };
  }

  const evaluations = course.pathways.map((pathway) =>
    evaluatePathway(pathway, selectedStreamId, selectedSubjectIds, subjectById, streamById)
  );

  evaluations.sort((a, b) => {
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;
    return a.totalMissingCount - b.totalMissingCount;
  });

  const bestPathway = evaluations[0] ?? null;
  const status = bestPathway?.status ?? 'ineligible';
  const allMatchedPathways = evaluations.filter((ev) => ev.status === 'eligible');

  return {
    course,
    university,
    status,
    bestPathway,
    allMatchedPathways,
  };
}

export function generateValidCombinationsPreview(
  pathway: EligibilityPathway,
  subjectById: Map<string, ALSubject>,
  maxSamples = 8
): string[] {
  const reqNames = pathway.requiredSubjectIds.map((id) => subjectById.get(id)?.name ?? id);
  if (pathway.electivePickCount === 0) {
    return reqNames.length > 0 ? [reqNames.join(' + ')] : [];
  }

  const electivePool = pathway.electiveSubjectIds.filter(
    (id) => !pathway.requiredSubjectIds.includes(id)
  );

  if (electivePool.length === 0) {
    return [
      `${reqNames.length > 0 ? reqNames.join(' + ') + ' + ' : ''}Any ${pathway.electivePickCount} subject${
        pathway.electivePickCount > 1 ? 's' : ''
      }`,
    ];
  }

  const results: string[] = [];

  function pickCombos(startIdx: number, chosen: string[]) {
    if (results.length >= maxSamples) return;
    if (chosen.length === pathway.electivePickCount) {
      const names = [...reqNames, ...chosen.map((id) => subjectById.get(id)?.name ?? id)];
      results.push(names.join(' + '));
      return;
    }
    for (let i = startIdx; i < electivePool.length; i++) {
      pickCombos(i + 1, [...chosen, electivePool[i]]);
    }
  }

  pickCombos(0, []);
  return results;
}

export function slugifyId(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 60) || `item-${Date.now()}`;
}
