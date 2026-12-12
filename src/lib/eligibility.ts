import {
  ALSubject,
  BasketMatchDetail,
  CourseMatchResult,
  DegreeCourse,
  EligibilityPathway,
  EligibilityStatus,
  getBasketLabel,
  inferDefaultBasket,
  isAllSubjectsPool,
  normalizeSubjectBaskets,
  PathwayEvaluation,
  SUBJECT_BASKET_IDS,
  SubjectBasketId,
  University,
} from '../types/catalog';

export type SubjectSelectionInput = string[] | Record<SubjectBasketId, string | null>;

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

export function getSubjectBaskets(
  subjectId: string,
  subjectById: Map<string, ALSubject>
): SubjectBasketId[] {
  const sub = subjectById.get(subjectId);
  if (sub) {
    return normalizeSubjectBaskets(sub);
  }
  return [inferDefaultBasket({ id: subjectId })];
}

export function getSubjectBasket(
  subjectId: string,
  subjectById: Map<string, ALSubject>
): SubjectBasketId {
  return getSubjectBaskets(subjectId, subjectById)[0] ?? 'basket-1';
}

export function extractSelectedSubjectIds(selection: SubjectSelectionInput): string[] {
  if (Array.isArray(selection)) {
    return Array.from(new Set(selection.filter(Boolean)));
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const bId of SUBJECT_BASKET_IDS) {
    const id = selection[bId];
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function groupSelectedByBasket(
  selection: SubjectSelectionInput,
  subjectById: Map<string, ALSubject>
): Record<SubjectBasketId, string | null> {
  const result: Record<SubjectBasketId, string | null> = {
    'basket-1': null,
    'basket-2': null,
    'basket-3': null,
  };

  if (!Array.isArray(selection)) {
    const used = new Set<string>();
    for (const bId of SUBJECT_BASKET_IDS) {
      const chosen = selection[bId];
      if (chosen && !used.has(chosen)) {
        result[bId] = chosen;
        used.add(chosen);
      }
    }
    return result;
  }

  const uniqueIds = Array.from(new Set(selection.filter(Boolean)));
  // Assign single-basket subjects first, then multi-basket subjects to open allowed slots
  const multiBasketIds: string[] = [];
  for (const id of uniqueIds) {
    const baskets = getSubjectBaskets(id, subjectById);
    if (baskets.length === 1 && !result[baskets[0]]) {
      result[baskets[0]] = id;
    } else {
      multiBasketIds.push(id);
    }
  }
  for (const id of multiBasketIds) {
    const baskets = getSubjectBaskets(id, subjectById);
    const openAllowed = baskets.find((b) => !result[b]);
    if (openAllowed) {
      result[openAllowed] = id;
    } else {
      const anyOpen = SUBJECT_BASKET_IDS.find((b) => !result[b]);
      if (anyOpen) result[anyOpen] = id;
    }
  }
  return result;
}

export function hasBasketPools(pathway: EligibilityPathway): boolean {
  return (
    (pathway.basket1SubjectIds?.length ?? 0) > 0 ||
    (pathway.basket2SubjectIds?.length ?? 0) > 0 ||
    (pathway.basket3SubjectIds?.length ?? 0) > 0
  );
}

export function getPathwayBasketPool(
  pathway: EligibilityPathway,
  basketId: SubjectBasketId
): string[] {
  switch (basketId) {
    case 'basket-1':
      return pathway.basket1SubjectIds ?? [];
    case 'basket-2':
      return pathway.basket2SubjectIds ?? [];
    case 'basket-3':
      return pathway.basket3SubjectIds ?? [];
  }
}

export function hydratePathwayToBaskets(
  pathway: EligibilityPathway,
  subjectById: Map<string, ALSubject>
): EligibilityPathway {
  if (hasBasketPools(pathway)) {
    return {
      ...pathway,
      basket1SubjectIds: [...(pathway.basket1SubjectIds ?? [])],
      basket2SubjectIds: [...(pathway.basket2SubjectIds ?? [])],
      basket3SubjectIds: [...(pathway.basket3SubjectIds ?? [])],
    };
  }
  const b1 = new Set<string>();
  const b2 = new Set<string>();
  const b3 = new Set<string>();
  const allLegacyIds = [
    ...(pathway.requiredSubjectIds ?? []),
    ...(pathway.electiveSubjectIds ?? []),
  ];
  for (const id of allLegacyIds) {
    const basket = getSubjectBasket(id, subjectById);
    if (basket === 'basket-1') b1.add(id);
    else if (basket === 'basket-2') b2.add(id);
    else b3.add(id);
  }
  return {
    ...pathway,
    basket1SubjectIds: Array.from(b1),
    basket2SubjectIds: Array.from(b2),
    basket3SubjectIds: Array.from(b3),
  };
}

export function countTotalBasketCombinations(
  pathway: EligibilityPathway,
  allSubjectIds?: string[]
): number {
  const b1 = pathway.basket1SubjectIds ?? [];
  const b2 = pathway.basket2SubjectIds ?? [];
  const b3 = pathway.basket3SubjectIds ?? [];
  if (b1.length === 0 || b2.length === 0 || b3.length === 0) return 0;

  const all1 = isAllSubjectsPool(b1);
  const all2 = isAllSubjectsPool(b2);
  const all3 = isAllSubjectsPool(b3);

  if (!all1 && !all2 && !all3) {
    const seen = new Set<string>();
    for (const id1 of b1) {
      for (const id2 of b2) {
        if (id2 === id1) continue;
        for (const id3 of b3) {
          if (id3 === id1 || id3 === id2) continue;
          seen.add([id1, id2, id3].sort().join('|'));
        }
      }
    }
    return seen.size;
  }

  if (!allSubjectIds || allSubjectIds.length === 0) return 0;

  const explicitPools: string[][] = [];
  if (!all1) explicitPools.push(Array.from(new Set(b1)));
  if (!all2) explicitPools.push(Array.from(new Set(b2)));
  if (!all3) explicitPools.push(Array.from(new Set(b3)));

  const universe = new Set<string>(allSubjectIds);
  for (const pool of explicitPools) {
    for (const id of pool) universe.add(id);
  }
  if (universe.size < 3) return 0;

  if (explicitPools.length === 0) {
    const n = universe.size;
    return (n * (n - 1) * (n - 2)) / 6;
  }

  if (explicitPools.length === 1) {
    const explicitSet = new Set(explicitPools[0]);
    const k = explicitSet.size;
    if (k === 0) return 0;
    const u = universe.size - k;
    const c1 = k * ((u * (u - 1)) / 2);
    const c2 = ((k * (k - 1)) / 2) * u;
    const c3 = (k * (k - 1) * (k - 2)) / 6;
    return c1 + c2 + c3;
  }

  // Exactly 1 wildcard basket and 2 explicit baskets
  const [poolA, poolB] = explicitPools;
  const abUnion = new Set<string>([...poolA, ...poolB]);
  const outsideCount = Math.max(0, universe.size - abUnion.size);
  const seenPairs = new Set<string>();
  const seenTriples = new Set<string>();

  for (const a of poolA) {
    for (const b of poolB) {
      if (a === b) continue;
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      seenPairs.add(pairKey);
      for (const c of abUnion) {
        if (c === a || c === b) continue;
        seenTriples.add([a, b, c].sort().join('|'));
      }
    }
  }

  return seenPairs.size * outsideCount + seenTriples.size;
}

const BASKET_PERMUTATIONS: [SubjectBasketId, SubjectBasketId, SubjectBasketId][] = [
  ['basket-1', 'basket-2', 'basket-3'],
  ['basket-1', 'basket-3', 'basket-2'],
  ['basket-2', 'basket-1', 'basket-3'],
  ['basket-2', 'basket-3', 'basket-1'],
  ['basket-3', 'basket-1', 'basket-2'],
  ['basket-3', 'basket-2', 'basket-1'],
];

function evaluateBasketAssignment(
  selectedByBasket: Record<SubjectBasketId, string | null>,
  pathway: EligibilityPathway,
  subjectById: Map<string, ALSubject>
): BasketMatchDetail[] {
  const buildDetails = (
    mapping: Record<SubjectBasketId, string | null>
  ): BasketMatchDetail[] =>
    SUBJECT_BASKET_IDS.map((basketId) => {
      const allowedSubjectIds = getPathwayBasketPool(pathway, basketId);
      const chosenId = mapping[basketId];
      if (!chosenId) {
        return {
          basketId,
          selectedSubjectId: null,
          allowedSubjectIds,
          status: 'unselected',
        };
      }
      const isMatch = isAllSubjectsPool(allowedSubjectIds)
        ? true
        : allowedSubjectIds.includes(chosenId);
      return {
        basketId,
        selectedSubjectId: chosenId,
        allowedSubjectIds,
        status: isMatch ? 'matched' : 'mismatched',
      };
    });

  const direct = buildDetails(selectedByBasket);
  const directMismatches = direct.filter((d) => d.status === 'mismatched').length;
  if (directMismatches === 0) return direct;

  let bestDetails = direct;
  let bestMatched = direct.filter((d) => d.status === 'matched').length;
  let bestSwaps = 0;

  for (const perm of BASKET_PERMUTATIONS) {
    let validPlacement = true;
    let swaps = 0;
    const candidate: Record<SubjectBasketId, string | null> = {
      'basket-1': null,
      'basket-2': null,
      'basket-3': null,
    };

    for (let i = 0; i < 3; i++) {
      const sourceBasket = SUBJECT_BASKET_IDS[i];
      const targetBasket = perm[i];
      const subId = selectedByBasket[sourceBasket];
      if (!subId) continue;
      const targetPool = getPathwayBasketPool(pathway, targetBasket);
      const allowedBaskets = getSubjectBaskets(subId, subjectById);
      const fitsTargetPool =
        isAllSubjectsPool(targetPool) || targetPool.includes(subId);
      if (!allowedBaskets.includes(targetBasket) && !fitsTargetPool) {
        validPlacement = false;
        break;
      }
      if (sourceBasket !== targetBasket) swaps += 1;
      candidate[targetBasket] = subId;
    }

    if (!validPlacement) continue;
    const details = buildDetails(candidate);
    const matchedCount = details.filter((d) => d.status === 'matched').length;
    if (
      matchedCount > bestMatched ||
      (matchedCount === bestMatched && swaps < bestSwaps)
    ) {
      bestDetails = details;
      bestMatched = matchedCount;
      bestSwaps = swaps;
    }
  }

  return bestDetails;
}

export function evaluatePathway(
  pathway: EligibilityPathway,
  selectedStreamId: string,
  selection: SubjectSelectionInput,
  subjectById: Map<string, ALSubject>,
  streamById?: Map<string, string>
): PathwayEvaluation {
  const streamAllowed =
    selectedStreamId === 'all' ||
    pathway.streamIds.length === 0 ||
    pathway.streamIds.includes(selectedStreamId);

  const selectedByBasket = groupSelectedByBasket(selection, subjectById);
  const selectedSubjectIds = extractSelectedSubjectIds(selection);

  if (!streamAllowed) {
    const streamNames = pathway.streamIds
      .map((id) => streamById?.get(id) ?? id)
      .join(' or ');
    return {
      pathway,
      status: 'ineligible',
      basketDetails: SUBJECT_BASKET_IDS.map((basketId) => ({
        basketId,
        selectedSubjectId: selectedByBasket[basketId],
        allowedSubjectIds: getPathwayBasketPool(pathway, basketId),
        status: 'mismatched',
      })),
      matchedRequiredIds: [],
      missingRequiredIds: pathway.requiredSubjectIds ?? [],
      matchedElectiveIds: [],
      remainingElectivesNeeded: pathway.electivePickCount ?? 0,
      totalMissingCount: 4,
      summaryText: streamNames
        ? `Requires ${streamNames} stream`
        : 'Requires a different A/L stream',
    };
  }

  const formatNames = (ids: string[], sep = ' · ', maxNames = 3) => {
    if (isAllSubjectsPool(ids)) return 'Any A/L subject';
    const slice = ids.slice(0, maxNames).map((id) => subjectById.get(id)?.name ?? id);
    return `${slice.join(sep)}${ids.length > maxNames ? '…' : ''}`;
  };

  // --- 3-Basket Evaluation Mode ---
  if (hasBasketPools(pathway)) {
    const basketDetails = evaluateBasketAssignment(selectedByBasket, pathway, subjectById);

    const matchedDetails = basketDetails.filter((d) => d.status === 'matched');
    const unselectedDetails = basketDetails.filter((d) => d.status === 'unselected');
    const mismatchedDetails = basketDetails.filter((d) => d.status === 'mismatched');

    const selectedCount = 3 - unselectedDetails.length;
    const totalMissingCount = unselectedDetails.length + mismatchedDetails.length;

    let status: EligibilityStatus = 'ineligible';
    if (selectedCount === 0) {
      status = 'in-progress';
    } else if (totalMissingCount === 0) {
      status = 'eligible';
    } else if (selectedCount < 3) {
      if (mismatchedDetails.length === 0) {
        status = 'in-progress';
      } else if (mismatchedDetails.length === 1) {
        status = 'near-match';
      } else {
        status = 'ineligible';
      }
    } else {
      status = totalMissingCount === 1 ? 'near-match' : 'ineligible';
    }

    const describeBasketRequirement = (detail: BasketMatchDetail) => {
      const bLabel = getBasketLabel(detail.basketId);
      if (isAllSubjectsPool(detail.allowedSubjectIds)) {
        return `Any ${bLabel} subject`;
      }
      if (detail.allowedSubjectIds.length === 0) {
        return `${bLabel} subject`;
      }
      return `${bLabel} (${formatNames(detail.allowedSubjectIds, ' / ', 3)})`;
    };

    let summaryText = '';
    if (selectedCount === 0) {
      summaryText = 'Choose 1 subject from each of the 3 Baskets';
    } else if (status === 'eligible') {
      const matchedIds = matchedDetails
        .map((d) => d.selectedSubjectId)
        .filter((id): id is string => Boolean(id));
      summaryText = `Matched via ${matchedIds
        .map((id) => subjectById.get(id)?.name ?? id)
        .join(' · ')}`;
    } else if (status === 'in-progress') {
      const needed = unselectedDetails.map(describeBasketRequirement);
      summaryText = `Needs ${needed.join(' + ')}`;
    } else if (status === 'near-match') {
      const mismatch = mismatchedDetails[0];
      const bLabel = getBasketLabel(mismatch.basketId);
      const allowedNames = isAllSubjectsPool(mismatch.allowedSubjectIds)
        ? 'any A/L subject'
        : formatNames(mismatch.allowedSubjectIds, ' or ', 3);
      summaryText = allowedNames
        ? `Swap ${bLabel} subject for ${allowedNames}`
        : `Swap ${bLabel} subject`;
    } else {
      const nonMatched = [...mismatchedDetails, ...unselectedDetails];
      summaryText = `Missing ${nonMatched.map(describeBasketRequirement).join(' + ')}`;
    }

    const matchedIds = matchedDetails
      .map((d) => d.selectedSubjectId)
      .filter((id): id is string => Boolean(id));

    return {
      pathway,
      status,
      basketDetails,
      matchedRequiredIds: matchedIds,
      missingRequiredIds: [...mismatchedDetails, ...unselectedDetails].map((d) =>
        isAllSubjectsPool(d.allowedSubjectIds)
          ? d.basketId
          : d.allowedSubjectIds[0] ?? d.basketId
      ),
      matchedElectiveIds: [],
      remainingElectivesNeeded: 0,
      totalMissingCount,
      summaryText,
    };
  }

  // --- Legacy Required + Elective Fallback (for pre-basket stored courses) ---
  const uniqueSelectedIds = Array.from(new Set(selectedSubjectIds)).slice(0, 3);
  const selectedSet = new Set(uniqueSelectedIds);
  const legacyRequired = pathway.requiredSubjectIds ?? [];
  const legacyElectives = pathway.electiveSubjectIds ?? [];
  const legacyElectivePick = pathway.electivePickCount ?? 0;
  const requiredSet = new Set(legacyRequired);

  const matchedRequiredIds = legacyRequired.filter((id) => selectedSet.has(id));
  const missingRequiredIds = legacyRequired.filter((id) => !selectedSet.has(id));

  let matchedElectiveIds: string[] = [];
  if (legacyElectivePick > 0) {
    if (legacyElectives.length === 0) {
      matchedElectiveIds = uniqueSelectedIds.filter((id) => !requiredSet.has(id));
    } else {
      matchedElectiveIds = legacyElectives.filter(
        (id) => !requiredSet.has(id) && selectedSet.has(id)
      );
    }
  }

  const remainingElectivesNeeded = Math.max(
    0,
    legacyElectivePick - matchedElectiveIds.length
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

  const describeMissingParts = () => {
    const parts: string[] = [];
    if (missingRequiredIds.length > 0) {
      parts.push(missingRequiredIds.map((id) => subjectById.get(id)?.name ?? id).join(' · '));
    }
    if (remainingElectivesNeeded > 0) {
      if (legacyElectives.length > 0) {
        const availableElectives = legacyElectives.filter(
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
      ...matchedElectiveIds.slice(0, legacyElectivePick),
    ];
    summaryText =
      usedIds.length > 0
        ? `Matched via ${usedIds.map((id) => subjectById.get(id)?.name ?? id).join(' · ')}`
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
    } else if (remainingElectivesNeeded === 1 && legacyElectives.length > 0) {
      const candidates = legacyElectives
        .filter((id) => !selectedSet.has(id) && !requiredSet.has(id))
        .slice(0, 3)
        .map((id) => subjectById.get(id)?.name ?? id)
        .join(' or ');
      summaryText = candidates ? `Needs 1 elective (${candidates})` : '1 subject away';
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
    basketDetails: SUBJECT_BASKET_IDS.map((basketId) => ({
      basketId,
      selectedSubjectId: selectedByBasket[basketId],
      allowedSubjectIds: [],
      status: selectedByBasket[basketId] ? 'matched' : 'unselected',
    })),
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
  selection: SubjectSelectionInput,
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
      basket1SubjectIds: [],
      basket2SubjectIds: [],
      basket3SubjectIds: [],
    };
    return {
      course,
      university,
      status: 'ineligible',
      bestPathway: {
        pathway: fallbackPathway,
        status: 'ineligible',
        basketDetails: [],
        matchedRequiredIds: [],
        missingRequiredIds: fallbackPathway.requiredSubjectIds ?? [],
        matchedElectiveIds: [],
        remainingElectivesNeeded: fallbackPathway.electivePickCount ?? 0,
        totalMissingCount: 3,
        summaryText: allowedStreamNames
          ? `Requires ${allowedStreamNames} stream`
          : 'Requires a different A/L stream',
      },
      allMatchedPathways: [],
    };
  }

  const evaluations = course.pathways.map((pathway) =>
    evaluatePathway(pathway, selectedStreamId, selection, subjectById, streamById)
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
  if (hasBasketPools(pathway)) {
    const b1Raw = pathway.basket1SubjectIds ?? [];
    const b2Raw = pathway.basket2SubjectIds ?? [];
    const b3Raw = pathway.basket3SubjectIds ?? [];
    if (b1Raw.length === 0 || b2Raw.length === 0 || b3Raw.length === 0) {
      return [];
    }

    const hasWildcard =
      isAllSubjectsPool(b1Raw) || isAllSubjectsPool(b2Raw) || isAllSubjectsPool(b3Raw);
    const allCatalogIds = Array.from(subjectById.keys());
    const b1 = isAllSubjectsPool(b1Raw) ? allCatalogIds : b1Raw;
    const b2 = isAllSubjectsPool(b2Raw) ? allCatalogIds : b2Raw;
    const b3 = isAllSubjectsPool(b3Raw) ? allCatalogIds : b3Raw;

    const results: string[] = [];
    const seen = new Set<string>();
    for (const id1 of b1) {
      for (const id2 of b2) {
        if (id2 === id1) continue;
        for (const id3 of b3) {
          if (id3 === id1 || id3 === id2) continue;
          const key = [id1, id2, id3].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          const names = [id1, id2, id3].map((id) => subjectById.get(id)?.name ?? id);
          results.push(names.join(' + '));
          if (results.length >= maxSamples) return results;
        }
      }
    }
    if (results.length === 0 && hasWildcard) {
      const describePool = (raw: string[]) => {
        if (isAllSubjectsPool(raw)) return 'Any A/L Subject';
        return raw
          .slice(0, 2)
          .map((id) => subjectById.get(id)?.name ?? id)
          .join(' / ');
      };
      return [`${describePool(b1Raw)} + ${describePool(b2Raw)} + ${describePool(b3Raw)}`];
    }
    return results;
  }

  // Legacy fallback
  const reqIds = pathway.requiredSubjectIds ?? [];
  const reqNames = reqIds.map((id) => subjectById.get(id)?.name ?? id);
  const pickCount = pathway.electivePickCount ?? 0;
  if (pickCount === 0) {
    return reqNames.length > 0 ? [reqNames.join(' + ')] : [];
  }

  const electivePool = (pathway.electiveSubjectIds ?? []).filter(
    (id) => !reqIds.includes(id)
  );

  if (electivePool.length === 0) {
    return [
      `${reqNames.length > 0 ? reqNames.join(' + ') + ' + ' : ''}Any ${pickCount} subject${
        pickCount > 1 ? 's' : ''
      }`,
    ];
  }

  const results: string[] = [];

  function pickCombos(startIdx: number, chosen: string[]) {
    if (results.length >= maxSamples) return;
    if (chosen.length === pickCount) {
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
