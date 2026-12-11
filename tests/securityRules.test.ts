import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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
    assert.match(rules, /isValidIdList30NonEmpty\(p\.basket1SubjectIds\)/);
    assert.match(rules, /isValidIdList30NonEmpty\(p\.basket2SubjectIds\)/);
    assert.match(rules, /isValidIdList30NonEmpty\(p\.basket3SubjectIds\)/);
  });

  it('validates all 8 pathways in isValidPathwayList, not only index 0', () => {
    for (let i = 0; i < 8; i++) {
      assert.ok(
        rules.includes(`isValidPathway(pathways[${i}])`),
        `Expected pathways[${i}] to be validated in firestore.rules`
      );
    }
  });

  it('validates every item in bounded string lists (3, 10, 20, 25, and 30 items)', () => {
    for (let i = 0; i < 30; i++) {
      assert.ok(rules.includes(`isValidListId(listVal[${i}])`), `Missing index ${i} in bounded ID list`);
    }
    for (let i = 0; i < 25; i++) {
      assert.ok(
        rules.includes(`isValidString(listVal[${i}], 1, 120)`),
        `Missing index ${i} in isValidFacultyList25`
      );
    }
  });

  it('restricts university website URLs to http/https schemes', () => {
    assert.match(rules, /url\.matches\('\^https\?:\/\/\.\*'\)/);
  });

  it('enforces immutable createdBy/createdAt and course-to-university referential integrity', () => {
    assert.match(rules, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
    assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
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
