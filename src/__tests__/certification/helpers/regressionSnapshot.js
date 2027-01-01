import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { scorePipeBlendDiagnostic, rankPipesForBlend, COMPONENT_WEIGHTS } from '@/components/utils/pairingScoreCanonical';
import { CERTIFICATION_BLENDS } from '../fixtures/tobaccoDataset';
import { CERTIFICATION_PIPES } from '../fixtures/pipeDataset';
import { USER_PROFILES } from '../fixtures/userProfiles';
import { SCORER_VERSION, TAXONOMY_VERSION, NORMALIZATION_VERSION } from './reportBuilder';
const pipes = CERTIFICATION_PIPES.filter(p => !p.bowl_variants);
const blends = CERTIFICATION_BLENDS;
const profile = USER_PROFILES.empty;

export function readPinnedSnapshot() {
  const snapshot = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'docs/certification/regression-snapshot.json'), 'utf8'));
  if (!Object.keys(snapshot.scores || {}).length || !Object.keys(snapshot.rankings || {}).length || !Object.keys(snapshot.componentWeights || {}).length) {
    throw new Error('Pinned certification snapshot is incomplete');
  }
  return snapshot;
}

export function buildCurrentSnapshot() {
  const scores = {};
  for (const blend of blends.slice(0, 6)) {
    scores[blend._archetype] = {};
    for (const pipe of pipes.slice(0, 4)) {
      const result = scorePipeBlendDiagnostic(pipe, blend, profile);
      scores[blend._archetype][pipe._archetype] = {
        finalScore: result.finalScore,
        technicalScore: result.technicalScore,
        confidence: result.confidence,
        components: Object.fromEntries(
          Object.entries(result.components).map(([k, v]) => [k, v.score])
        ),
      };
    }
  }

  const rankings = {};
  for (const blend of blends.slice(0, 4)) {
    const ranked = rankPipesForBlend(pipes, blend, profile, { limit: pipes.length });
    rankings[blend._archetype] = ranked.map((r) => r.pipe_id);
  }

  return {
    capturedAt: new Date().toISOString(),
    scorerVersion: SCORER_VERSION,
    taxonomyVersion: TAXONOMY_VERSION,
    normalizationVersion: NORMALIZATION_VERSION,
    componentWeights: { ...COMPONENT_WEIGHTS },
    scores,
    rankings,
  };
}

// Never silently accept missing or newly added fixtures, or alter the reviewed reference.
export function compareSnapshots(previous, current) {
  const differences = [];
  const sameKeys = (a, b, label) => {
    const left = Object.keys(a || {}).sort();
    const right = Object.keys(b || {}).sort();
    if (JSON.stringify(left) !== JSON.stringify(right)) differences.push(label + ': fixture keys changed');
  };
  sameKeys(previous.scores, current.scores, 'Scores');
  sameKeys(previous.rankings, current.rankings, 'Rankings');
  sameKeys(previous.componentWeights, current.componentWeights, 'Weights');
  for (const [key, value] of Object.entries(previous.componentWeights)) {
    if (current.componentWeights[key] !== value) differences.push('Weight changed: ' + key);
  }
  for (const [blend, scores] of Object.entries(previous.scores)) {
    sameKeys(scores, current.scores[blend], blend);
    for (const [pipe, prev] of Object.entries(scores)) {
      const curr = current.scores[blend]?.[pipe];
      const label = blend + ' × ' + pipe;
      if (!curr) { differences.push(label + ': missing'); continue; }
      for (const field of ['finalScore', 'technicalScore', 'confidence']) {
        const tolerance = field === 'confidence' ? 0.000001 : 0.100000001;
        if (!Number.isFinite(curr[field]) || !Number.isFinite(prev[field]) || Math.abs(curr[field] - prev[field]) > tolerance) {
          differences.push(label + ': ' + field + ' changed (' + prev[field] + ' → ' + curr[field] + ')');
        }
      }
      sameKeys(prev.components, curr.components, label + ' components');
      for (const [component, score] of Object.entries(prev.components || {})) {
        if (curr.components?.[component] !== score) differences.push(label + ': component changed: ' + component);
      }
    }
  }
  for (const [blend, ranking] of Object.entries(previous.rankings)) {
    if (JSON.stringify(current.rankings[blend]?.slice(0, 3)) !== JSON.stringify(ranking.slice(0, 3))) {
      differences.push(blend + ': top-three ranking changed');
    }
  }
  return differences;
}

// Optional diagnostic output, deliberately separate from reviewed repository fixtures.
export function writeCandidate(filename, content) {
  const output = process.env.CERTIFICATION_OUTPUT_DIR;
  if (!output) return;
  const destination = path.resolve(output);
  const pinned = path.resolve(process.cwd(), 'docs/certification');
  if (destination === pinned || destination.startsWith(pinned + path.sep)) throw new Error('Candidate output cannot target the reviewed certification directory');
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, filename), content);
}