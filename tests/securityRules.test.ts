import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ALL_SUBJECTS_WILDCARD, ID_PATTERN } from '../src/types/catalog.ts';

const root = path.resolve(import.meta.dirname, '..');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

describe('Firestore Security Rules & Project Audit', () => {
  it('enforces default-deny catch-all and verified admin authorization', () => {
    assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
    assert.match(rules, /function isVerifiedUser\(\) \{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
    assert.match(rules, /allow update: if false;/);
  });

  it('enforces multi-basket list (1..3 valid baskets) on subjects and all 3 baskets on pathways', () => {
    assert.match(rules, /isValidBasketList3NonEmpty\(data\.baskets\)/);
    assert.match(rules, /val in \['basket-1', 'basket-2', 'basket-3'\]/);
    assert.ok(rules.includes('isValidBasketId(listVal[0])'));
    assert.ok(rules.includes('isValidBasketId(listVal[1])'));
    assert.ok(rules.includes('isValidBasketId(listVal[2])'));
    assert.match(rules, /isValidIdList100NonEmpty\(p\.basket1SubjectIds\)/);
    assert.match(rules, /isValidIdList100NonEmpty\(p\.basket2SubjectIds\)/);
    assert.match(rules, /isValidIdList100NonEmpty\(p\.basket3SubjectIds\)/);
  });

  it('validates all 8 pathways in isValidPathwayList, not only index 0', () => {
    assert.ok(rules.includes('isValidPathway(pathways[0])'));
    for (let i = 1; i < 8; i++) {
      assert.ok(
        rules.includes(`isValidPathwayCompact(pathways[${i}])`),
        `Expected pathways[${i}] to be validated by isValidPathwayCompact in firestore.rules`
      );
    }
  });

  it('enforces bounded string lists (3, 10, 20, 25, and 100 items) with boundary element validation', () => {
    assert.match(rules, /function isValidListId\(rawId\) \{\s*let id = rawId;\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 64;/);
    for (let i = 0; i < 3; i++) {
      assert.ok(rules.includes(`isValidListId(listVal[${i}])`), `Missing index ${i} in isValidIdList3Checked`);
    }
    assert.match(rules, /isValidIdList10Checked[\s\S]*sz <= 10[\s\S]*isValidListId\(listVal\[0\]\)[\s\S]*isValidListId\(listVal\[sz - 1\]\)/);
    assert.match(rules, /isValidIdList20Checked[\s\S]*sz <= 20[\s\S]*isValidListId\(listVal\[0\]\)[\s\S]*isValidListId\(listVal\[sz - 1\]\)/);
    assert.match(rules, /isValidIdList100NonEmptyChecked[\s\S]*sz >= 1 &&[\s\S]*sz <= 100[\s\S]*isValidListId\(listVal\[0\]\)[\s\S]*isValidListId\(listVal\[sz - 1\]\)/);
    assert.match(rules, /isValidFacultyList25Checked[\s\S]*sz <= 25[\s\S]*isValidString\(listVal\[0\], 1, 120\)[\s\S]*isValidString\(listVal\[sz - 1\], 1, 120\)/);
  });

  it('permits ALL_SUBJECTS_WILDCARD inside non-empty 3-basket lists under current Firestore rules', () => {
    assert.ok(ID_PATTERN.test(ALL_SUBJECTS_WILDCARD));
    assert.ok(ALL_SUBJECTS_WILDCARD.length >= 1 && ALL_SUBJECTS_WILDCARD.length <= 64);
    assert.match(rules, /isValidIdList100NonEmptyChecked[\s\S]*sz >= 1/);
  });

  it('validates optional excludedSubjectGroups (0..12 groups, 2..20 subject IDs per group)', () => {
    assert.match(rules, /function isValidExclusionGroup\(rawG\)/);
    assert.ok(rules.includes('isValidExclusionGroup(groups[0])'));
    assert.ok(rules.includes('groups[1] is map'));
    assert.match(rules, /g\.subjectIds\.size\(\) >= 2/);
    assert.match(rules, /g\.subjectIds\.size\(\) <= 20/);
    assert.match(rules, /groups\.size\(\) <= 12/);
    assert.match(rules, /!\('excludedSubjectGroups' in data\) \|\| isValidExclusionGroupList\(data\.excludedSubjectGroups\)/);
  });

  it('restricts university website URLs to http/https schemes', () => {
    assert.match(rules, /url\.matches\('\^https\?:\/\/\.\*'\)/);
  });

  it('enforces immutable createdBy/createdAt and course-to-university referential integrity', () => {
    assert.match(rules, /inc\.createdBy == ex\.createdBy/);
    assert.match(rules, /inc\.createdAt == ex\.createdAt/);
    assert.match(
      rules,
      /exists\(\/databases\/\$\(database\)\/documents\/universities\/\$\(incoming\(\)\.universityId\)\)/
    );
  });

  it('contains zero Gemini API or GEMINI_API_KEY references in source or config', () => {
    const filesToCheck = [
      'package.json',
      '.env.example',
      'metadata.json',
      'index.html',
      'src/App.tsx',
      'src/lib/firebase.ts',
      'src/lib/eligibility.ts',
      'src/lib/catalogService.ts',
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.doesNotMatch(content, /@google\/genai|GEMINI_API_KEY|MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API/);
    }
  });
});
