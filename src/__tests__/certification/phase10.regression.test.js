/** Phase 10 — regression detection against the checked-in, reviewed reference. */
import { describe, test, expect, afterAll } from 'vitest';
import { COMPONENT_WEIGHTS } from '@/components/utils/pairingScoreCanonical';
import { buildCurrentSnapshot, compareSnapshots, readPinnedSnapshot, writeCandidate } from './helpers/regressionSnapshot';

describe('Phase 10 — Regression Detection', () => {
  const previous = readPinnedSnapshot();
  const current = buildCurrentSnapshot();
  test('canonical component weights remain documented', () => {
    expect(COMPONENT_WEIGHTS).toEqual({dedication: .30, chamberGeometry: .20, tobaccoCut: .15, blendComposition: .15, aromaticCompatibility: .10, material: .05, smokingCharacter: .05});
  });
  test('scores, component breakdown, confidence, rankings and fixture coverage match reviewed snapshot', () => {
    expect(compareSnapshots(previous, current)).toEqual([]);
  });
  test('regression comparator rejects missing records and changed evidence', () => {
    const modified = JSON.parse(JSON.stringify(previous));
    const blend = Object.keys(modified.scores)[0];
    const pipe = Object.keys(modified.scores[blend])[0];
    modified.scores[blend][pipe].confidence = -1;
    delete modified.rankings[Object.keys(modified.rankings)[0]];
    expect(compareSnapshots(previous, modified)).toEqual(expect.arrayContaining([expect.stringContaining('confidence changed'), expect.stringContaining('Rankings: fixture keys changed')]));
  });
  afterAll(() => writeCandidate('regression-snapshot-candidate.json', JSON.stringify(current, null, 2)));
});
