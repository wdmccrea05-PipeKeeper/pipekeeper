import { describe, it, expect } from 'vitest';
import { answerNamedWinePairing, generatePairingRecommendations } from '@/lib/curator/pairingEngine';

function baseContext(overrides = {}) {
  const mergedActiveModules = {
    pipekeeper: true,
    whiskeykeeper: true,
    winekeeper: true,
    cigarkeeper: true,
    ...(overrides.activeModules || {}),
  };

  return {
    activeModules: mergedActiveModules,
    pipes: [{ id: 'p1', name: 'Pipe One', rating: 4 }],
    blends: [{ id: 't1', name: 'Blend One', blend_type: 'English', rating: 4 }],
    bottles: [{ id: 'w1', name: 'Whiskey One', type: 'Islay', quantity: 1, rating: 4 }],
    wines: [{ id: 'v1', name: 'Wine One', style: 'red', quantity: 1, rating: 4 }],
    cigars: [{ id: 'c1', name: 'Cigar One', singles_equivalent: 3, rating: 4 }],
    smokingLogs: [],
    tastingLogs: [],
    cigarSessions: [],
    ...overrides,
    activeModules: mergedActiveModules,
  };
}

describe('generatePairingRecommendations', () => {
  it('builds whiskey + cigar recommendations when whiskey and cigar data are available', () => {
    const pairings = generatePairingRecommendations(
      baseContext({ activeModules: { pipekeeper: false, winekeeper: false } })
    );

    const whiskeyCigar = pairings.filter((p) => p.pairingFamily === 'whiskey_cigar');
    expect(whiskeyCigar.length).toBeGreaterThan(0);
    whiskeyCigar.forEach((pairing) => {
      expect(pairing.smokingSessionType).toBe('cigar');
      expect(pairing.liquidType).toBe('whiskey');
      expect(pairing.cigar?.id).toBe('c1');
      expect(pairing.bottle?.id).toBe('w1');
    });
  });

  it('always chooses pipe + tobacco + liquid together for pipe session families', () => {
    const pairings = generatePairingRecommendations(
      baseContext({ activeModules: { winekeeper: false, cigarkeeper: false } })
    );

    const whiskeyPipe = pairings.filter((p) => p.pairingFamily === 'whiskey_pipe_session');
    expect(whiskeyPipe.length).toBeGreaterThan(0);
    whiskeyPipe.forEach((pairing) => {
      expect(pairing.smokingSessionType).toBe('pipe_session');
      expect(pairing.pipe?.id).toBeTruthy();
      expect(pairing.blend?.id).toBeTruthy();
      expect(pairing.bottle?.id).toBeTruthy();
      expect(pairing.blendBridge?.id).toBeTruthy();
    });
  });

  it('supports wine + cigar and wine + pipe session families when wine module is enabled', () => {
    const pairings = generatePairingRecommendations(baseContext());

    const families = new Set(pairings.map((p) => p.pairingFamily));
    expect(families.has('wine_cigar')).toBe(true);
    expect(families.has('wine_pipe_session')).toBe(true);

    pairings
      .filter((p) => p.liquidType === 'wine')
      .forEach((pairing) => {
        expect(pairing.wine?.recordType).toBe('wine');
        expect(pairing.rightItem?.recordType).toBe('wine');
      });
  });

  it('respects ai_excluded, not_for_me, and zero inventory constraints', () => {
    const pairings = generatePairingRecommendations(
      baseContext({
        bottles: [
          { id: 'w0', name: 'Excluded Whiskey', ai_excluded: true, quantity: 1 },
          { id: 'w2', name: 'Out Whiskey', quantity: 0 },
          { id: 'w3', name: 'Eligible Whiskey', quantity: 1 },
        ],
        cigars: [
          { id: 'c0', name: 'Not For Me', not_for_me: true, singles_equivalent: 4 },
          { id: 'c2', name: 'Out Cigar', singles_equivalent: 0 },
          { id: 'c3', name: 'Eligible Cigar', singles_equivalent: 2 },
        ],
        activeModules: { pipekeeper: false, winekeeper: false },
      })
    );

    const whiskeyCigar = pairings.filter((p) => p.pairingFamily === 'whiskey_cigar');
    expect(whiskeyCigar.length).toBeGreaterThan(0);
    whiskeyCigar.forEach((pairing) => {
      expect(pairing.cigar?.id).toBe('c3');
      expect(pairing.bottle?.id).toBe('w3');
    });
  });

  it('does not generate unsupported or arbitrary pairing family combinations', () => {
    const allowed = new Set([
      'whiskey_cigar',
      'whiskey_pipe_session',
      'wine_cigar',
      'wine_pipe_session',
    ]);

    const pairings = generatePairingRecommendations(baseContext());
    pairings.forEach((pairing) => {
      expect(allowed.has(pairing.pairingFamily)).toBe(true);
    });
  });

  it('hides families when required modules are disabled even if data exists', () => {
    const pairings = generatePairingRecommendations(
      baseContext({
        activeModules: {
          pipekeeper: true,
          whiskeykeeper: true,
          winekeeper: false,
          cigarkeeper: false,
        },
      })
    );

    expect(pairings.every((p) => p.pairingFamily === 'whiskey_pipe_session')).toBe(true);
  });

  it('prioritizes body/strength-aligned whiskey+cigar options for best-match overlay', () => {
    const pairings = generatePairingRecommendations(
      baseContext({
        activeModules: { pipekeeper: false, winekeeper: false },
        cigars: [
          { id: 'c_mild', name: 'Mild Cigar', strength: 'Mild', singles_equivalent: 3, rating: 2 },
          { id: 'c_full', name: 'Full Cigar', strength: 'Full', singles_equivalent: 3, rating: 5 },
        ],
        bottles: [
          { id: 'w_light', name: 'Light Whiskey', abv: 40, quantity: 1, rating: 2 },
          { id: 'w_full', name: 'Full Whiskey', abv: 58, quantity: 1, rating: 5 },
        ],
      })
    );

    const bestMatch = pairings.find((p) => p.pairingFamily === 'whiskey_cigar' && p.overlay === 'best_match');
    expect(bestMatch?.cigar?.id).toBe('c_full');
    expect(bestMatch?.bottle?.id).toBe('w_full');
  });
});

it('answers the named wine pairing with the requested pipe and blend and an available cellar wine', () => {
  const prompt = 'Suggest a wine pairing with Cowboy Coffee and Boswell Jumbo';
  const context = baseContext({
    pipes: [{ id: 'jumbo', name: 'Boswell Jumbo' }],
    blends: [{ id: 'coffee', name: 'Cowboy Coffee' }],
    wines: [{ id: 'empty', name: 'Empty Red', quantity: 0 }, { id: 'malbec', name: 'Antigal Uno Malbec', quantity: 2 }],
  });
  expect(answerNamedWinePairing(prompt, context)).toContain('Antigal Uno Malbec with Cowboy Coffee in Boswell Jumbo');
  expect(answerNamedWinePairing(prompt, { ...context, pipes: [] })).toBeNull();
});
