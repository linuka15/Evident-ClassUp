import {
  ALSubject,
  BasketMatchDetail,
  CourseMatchResult,
  DegreeCourse,
  EligibilityPathway,
  EligibilityStatus,
  ExclusionConflict,
  getBasketLabel,
  inferDefaultBasket,
  isAllSubjectsPool,
  normalizeSubjectBaskets,
  PathwayEvaluation,
  SUBJECT_BASKET_IDS,
  SubjectBasketId,
  SubjectExclusionGroup,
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

export function buildSubjectConflictMap(
  subjectsOrMap?: Map<string, ALSubject> | readonly ALSubject[]
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  if (!subjectsOrMap) return map;
  const iterable =
    subjectsOrMap instanceof Map ? subjectsOrMap.values() : subjectsOrMap;

  const link = (a: string, b: string) => {
    let set = map.get(a);
    if (!set) {
      set = new Set<string>();
      map.set(a, set);
    }
    set.add(b);
  };

  for (const sub of iterable) {
    for (const otherId of sub.cannotCombineWithIds ?? []) {
      if (otherId && otherId !== sub.id) {
        link(sub.id, otherId);
        link(otherId, sub.id);
      }
    }
  }
  return map;
}

export function getSymmetricSubjectConflictIds(
  subjectId: string,
  conflictMap: Map<string, Set<string>>
): string[] {
  return Array.from(conflictMap.get(subjectId) ?? []);
}

export function resolveCandidateTargetBasket(
  subject: ALSubject,
  selectedByBasket: Record<SubjectBasketId, string | null>,
  activeBasketTab: SubjectBasketId | 'all'
): SubjectBasketId {
  const currentBasketForSubject = SUBJECT_BASKET_IDS.find(
    (bId) => selectedByBasket[bId] === subject.id
  );
  if (activeBasketTab !== 'all' && subject.baskets.includes(activeBasketTab)) {
    return activeBasketTab;
  }
  return (
    currentBasketForSubject ??
    subject.baskets.find((bId) => !selectedByBasket[bId]) ??
    subject.baskets[0] ??
    'basket-1'
  );
}

export function getCandidateSelectionConflicts(
  subject: ALSubject,
  selectedByBasket: Record<SubjectBasketId, string | null>,
  activeBasketTab: SubjectBasketId | 'all',
  subjectConflictMap: Map<string, Set<string>>,
  subjectById: Map<string, ALSubject>
): ALSubject[] {
  const currentBasketForSubject = SUBJECT_BASKET_IDS.find(
    (bId) => selectedByBasket[bId] === subject.id
  );
  if (currentBasketForSubject) {
    return [];
  }

  const conflictIds = subjectConflictMap.get(subject.id);
  if (!conflictIds || conflictIds.size === 0) return [];

  let slotToSkip: SubjectBasketId | null = null;
  if (activeBasketTab !== 'all' && subject.baskets.includes(activeBasketTab)) {
    slotToSkip = activeBasketTab;
  } else {
    slotToSkip = subject.baskets.find((bId) => !selectedByBasket[bId]) ?? null;
  }

  const conflicts: ALSubject[] = [];
  for (const bId of SUBJECT_BASKET_IDS) {
    if (slotToSkip && bId === slotToSkip) continue;
    const otherId = selectedByBasket[bId];
    if (otherId && conflictIds.has(otherId)) {
      const otherSub = subjectById.get(otherId);
      if (otherSub) conflicts.push(otherSub);
    }
  }
  return conflicts;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function findExclusionConflicts(
  selectedSubjectIds: readonly string[],
  excludedSubjectGroups?: readonly SubjectExclusionGroup[],
  subjectById?: Map<string, ALSubject>
): ExclusionConflict[] {
  const uniqueSelected = Array.from(new Set(selectedSubjectIds.filter(Boolean)));
  if (uniqueSelected.length < 2) return [];
  const selectedSet = new Set(uniqueSelected);
  const conflicts: ExclusionConflict[] = [];
  const coveredPairs = new Set<string>();

  if (excludedSubjectGroups && excludedSubjectGroups.length > 0) {
    for (const group of excludedSubjectGroups) {
      const seen = new Set<string>();
      const matched: string[] = [];
      for (const id of group.subjectIds) {
        if (selectedSet.has(id) && !seen.has(id)) {
          seen.add(id);
          matched.push(id);
        }
      }
      if (matched.length >= 2) {
        conflicts.push({
          groupLabel: group.label,
          conflictingSubjectIds: matched,
        });
        for (let i = 0; i < matched.length; i++) {
          for (let j = i + 1; j < matched.length; j++) {
            coveredPairs.add(pairKey(matched[i], matched[j]));
          }
        }
      }
    }
  }

  if (subjectById && subjectById.size > 0) {
    for (let i = 0; i < uniqueSelected.length; i++) {
      const idA = uniqueSelected[i];
      const subA = subjectById.get(idA);
      for (let j = i + 1; j < uniqueSelected.length; j++) {
        const idB = uniqueSelected[j];
        const subB = subjectById.get(idB);
        const conflictsSymmetrically =
          Boolean(subA?.cannotCombineWithIds?.includes(idB)) ||
          Boolean(subB?.cannotCombineWithIds?.includes(idA));
        if (!conflictsSymmetrically) continue;
        const key = pairKey(idA, idB);
        if (coveredPairs.has(key)) continue;
        coveredPairs.add(key);
        conflicts.push({
          groupLabel: 'Subject Combination Rule',
          conflictingSubjectIds: [idA, idB],
        });
      }
    }
  }

  return conflicts;
}

function countConflictReplacements(conflicts: readonly ExclusionConflict[]): number {
  let extra = 0;
  for (const c of conflicts) {
    extra += Math.max(1, c.conflictingSubjectIds.length - 1);
  }
  return extra;
}

function formatConflictSummary(
  conflicts: readonly ExclusionConflict[],
  subjectById: Map<string, ALSubject>
): string {
  const parts = conflicts.map((c) => {
    const names = c.conflictingSubjectIds.map((id) => subjectById.get(id)?.name ?? id);
    if (names.length <= 1) return names[0] ?? c.groupLabel;
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
  });
  return `Cannot combine ${parts.join('; ')} together`;
}

function coversAllThreeBaskets(m1: number, m2: number, m3: number): boolean {
  return (
    ((m1 & 1) !== 0 && (m2 & 2) !== 0 && (m3 & 4) !== 0) ||
    ((m1 & 1) !== 0 && (m3 & 2) !== 0 && (m2 & 4) !== 0) ||
    ((m2 & 1) !== 0 && (m1 & 2) !== 0 && (m3 & 4) !== 0) ||
    ((m2 & 1) !== 0 && (m3 & 2) !== 0 && (m1 & 4) !== 0) ||
    ((m3 & 1) !== 0 && (m1 & 2) !== 0 && (m2 & 4) !== 0) ||
    ((m3 & 1) !== 0 && (m2 & 2) !== 0 && (m1 & 4) !== 0)
  );
}

function countVennTriples(
  poolA: string[],
  poolB: string[],
  poolC: string[],
  outsideC = 0
): number {
  const maskById = new Map<string, number>();
  for (const id of poolA) {
    maskById.set(id, (maskById.get(id) ?? 0) | 1);
  }
  for (const id of poolB) {
    maskById.set(id, (maskById.get(id) ?? 0) | 2);
  }
  for (const id of poolC) {
    maskById.set(id, (maskById.get(id) ?? 0) | 4);
  }

  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const mask of maskById.values()) {
    counts[mask] += 1;
  }
  if (outsideC > 0) {
    counts[4] += outsideC;
  }

  let total = 0;
  for (let m1 = 1; m1 <= 7; m1++) {
    const c1 = counts[m1];
    if (c1 === 0) continue;
    for (let m2 = m1; m2 <= 7; m2++) {
      const c2 = counts[m2];
      if (c2 === 0) continue;
      for (let m3 = m2; m3 <= 7; m3++) {
        const c3 = counts[m3];
        if (c3 === 0 || !coversAllThreeBaskets(m1, m2, m3)) continue;
        if (m1 === m2 && m2 === m3) {
          total += (c1 * (c1 - 1) * (c1 - 2)) / 6;
        } else if (m1 === m2) {
          total += ((c1 * (c1 - 1)) / 2) * c3;
        } else if (m2 === m3) {
          total += c1 * ((c2 * (c2 - 1)) / 2);
        } else {
          total += c1 * c2 * c3;
        }
      }
    }
  }
  return total;
}

function countBaseBasketCombinations(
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
    return countVennTriples(b1, b2, b3);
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
  return countVennTriples(poolA, poolB, Array.from(abUnion), outsideCount);
}

export function countTotalBasketCombinations(
  pathway: EligibilityPathway,
  allSubjectIds?: string[],
  excludedSubjectGroups?: readonly SubjectExclusionGroup[],
  subjectById?: Map<string, ALSubject>
): number {
  const totalAll = countBaseBasketCombinations(pathway, allSubjectIds);
  if (totalAll === 0) return 0;

  const conflictMap = buildSubjectConflictMap(subjectById);
  const hasGroupExclusions = Boolean(
    excludedSubjectGroups && excludedSubjectGroups.length > 0
  );
  if (!hasGroupExclusions && conflictMap.size === 0) {
    return totalAll;
  }

  const b1 = pathway.basket1SubjectIds ?? [];
  const b2 = pathway.basket2SubjectIds ?? [];
  const b3 = pathway.basket3SubjectIds ?? [];
  const all1 = isAllSubjectsPool(b1);
  const all2 = isAllSubjectsPool(b2);
  const all3 = isAllSubjectsPool(b3);

  const maskById = new Map<string, number>();
  if (!all1 && !all2 && !all3) {
    for (const id of b1) maskById.set(id, (maskById.get(id) ?? 0) | 1);
    for (const id of b2) maskById.set(id, (maskById.get(id) ?? 0) | 2);
    for (const id of b3) maskById.set(id, (maskById.get(id) ?? 0) | 4);
  } else {
    const universe = new Set<string>(allSubjectIds ?? []);
    if (!all1) for (const id of b1) universe.add(id);
    if (!all2) for (const id of b2) universe.add(id);
    if (!all3) for (const id of b3) universe.add(id);

    const set1 = all1 ? universe : new Set(b1);
    const set2 = all2 ? universe : new Set(b2);
    const set3 = all3 ? universe : new Set(b3);
    for (const id of universe) {
      let m = 0;
      if (set1.has(id)) m |= 1;
      if (set2.has(id)) m |= 2;
      if (set3.has(id)) m |= 4;
      if (m > 0) maskById.set(id, m);
    }
  }

  const constrainedIndexById = new Map<string, number>();
  const constrainedMasks: number[] = [];
  const forbiddenNeighbors: Set<number>[] = [];
  const pairSet = new Set<string>();
  const pairList: [number, number][] = [];

  const getConstrainedIndex = (id: string): number => {
    const existing = constrainedIndexById.get(id);
    if (existing !== undefined) return existing;
    const idx = constrainedMasks.length;
    constrainedIndexById.set(id, idx);
    constrainedMasks.push(maskById.get(id) ?? 0);
    forbiddenNeighbors.push(new Set<number>());
    return idx;
  };

  const addForbiddenPair = (idA: string, idB: string) => {
    const a = getConstrainedIndex(idA);
    const b = getConstrainedIndex(idB);
    if (a === b) return;
    const u = a < b ? a : b;
    const v = a < b ? b : a;
    const key = `${u}:${v}`;
    if (!pairSet.has(key)) {
      pairSet.add(key);
      pairList.push([u, v]);
      forbiddenNeighbors[u].add(v);
      forbiddenNeighbors[v].add(u);
    }
  };

  for (const group of excludedSubjectGroups ?? []) {
    const activeIds = Array.from(
      new Set(group.subjectIds.filter((id) => (maskById.get(id) ?? 0) > 0))
    );
    if (activeIds.length < 2) continue;

    for (let i = 0; i < activeIds.length; i++) {
      for (let j = i + 1; j < activeIds.length; j++) {
        addForbiddenPair(activeIds[i], activeIds[j]);
      }
    }
  }

  for (const [idA, conflicts] of conflictMap.entries()) {
    if ((maskById.get(idA) ?? 0) === 0) continue;
    for (const idB of conflicts) {
      if (idA < idB && (maskById.get(idB) ?? 0) > 0) {
        addForbiddenPair(idA, idB);
      }
    }
  }

  if (pairList.length === 0) return totalAll;

  const freeCountsByMask = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const [id, mask] of maskById.entries()) {
    if (mask > 0 && !constrainedIndexById.has(id)) {
      freeCountsByMask[mask] += 1;
    }
  }

  let invalidCount = 0;
  const mCount = constrainedMasks.length;

  for (const [u, v] of pairList) {
    const mu = constrainedMasks[u];
    const mv = constrainedMasks[v];

    for (let mw = 1; mw <= 7; mw++) {
      const cnt = freeCountsByMask[mw];
      if (cnt > 0 && coversAllThreeBaskets(mu, mv, mw)) {
        invalidCount += cnt;
      }
    }

    for (let w = 0; w < mCount; w++) {
      if (w === u || w === v) continue;
      if (!coversAllThreeBaskets(mu, mv, constrainedMasks[w])) continue;
      if (w < u) {
        const wNeighbors = forbiddenNeighbors[w];
        if (wNeighbors.has(u) || wNeighbors.has(v)) continue;
      } else if (w < v) {
        if (forbiddenNeighbors[u].has(w)) continue;
      }
      invalidCount += 1;
    }
  }

  return Math.max(0, totalAll - invalidCount);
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
  streamById?: Map<string, string>,
  excludedSubjectGroups?: readonly SubjectExclusionGroup[]
): PathwayEvaluation {
  const streamAllowed =
    selectedStreamId === 'all' ||
    pathway.streamIds.length === 0 ||
    pathway.streamIds.includes(selectedStreamId);

  const selectedByBasket = groupSelectedByBasket(selection, subjectById);
  const selectedSubjectIds = extractSelectedSubjectIds(selection);
  const exclusionConflicts = findExclusionConflicts(
    selectedSubjectIds,
    excludedSubjectGroups,
    subjectById
  );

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
      ...(exclusionConflicts.length > 0 ? { exclusionConflicts } : {}),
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

  const conflictExtraCount = countConflictReplacements(exclusionConflicts);

  // --- 3-Basket Evaluation Mode ---
  if (hasBasketPools(pathway)) {
    const basketDetails = evaluateBasketAssignment(selectedByBasket, pathway, subjectById);

    const matchedDetails = basketDetails.filter((d) => d.status === 'matched');
    const unselectedDetails = basketDetails.filter((d) => d.status === 'unselected');
    const mismatchedDetails = basketDetails.filter((d) => d.status === 'mismatched');

    const selectedCount = 3 - unselectedDetails.length;
    const totalMissingCount =
      unselectedDetails.length + mismatchedDetails.length + conflictExtraCount;

    let status: EligibilityStatus = 'ineligible';
    if (selectedCount === 0) {
      status = 'in-progress';
    } else if (totalMissingCount === 0) {
      status = 'eligible';
    } else if (selectedCount < 3) {
      const issueCount = mismatchedDetails.length + conflictExtraCount;
      if (issueCount === 0) {
        status = 'in-progress';
      } else if (issueCount === 1) {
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
    } else if (exclusionConflicts.length > 0) {
      const conflictText = formatConflictSummary(exclusionConflicts, subjectById);
      const nonMatched = [...mismatchedDetails, ...unselectedDetails];
      if (nonMatched.length === 0) {
        summaryText =
          status === 'near-match' ? `${conflictText} (swap 1)` : conflictText;
      } else {
        summaryText = `${conflictText} · ${nonMatched
          .map(describeBasketRequirement)
          .join(' + ')}`;
      }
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
      ...(exclusionConflicts.length > 0 ? { exclusionConflicts } : {}),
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
  const baseMissingCount = missingRequiredIds.length + remainingElectivesNeeded;
  const totalMissingCount = baseMissingCount + conflictExtraCount;

  const remainingSlots = Math.max(0, 3 - uniqueSelectedIds.length);
  let status: EligibilityStatus = 'ineligible';

  if (uniqueSelectedIds.length === 0) {
    status = 'in-progress';
  } else if (totalMissingCount === 0) {
    status = 'eligible';
  } else if (uniqueSelectedIds.length < 3) {
    if (conflictExtraCount === 0 && baseMissingCount <= remainingSlots) {
      status = 'in-progress';
    } else if (baseMissingCount <= remainingSlots && conflictExtraCount === 1) {
      status = 'near-match';
    } else if (conflictExtraCount === 0 && baseMissingCount === remainingSlots + 1) {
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
  if (exclusionConflicts.length > 0) {
    const conflictText = formatConflictSummary(exclusionConflicts, subjectById);
    const missingParts = describeMissingParts();
    summaryText =
      missingParts.length > 0
        ? `${conflictText} · ${missingParts.join(' + ')}`
        : status === 'near-match'
        ? `${conflictText} (swap 1)`
        : conflictText;
  } else if (status === 'eligible') {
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
    ...(exclusionConflicts.length > 0 ? { exclusionConflicts } : {}),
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
    evaluatePathway(
      pathway,
      selectedStreamId,
      selection,
      subjectById,
      streamById,
      course.excludedSubjectGroups
    )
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
  maxSamples = 8,
  excludedSubjectGroups?: readonly SubjectExclusionGroup[]
): string[] {
  const hasGroupExclusions = Boolean(excludedSubjectGroups && excludedSubjectGroups.length > 0);
  const hasSubjectConflicts = Array.from(subjectById.values()).some(
    (s) => (s.cannotCombineWithIds?.length ?? 0) > 0
  );
  const hasAnyConflicts = hasGroupExclusions || hasSubjectConflicts;
  const isExcludedTriple = (ids: string[]) =>
    hasAnyConflicts &&
    findExclusionConflicts(ids, excludedSubjectGroups, subjectById).length > 0;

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
          if (isExcludedTriple([id1, id2, id3])) continue;
          const key = [id1, id2, id3].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          const names = [id1, id2, id3].map((id) => subjectById.get(id)?.name ?? id);
          results.push(names.join(' + '));
          if (results.length >= maxSamples) return results;
        }
      }
    }
    if (results.length === 0 && hasWildcard && !hasAnyConflicts) {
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
  if (isExcludedTriple(reqIds)) return [];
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
      if (isExcludedTriple([...reqIds, ...chosen])) return;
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

export interface CourseCloneDraft {
  name: string;
  courseCode: string;
  universityId: string;
  facultyName: string;
  allowedStreamIds: string[];
  pathways: EligibilityPathway[];
  excludedSubjectGroups: SubjectExclusionGroup[];
  durationYears: string;
  medium: string;
  overview: string;
  isPublished: boolean;
}

export function buildCourseCloneDraft(
  source: DegreeCourse,
  universities: University[],
  existingCourses: DegreeCourse[],
  subjectById: Map<string, ALSubject>
): CourseCloneDraft {
  const normalizedTargetName = source.name.trim().toLowerCase();
  const usedUniversityIds = new Set(
    existingCourses
      .filter((c) => c.name.trim().toLowerCase() === normalizedTargetName)
      .map((c) => c.universityId)
  );
  const nextUniversity =
    universities.find((u) => !usedUniversityIds.has(u.id))?.id ?? source.universityId;

  const pathways: EligibilityPathway[] =
    source.pathways.length > 0
      ? source.pathways.map((p) => {
          const hydrated = hydratePathwayToBaskets(p, subjectById);
          return {
            label: hydrated.label,
            streamIds: [...hydrated.streamIds],
            basket1SubjectIds: [...(hydrated.basket1SubjectIds ?? [])],
            basket2SubjectIds: [...(hydrated.basket2SubjectIds ?? [])],
            basket3SubjectIds: [...(hydrated.basket3SubjectIds ?? [])],
          };
        })
      : [
          {
            label: 'Primary 3-Basket Pathway',
            streamIds: [],
            basket1SubjectIds: [],
            basket2SubjectIds: [],
            basket3SubjectIds: [],
          },
        ];

  const excludedSubjectGroups: SubjectExclusionGroup[] = (
    source.excludedSubjectGroups ?? []
  ).map((g) => ({
    label: g.label,
    subjectIds: [...g.subjectIds],
  }));

  return {
    name: source.name,
    courseCode: '',
    universityId: nextUniversity,
    facultyName: source.facultyName ?? '',
    allowedStreamIds: [...source.allowedStreamIds],
    pathways,
    excludedSubjectGroups,
    durationYears: source.durationYears ? String(source.durationYears) : '',
    medium: source.medium ?? 'English',
    overview: source.overview ?? '',
    isPublished: source.isPublished,
  };
}

export function slugifyId(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 60) || `item-${Date.now()}`;
}
