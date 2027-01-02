import { pipeEditionEvidence, formatProductionScarcity, formatReplacementDifficulty } from '../valuation/pipeEditionEvidence.js';
import { computePipeDifficulty } from '../valuation/replacementDifficulty.js';
import { recordLink } from './curatorActionPresenter.js';

const SCARCITY = /\b(?:production (?:classification|type|run|count)|edition (?:sizes?|numbers?|counts?)|limited[- ]editions?|limited runs?|numbered (?:editions?|production)|one[- ]of[- ]a[- ]kind|unique commissions?|standard production|replacement difficulty|scarcity|irreplaceable|replaceab(?:le|ility)|(?:easy|hard|difficult) to replace|how (?:easy|hard|difficult) [^?\n]{0,100}\breplace)\b/i;
const PIPE_SCOPE = /\b(?:pipekeeper|pipes?)\b/i;
const OTHER_SCOPE = /\b(?:whiskeykeeper|cigarkeeper|winekeeper|cigars?|wines?|whisk(?:e)?y|bottles?|tobacco blends?)\b/i;
const READ_START = /^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:what|which|identify|list|show|tell|check|review|compare|using|based on|how (?:easy|hard|difficult))\b/i;
const PROCEDURAL = /^(?:please\s+)?(?:how (?:do|can|to)|where (?:do|can|should)|(?:can|could|would) you\s+(?:please\s+)?(?:set|edit|change|update|mark|assign|record)|set|edit|change|update|mark|assign|record|delete|merge)\b/i;
const ALL_PIPES = /\b(?:which|what|all|every|each|my|our|owned|your|the)\s+(?:of\s+(?:my|the|your)\s+)?(?:test\s+)?(?:pipe records|pipes|pipe collection)\b|\bwhich\b[^?\n]{0,80}\bpipes\b/i;
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();

function namedRecords(text, pipes) {
  const q = normalize(text);
  const matches = (pipes || []).flatMap(pipe => {
    const name = normalize(pipe?.name);
    // Require the entire recorded name, not a manufacturer substring or a
    // classification term; an unresolved single-record request is not an all-records request.
    if (!name || SCARCITY.test(name) && /^(?:limited[- ]edition|standard production|one[- ]of[- ]a[- ]kind|unique commission)$/.test(name)) return [];
    const matched = [];
    for (let i = q.indexOf(name); i >= 0; i = q.indexOf(name, i + name.length)) {
      if ((i === 0 || !/[\p{L}\p{N}]/u.test(q[i - 1])) && (!q[i + name.length] || !/[\p{L}\p{N}]/u.test(q[i + name.length]))) {
        matched.push({pipe, start:i, end:i+name.length});
      }
    }
    return matched;
  });
  // If one model name is contained in another, keep only the explicitly
  // mentioned longer model at that position; separate mentions still count.
  return [...new Set(matches.filter(m => !matches.some(other =>
    (other.start <= m.start && other.end >= m.end) && (other.end-other.start > m.end-m.start)
  )).map(m => m.pipe))];
}

/** A factual scarcity question, not a usage, purchasing, report-export or mutation request. */
export function isPipeScarcityQuestion(text, pipes = []) {
  const q = String(text || '').trim();
  return SCARCITY.test(q) && READ_START.test(q) && !PROCEDURAL.test(q)
    && !/\b(?:export|download|print|insurance report|estate report)\b/i.test(q)
    && !OTHER_SCOPE.test(q)
    && (PIPE_SCOPE.test(q) || namedRecords(q, pipes).length > 0);
}

/** Canonical evidence description used both by deterministic answers and LLM context. */
export function pipeScarcityDescription(pipe) {
  const evidence = pipeEditionEvidence(pipe);
  const difficulty = computePipeDifficulty(pipe);
  const classification = formatProductionScarcity(evidence);
  const replacement = formatReplacementDifficulty(evidence, difficulty);
  const numberNote = evidence.count > 1 && !evidence.designation ? '; individual edition number not recorded' : '';
  return { classification: classification + numberNote, replacement, reason: difficulty.reason };
}

const displayName = pipe => String(pipe?.name || 'Unnamed pipe').replace(/[\r\n]/g, ' ').replace(/[\\*_[\]`]/g, '\\$&');

/** No write actions, no estimates of availability, and no substitution for an unnamed pipe. */
export function buildPipeScarcityReview(text, pipes = [], enabledModules = {}) {
  if (!enabledModules.pipekeeper) return { kind: 'message', content: 'PipeKeeper is not enabled for this account.' };
  const records = Array.isArray(pipes) ? pipes.filter(p => p?.id) : [];
  const named = namedRecords(text, records);
  const all = ALL_PIPES.test(String(text || ''));
  const selected = named.length ? named : all ? records : [];
  if (!selected.length) return { kind: 'message', content: all && !records.length
    ? 'I found no saved pipe records in this collection.'
    : 'I could not identify the pipe by its saved name. Please give its exact collection name, or ask for the scarcity of all your pipe records.' };
  const lines = selected.map(pipe => {
    const { classification, replacement, reason } = pipeScarcityDescription(pipe);
    return '- **' + displayName(pipe) + '** — ' + classification + '; replacement assessment: **' + replacement + '**. ' + reason + '.';
  });
  const recordLinks = selected.slice(0, 12).map(pipe => recordLink('Pipe', pipe.id, pipe.name)).filter(Boolean);
  return {
    kind: 'message',
    content: '### Recorded production scarcity\n\n' + lines.join('\n') + '\n\nReplacement difficulty is calculated from saved production and provenance evidence; it is not a verified market-availability or price estimate. No records were changed.',
    recordLinks,
  };
}
