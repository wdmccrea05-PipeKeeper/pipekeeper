import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { SendHorizontal, History, Plus, Square, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCigarAvailableQuantity } from '@/lib/collection/cigarSelectors.js';
import CuratorMessageContent from '@/components/curator/CuratorMessageContent.jsx';
import CuratorHistorySheet from '@/components/curator/CuratorHistorySheet.jsx';
import { base44 } from '@/api/base44Client';
import { buildSessionPlan } from '@/lib/curator/sessionPlanner.js';
import {
  buildDirectAnswer,
  structureResponse,
  buildSessionRecommendation,
  buildGapAnalysis,
  buildReassignmentCandidate,
  buildRedundancyFinding,
  noDataResponses,
} from '@/components/curator/curatorVoiceLayer';
import { classifyDiagnosticIntent, DIAGNOSTIC_INTENT } from '@/lib/curator/curatorIntentClassifier.js';
import { answerCuratorDeterministicQuery, isWinePairingRecommendation, isPipeSpecializationQuery, resolveSpecializationPipe } from '@/lib/curator/curatorDeterministicChat.js';
import { analyzeWineOptimizationIssues } from '@/lib/curator/wineOptimization.js';
import { buildWineDrinkingWindowFix } from '@/lib/curator/wineDrinkingWindowFix.js';
import CuratorActionSet from '@/components/curator/CuratorActionSet.jsx';
import { buildSpecializationReview, reviewToPromptBlock } from '@/lib/curator/specializationReview.js';
import {
  buildActionsFromProposals,
  buildDrinkingWindowActions,
  buildSpecializationActions,
  initialActionState,
} from '@/lib/curator/curatorActionPresenter.js';
import { resolveActionReference } from '@/lib/curator/curatorActionReferences.js';
import {
  detectRejection,
  extractRecommendationsFromResponse,
} from '@/lib/curator/conversationState.js';
import { classifyIntent } from '@/lib/curator/curatorChatIntent.js';
import useCuratorRecordProposals from '@/components/curator/useCuratorRecordProposals.js';
import { answerNamedWinePairing } from '@/lib/curator/pairingEngine.js';
import { routeCuratorRequest } from '@/lib/curator/curatorRequestRouter.js';
import { restoreAppGuidance } from '@/lib/curator/curatorAppGuidance.js';
import { getCanonicalUserProfile } from '@/utils/getCanonicalUserProfile';
import { withSpecializationGoal, parseSpecializationGoal } from '@/lib/collection/specializationGoals';
import { catalogPreferences } from '@/lib/collection/pipeCatalogPreferences';
import { isBlendCoverageRequest } from '@/lib/reports/blendCoverage';
import { buildReportContext, runReport } from '@/lib/reports/reportCatalog';
import { collectionClassificationScope, buildCollectionClassificationReview } from '@/lib/curator/collectionClassificationReview.js';
import { detectPurchaseBoundaryRequest } from '@/lib/curator/curatorGrounding.js';
import { loadStrategyRecords } from '@/lib/reports/strategyData.js';
import { buildGroundingBlock, buildConversationalReport } from '@/lib/curator/curatorGrounding.js';
import { describeCuratorFailure, invokeCuratorWithTimeout as invokeCuratorRequest } from '@/lib/curator/curatorInvocation.js';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CURATOR STABILITY GUARD — COMPLETE HARDENING LAYER
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PHASES IMPLEMENTED:
 * ✓ PHASE 1: Canonical stability wrapper (runCuratorIntentSafely)
 * ✓ PHASE 2: Intent-specific safe fallbacks (all handlers protected)
 * ✓ PHASE 3: Hardened biggestGap() + brittle helpers (with safe fallbacks)
 * ✓ PHASE 4: Replaced all generic fatal messages (safeCuratorFallback)
 * ✓ PHASE 5: Context integrity checks (validateCuratorContext)
 * ✓ PHASE 6: Diagnostic logging without user-facing failures
 *
 * GUARANTEES:
 * • No crash between intents
 * • No lost ability to answer mid-conversation
 * • No "Something went wrong" generic error
 * • No dead-end responses even with weak data
 * • Structured diagnostics for debuggability
 *
 * FAILURE CASE FIXED:
 * User: "what should I drink tonight?" → Works
 * User: "what is my biggest gap?" → Now returns safe fallback instead of crash
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 */

// ─── Starter prompts ───────────────────────────────────────────────────────────
const STARTER_PROMPTS_SINGLE = [
  'What should I enjoy tonight?',
  "What haven't I used recently?",
  'What should I buy or restock next?',
  'What is the biggest gap in my collection?',
  'What Virginia flakes should I try next?',
  'Best smooth morning smoke with coffee?',
];
const STARTER_PROMPTS_MULTI = [
  'What is my most redundant pipe?',
  'Which pipe should I reassign?',
  'What should I smoke tonight?',
  'Best smooth morning smoke with coffee?',
  'What is the biggest gap in my collection?',
  'Explain one good pairing from my collection.',
];

// The modules the collector actually has switched on — Curator picks context from
// these automatically, so nobody has to configure an analysis scope before asking.
const MODULE_LABELS = {
  pipekeeper: 'Pipes & tobacco',
  whiskeykeeper: 'Whiskey',
  winekeeper: 'Wine',
  cigarkeeper: 'Cigars',
};

function norm(v) { return String(v || '').trim().toLowerCase(); }
function daysSince(d) {
  if (!d) return null;
  const ts = new Date(d).getTime();
  return ts ? Math.floor((Date.now() - ts) / 86400000) : null;
}
function extractNamedEntity(text, records = []) {
  const lower = norm(text);
  return records.find((r) => {
    const n = norm(r.name || '');
    return n && lower.includes(n);
  }) || null;
}

function evaluateEvidenceStrength({ sessionCount = 0, dominantCount = 0, hasConflict = false, hasMeta = false }) {
  if (hasConflict) return { evidenceClass: 'CONFLICTING', evidenceReason: 'user-provided information contradicts stored signal', confidence: 0.1 };
  if (sessionCount === 0 && !hasMeta) return { evidenceClass: 'INSUFFICIENT', evidenceReason: 'no session history and no reliable metadata', confidence: 0.0 };
  if (sessionCount === 0) return { evidenceClass: 'WEAK', evidenceReason: 'inferred from metadata only — no session history', confidence: 0.2 };
  const ratio = sessionCount > 0 ? dominantCount / sessionCount : 0;
  if (sessionCount >= 6 && ratio >= 0.7) return { evidenceClass: 'STRONG', evidenceReason: `${sessionCount} sessions, ${Math.round(ratio * 100)}% consistent signal`, confidence: 0.9 };
  if (sessionCount >= 3 && ratio >= 0.5) return { evidenceClass: 'MODERATE', evidenceReason: `${sessionCount} sessions with a ${Math.round(ratio * 100)}% lean`, confidence: 0.6 };
  if (sessionCount >= 1) return { evidenceClass: 'WEAK', evidenceReason: `only ${sessionCount} session${sessionCount > 1 ? 's' : ''} — too sparse for a firm conclusion`, confidence: 0.2 };
  return { evidenceClass: 'INSUFFICIENT', evidenceReason: 'insufficient data', confidence: 0.0 };
}

function evidenceQualifier(evidenceClass) {
  switch (evidenceClass) {
    case 'STRONG':       return '';
    case 'MODERATE':     return 'That said, the picture here is plausible rather than definitive — ';
    case 'WEAK':         return 'The session history is still thin, so this is more of an early signal than a settled conclusion — ';
    case 'CONFLICTING':  return 'The stored data and what you know from direct experience are pointing in opposite directions — ';
    case 'INSUFFICIENT': return 'There is not enough data yet for a confident read — ';
    default: return '';
  }
}

/**
 * Classify the PRIMARY entity type the user is asking about.
 * Returns 'blend' | 'pipe' | 'bottle' | 'pairing' | 'unknown'
 * Used to validate that the answer actually addresses the question.
 */
function classifyTargetEntity(message) {
  const t = message.toLowerCase().trim();
  // Explicit tobacco/blend signals (check BEFORE generic pipe/smoke signals)
  if (/\b(tobacco|blend|tin|cellar|virginia|aromatic|english|burley|latakia|perique|flake|ribbon|mixture|what.*(smoke|enjoy|try)|which.*(smoke|blend|tobacco))\b/i.test(t)) {
    // Make sure it's not asking about a pipe specifically
    if (!/\b(which pipe|what pipe|which bowl|pipe should)\b/i.test(t)) return 'blend';
  }
  // Explicit bottle/whiskey signals
  if (/\b(bottle|whiskey|bourbon|scotch|rye|irish|dram|pour|open next|which bottle|what bottle)\b/i.test(t)) return 'bottle';
  // Explicit pipe signals
  if (/\b(which pipe|what pipe|pipe should|pipe (to use|for that)|which bowl)\b/i.test(t)) return 'pipe';
  // Pairing
  if (/\b(pair|pairing|pair with|combine|goes with)\b/i.test(t)) return 'pairing';
  // Generic session — could be anything, check context
  if (/\b(tonight|enjoy|smoke|session|use|open)\b/i.test(t)) return 'session';
  return 'unknown';
}

/**
 * Validate that an answer actually addresses the requested entity type.
 * Returns true if the answer is valid, false if it needs to be corrected.
 */
function validateAnswerEntityMatch(targetEntity, reply = '', updatedEntityContext = {}) {
  if (!targetEntity || targetEntity === 'unknown' || targetEntity === 'pairing' || targetEntity === 'session') return true;

  const replyLower = reply.toLowerCase();
  const subjectType = updatedEntityContext?.subject?.type || updatedEntityContext?.lastClaimType || '';

  if (targetEntity === 'blend') {
    // Answer must mention a blend/tobacco — not just pipe names
    const hasBlendContent = /\b(blend|tobacco|virginia|aromatic|english|burley|latakia|mixture|flake|ribbon|perique)\b/i.test(replyLower);
    const isOnlyPipes = /\b(billiard|dublin|apple|bulldog|pipe|bowl|briar|meerschaum)\b/i.test(replyLower) && !hasBlendContent;
    if (isOnlyPipes) return false;
    return true;
  }

  if (targetEntity === 'bottle') {
    const hasBottleContent = /\b(bottle|whiskey|bourbon|scotch|rye|irish|distillery|dram|single malt)\b/i.test(replyLower);
    if (!hasBottleContent && subjectType === 'pipe') return false;
    return true;
  }

  if (targetEntity === 'pipe') {
    const hasPipeContent = /\b(pipe|bowl|briar|billiard|dublin|meerschaum|shape|stem)\b/i.test(replyLower);
    return hasPipeContent;
  }

  return true;
}

// classifyIntent is imported from '@/lib/curator/curatorChatIntent.js'
// (extracted for testability — see conversationState.test.js and
// curatorChatIntent.test.js)

function evaluateOwnedBottle(bottle, bottles = [], tastingLogs = []) {
  const type = norm(bottle.type || bottle.whiskey_type || 'unknown');
  const sameType = bottles.filter((b) => b.id !== bottle.id && norm(b.type || b.whiskey_type || '').split(' ').some((w) => type.includes(w) || type.split(' ').some((tw) => tw === w)));
  const adjacent = sameType.slice(0, 3);
  const tastings = tastingLogs.filter((l) => l?.bottle_id === bottle.id || l?.bottleId === bottle.id);
  const tastingCount = tastings.length;
  const evidence = evaluateEvidenceStrength({ sessionCount: tastingCount, dominantCount: tastingCount, hasMeta: !!bottle.type });
  const overlapLevel = sameType.length >= 3 ? 'high' : sameType.length >= 1 ? 'moderate' : 'none';
  const role =
    sameType.length >= 3 ? 'overlapping — multiple similar bottles compete for the same lane' :
    sameType.length === 2 ? 'one of three in its style — moderate overlap' :
    sameType.length === 1 ? 'one of two in its lane — some overlap' :
    'sole representative of its type — no direct overlap';
  const usageState =
    tastingCount === 0 ? 'untasted — no tasting sessions logged' :
    tastingCount >= 5 ? `actively used — ${tastingCount} tasting sessions logged` :
    `lightly used — ${tastingCount} tasting session${tastingCount > 1 ? 's' : ''} logged`;
  const recommendation =
    tastingCount === 0 ? 'open it and log your first tasting — you have context for it but no session data' :
    overlapLevel === 'high' ? 'consider whether this lane needs all its occupants — this is a candidate for focused evaluation' :
    'keep it in rotation and log tasting notes to anchor its position in the collection';
  return { role, adjacentComparables: adjacent, overlapLevel, usageState, recommendation, evidence };
}

function evaluateOwnedBlend(blend, blends = [], smokingLogs = []) {
  const type = blend.blend_type || blend.blend_family || 'unknown';
  const sameType = blends.filter((b) => b.id !== blend.id && (b.blend_type || b.blend_family) === type);
  const adjacent = sameType.slice(0, 3);
  const usage = smokingLogs.filter((l) => l?.blend_id === blend.id || l?.blendId === blend.id);
  const sessionCount = usage.length;
  const lastDate = usage.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
  const lastDays = daysSince(lastDate);
  const evidence = evaluateEvidenceStrength({ sessionCount, dominantCount: sessionCount, hasMeta: !!blend.blend_type });
  const overlapLevel = sameType.length >= 3 ? 'high' : sameType.length >= 1 ? 'moderate' : 'none';
  const role =
    sameType.length >= 3 ? `one of many ${type} blends — significant overlap in this family` :
    sameType.length >= 1 ? `one of ${sameType.length + 1} in the ${type} family` :
    `the only ${type} blend in your cellar`;
  const usageState =
    sessionCount === 0 ? 'never smoked — no sessions logged' :
    (lastDays !== null && lastDays > 60) ? `stale — ${sessionCount} sessions, last smoked ${lastDays} days ago` :
    `active — ${sessionCount} sessions logged`;
  const recommendation =
    sessionCount === 0 ? 'smoke it and log the session — it needs usage data before Curator can position it accurately' :
    overlapLevel === 'high' ? 'this family has coverage — decide if this blend is earning a distinct role or is redundant' :
    'continue rotating it — its position in the family is clear';
  return { role, adjacentComparables: adjacent, overlapLevel, usageState, recommendation, evidence };
}

function evaluateOwnedPipe(pipe, pipes = [], smokingLogs = []) {
  const shape = norm(pipe.shape || 'unknown');
  const sameShape = pipes.filter((p) => p.id !== pipe.id && norm(p.shape || '') === shape);
  const adjacent = sameShape.slice(0, 3);
  const usage = smokingLogs.filter((l) => l?.pipe_id === pipe.id || l?.pipeId === pipe.id);
  const sessionCount = usage.length;
  const lastDate = usage.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
  const lastDays = daysSince(lastDate);
  const focus = pipe.focus?.[0] || pipe.specialization || null;
  const evidence = evaluateEvidenceStrength({ sessionCount, dominantCount: sessionCount, hasMeta: !!pipe.shape });
  const overlapLevel = sameShape.length >= 2 ? 'high' : sameShape.length === 1 ? 'moderate' : 'none';
  const role =
    sameShape.length >= 2 ? `one of ${sameShape.length + 1} ${shape} pipes — crowded shape lane` :
    sameShape.length === 1 ? `one of two ${shape} pipes` :
    `the only ${shape} in your collection`;
  const usageState =
    sessionCount === 0 ? 'no sessions logged' :
    (lastDays !== null && lastDays > 45) ? `underused — ${sessionCount} sessions, last smoked ${lastDays} days ago` :
    `active — ${sessionCount} sessions`;
  const recommendation =
    sessionCount === 0 ? 'log a session to begin building its profile' :
    (overlapLevel === 'high' && sessionCount < 5) ? 'low usage in a crowded shape lane — evaluate whether it earns a distinct specialization' :
    focus ? `keep it assigned to ${focus} — usage data supports that focus` :
    'consider assigning a focus — its usage pattern suggests a natural specialization';
  return { role, adjacentComparables: adjacent, overlapLevel, usageState, recommendation, evidence };
}

function buildPipeUsage(pipes = [], smokingLogs = [], blends = []) {
  return pipes.map((pipe) => {
    const logs = smokingLogs.filter((l) => l?.pipe_id === pipe.id || l?.pipeId === pipe.id);
    const last = logs.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
    const familyCounts = {};
    logs.forEach((log) => {
      const blend = blends.find((b) => b.id === (log?.blend_id || log?.blendId));
      const family = blend?.blend_type || blend?.blend_family || 'Unknown';
      familyCounts[family] = (familyCounts[family] || 0) + 1;
    });
    const allTypes = Object.entries(familyCounts).map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
    const dominantCount = allTypes[0]?.count || 0;
    const sessionCount = logs.length;
    const evidence = evaluateEvidenceStrength({ sessionCount, dominantCount, hasMeta: !!pipe.shape });
    return { ...pipe, sessionCount, lastSmokedDays: daysSince(last), allTypes, dominantFamily: allTypes[0]?.type || null, dominantCount, evidence };
  });
}

function bestTonightPipe(pipes = [], smokingLogs = [], blends = []) {
  return buildPipeUsage(pipes, smokingLogs, blends)
    .filter((p) => (p.lastSmokedDays ?? 999) >= 10)
    .sort((a, b) => (b.lastSmokedDays || 0) - (a.lastSmokedDays || 0))[0] || pipes[0] || null;
}

function bestTonightBlend(blends = [], smokingLogs = []) {
  return blends
    .map((blend) => {
      const logs = smokingLogs.filter((l) => l?.blend_id === blend.id || l?.blendId === blend.id);
      const last = logs.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
      return { ...blend, sessionCount: logs.length, lastSmokedDays: daysSince(last) };
    })
    .sort((a, b) => (b.lastSmokedDays || 0) - (a.lastSmokedDays || 0))[0] || blends[0] || null;
}

function bestOpenBottle(bottles = [], tastingLogs = []) {
  const tastedIds = new Set(tastingLogs.map((l) => l?.bottle_id || l?.bottleId).filter(Boolean));
  return bottles.find((b) => !tastedIds.has(b.id)) || bottles[0] || null;
}

function mostRedundantPipe(pipes = [], smokingLogs = [], blends = []) {
  const usage = buildPipeUsage(pipes, smokingLogs, blends);
  const byShape = {};
  usage.forEach((p) => {
    const s = norm(p.shape || 'unknown');
    if (!byShape[s]) byShape[s] = [];
    byShape[s].push(p);
  });
  const crowded = Object.values(byShape).filter((g) => g.length >= 2).sort((a, b) => b.length - a.length)[0];
  if (!crowded) return usage.sort((a, b) => a.sessionCount - b.sessionCount)[0] || null;
  return crowded.slice().sort((a, b) => a.sessionCount - b.sessionCount)[0];
}

// PATCH 2+4: Safe fallback functions
function safeCuratorFallback(context, question) {
  const bottles = context?.bottles || [];
  const blends = context?.blends || [];

  if (bottles.length || blends.length) {
    return `I wasn't able to resolve that from local data, but this looks like a question that needs domain knowledge. Try the same question again — it will be answered via AI now.`;
  }

  return "Try asking about a specific item, session, or what you should buy next and I'll answer directly.";
}

/**
 * Build a rich LLM prompt with full collection context.
 * This is the master intelligence layer — handles ALL query types with expert domain knowledge.
 */
// ─── Wine diagnostic response builder ────────────────────────────────────────

/**
 * Build a local (non-LLM) diagnostic response for a wine collection issue.
 * Queries the wine records from collection context and formats a structured reply.
 *
 * @param {{ intent: string, module: string }} diagnosticIntent
 * @param {object[]} wines — wine records from collectionContext
 * @returns {string} Formatted response text
 */
function buildWineDiagnosticText(diagnosticIntent, wines = []) {
  if (!diagnosticIntent) return null;

  const issues = analyzeWineOptimizationIssues(wines);
  const intentId = diagnosticIntent.intent;

  // Wine missing drinking window
  if (intentId === DIAGNOSTIC_INTENT.WINE_MISSING_DRINKING_WINDOW) {
    const issue = issues.find((i) => i.type === 'missing_drinking_window');
    const affected = issue?.records || [];

    if (!wines.length) {
      return "Your WineKeeper collection is empty. Once you add wines, Curator will identify which ones need drinking-window data.";
    }

    if (!affected.length) {
      return "All wines in your collection already have drinking-window data. No action needed.";
    }

    const wineLines = affected.slice(0, 10).map((w) => {
      const label = [w.name || w.wine_name, w.producer, w.vintage, w.region].filter(Boolean).join(' · ');
      return `- ${label}`;
    });
    const moreCount = Math.max(0, affected.length - 10);
    const moreNote = moreCount > 0 ? `\n- …and ${moreCount} more` : '';

    const estimableCount = buildWineDrinkingWindowFix(affected)?.items.length || 0;
    const fixLine = estimableCount > 0
      ? `\n\n${estimableCount === affected.length ? 'They all have' : `${estimableCount} of them have`} a vintage plus a style or varietal, so I can estimate drink-from and drink-by dates and save them right here — use the button below.`
      : '\n\nNone of them have both a vintage and a style or varietal yet, so I cannot estimate a window. Fill those in and ask me again.';

    return `You have ${affected.length} wine${affected.length > 1 ? 's' : ''} missing drinking-window data:\n${wineLines.join('\n')}${moreNote}${fixLine}`;
  }

  // Wine missing valuation
  if (intentId === DIAGNOSTIC_INTENT.WINE_MISSING_VALUATION) {
    const issue = issues.find((i) => i.type === 'missing_valuation');
    const affected = issue?.records || [];

    if (!wines.length) {
      return "Your WineKeeper collection is empty. Once you add wines, Curator will flag which ones are missing valuation data.";
    }

    if (!affected.length) {
      return "All wines in your collection have valuation data. No action needed.";
    }

    const wineLines = affected.slice(0, 10).map((w) => {
      const label = [w.name || w.wine_name, w.producer, w.vintage].filter(Boolean).join(' · ');
      return `- ${label}`;
    });
    const moreCount = Math.max(0, affected.length - 10);
    const moreNote = moreCount > 0 ? `\n- …and ${moreCount} more` : '';

    return `You have ${affected.length} wine${affected.length > 1 ? 's' : ''} without valuation data:\n${wineLines.join('\n')}${moreNote}\n\nThe price you paid is the one valuation figure Curator can read reliably, so setting a purchase price on these wines gives every value calculation a baseline.`;
  }

  // Wine stale valuation
  if (intentId === DIAGNOSTIC_INTENT.WINE_STALE_VALUATION) {
    const issue = issues.find((i) => i.type === 'stale_valuation');
    const affected = issue?.records || [];

    if (!affected.length) {
      return "All wines in your collection have current valuation data. No refresh needed.";
    }

    const wineLines = affected.slice(0, 8).map((w) => {
      const label = [w.name || w.wine_name, w.producer, w.vintage].filter(Boolean).join(' · ');
      return `- ${label}`;
    });
    const moreCount = Math.max(0, affected.length - 8);
    const moreNote = moreCount > 0 ? `\n- …and ${moreCount} more` : '';

    return `You have ${affected.length} wine${affected.length > 1 ? 's' : ''} with stale valuation data:\n${wineLines.join('\n')}${moreNote}\n\nWorth re-checking against current market prices, starting with the highest-value bottles.`;
  }

  // Wine missing core metadata
  if (intentId === DIAGNOSTIC_INTENT.WINE_MISSING_METADATA || intentId === 'missing_core_metadata') {
    const issue = issues.find((i) => i.type === 'missing_core_metadata');
    const affected = issue?.records || [];

    if (!wines.length) {
      return "Your WineKeeper collection is empty. Once you add wines, Curator will identify records with incomplete metadata.";
    }

    if (!affected.length) {
      return "All wines in your collection have complete core metadata. No action needed.";
    }

    const wineLines = affected.slice(0, 10).map((w) => {
      const missing = ['producer', 'vintage', 'style', 'varietal', 'region', 'country'].filter((f) => !w[f]);
      const label = [w.name || w.wine_name || '(unnamed)'].filter(Boolean).join('');
      return `- ${label} [missing: ${missing.join(', ')}]`;
    });
    const moreCount = Math.max(0, affected.length - 10);
    const moreNote = moreCount > 0 ? `\n- …and ${moreCount} more` : '';

    return `You have ${affected.length} wine${affected.length > 1 ? 's' : ''} with incomplete metadata:\n${wineLines.join('\n')}${moreNote}\n\nCompleting producer, vintage, style, and region unlocks drinking-window estimation, rarity scoring, and more accurate Curator recommendations.`;
  }

  // General wine issues or collection evaluation
  if (intentId === DIAGNOSTIC_INTENT.WINE_EVALUATE_ISSUES || intentId === DIAGNOSTIC_INTENT.COLLECTION_EVALUATION) {
    if (!wines.length) {
      return "Your WineKeeper collection is empty. Once you add wines, Curator will analyze which records need attention.";
    }

    const summary = issues.map((issue) => `- ${issue.title}: ${issue.records.length} wine${issue.records.length > 1 ? 's' : ''}`);

    if (!summary.length) {
      return `Your ${wines.length} wines look complete — no missing data detected.`;
    }

    return `Here's a summary of your WineKeeper collection issues:\n${summary.join('\n')}\n\nAsk me about any of these to see the specific wines and options.`;
  }

  // Fallback for other diagnostic types (pipe photos, whiskey notes, etc.)
  return null;
}

/**
 * Build a rich LLM prompt with full collection context.
 * This is the master intelligence layer — handles ALL query types with expert domain knowledge.
 */
// ── Fuzzy blend/record name matcher ────────────────────────────────────────
function fuzzyMatchRecord(name, records = []) {
  if (!name) return null;
  const target = String(name).trim().toLowerCase();
  // 1. Exact match
  const exact = records.find((r) => r.name?.toLowerCase() === target);
  if (exact) return exact;
  // 2. Contains match (target contains record name or vice versa)
  const contains = records.find((r) => {
    const n = r.name?.toLowerCase() || '';
    return n && (target.includes(n) || n.includes(target));
  });
  if (contains) return contains;
  // 3. Word overlap — ≥50% of target words appear in record name
  const targetWords = target.split(/\s+/).filter((w) => w.length > 2);
  const wordMatch = records.find((r) => {
    const nameWords = (r.name?.toLowerCase() || '').split(/\s+/);
    const hits = targetWords.filter((w) => nameWords.some((nw) => nw.includes(w) || w.includes(nw)));
    return hits.length >= Math.ceil(targetWords.length * 0.5);
  });
  return wordMatch || null;
}

/**
 * Wine diagnostic reply plus, for issues Curator can fix deterministically, the
 * finding that backs the in-chat apply button.
 *
 * @returns {{ text: string, fix: object|null }|null}
 */
function buildWineDiagnosticResponse(diagnosticIntent, wines = []) {
  const text = buildWineDiagnosticText(diagnosticIntent, wines);
  if (!text) return null;

  const fix = diagnosticIntent?.intent === DIAGNOSTIC_INTENT.WINE_MISSING_DRINKING_WINDOW
    ? buildWineDrinkingWindowFix(wines)
    : null;

  return { text, fix };
}

function buildLLMPrompt(userMessage, context = {}, history = [], entityContext = {}) {
  const pipes = context.pipes || [];
  const blends = context.blends || [];
  const bottles = context.bottles || [];
  const smokingLogs = context.smokingLogs || [];
  const tastingLogs = context.tastingLogs || [];
  const acquisitionItems = context.acquisitionItems || context.wantListItems || [];
  const specializationSubject = isPipeSpecializationQuery(userMessage)
    ? resolveSpecializationPipe(userMessage, pipes, entityContext)
    : null;

  // ── Collection availability signal ─────────────────────────────────────────
  const hasCollectionData = blends.length > 0 || pipes.length > 0 || bottles.length > 0 || (context.wines || []).length > 0 || (context.cigars || []).length > 0;
  const collectionDataNote = hasCollectionData
    ? `COLLECTION DATA STATUS: LOADED — ${blends.length} blends, ${pipes.length} pipes, ${bottles.length} bottles, ${(context.wines||[]).length} wines, ${(context.cigars||[]).length} cigars in context.`
    : `COLLECTION DATA STATUS: EMPTY — the user's collection is empty or has not been loaded. DO NOT make collection-wide statements. State clearly: "I couldn't access your collection data."`;

  // ── Resolve named items from message against collection ─────────────────────
  // Detect replacement/swap queries and pre-resolve blend names so LLM gets ground truth
  const replacementPattern = /replacing|replace|swap|switching|trade|removing|adding|substitut/i;
  let resolvedItemNote = '';
  if (replacementPattern.test(userMessage) && blends.length > 0) {
    // Extract quoted or title-case multi-word names from the message
    const candidates = userMessage.match(/[A-Z][a-zA-Z']+(?:\s+[A-Za-z']+){0,4}/g) || [];
    const resolved = candidates.map((c) => {
      const match = fuzzyMatchRecord(c, blends);
      return match ? `"${c}" → OWNED: ${match.name} (${match.blend_type || 'unknown type'})` : `"${c}" → NOT IN COLLECTION`;
    }).filter(Boolean);
    if (resolved.length > 0) {
      resolvedItemNote = `\n═══ BLEND RESOLUTION (fuzzy-matched from user message) ═══\n${resolved.join('\n')}\nUse this to verify ownership claims in your answer.\n`;
    }
  }
  const pairingMatrixPairings = Array.isArray(context.pairingMatrixPairings) ? context.pairingMatrixPairings : [];

  // ── Compute usage signals for richer context ─────────────────────────────
  const blendUsage = {};
  smokingLogs.forEach((l) => {
    const id = l?.blend_id || l?.blendId;
    if (id) blendUsage[id] = (blendUsage[id] || 0) + 1;
  });
  const bottleUsage = {};
  tastingLogs.forEach((l) => {
    const id = l?.bottle_id || l?.bottleId;
    if (id) bottleUsage[id] = (bottleUsage[id] || 0) + 1;
  });
  const pipeUsage = {};
  smokingLogs.forEach((l) => {
    const id = l?.pipe_id || l?.pipeId;
    if (id) pipeUsage[id] = (pipeUsage[id] || 0) + 1;
  });

  const lastSmokedByBlend = {};
  smokingLogs.forEach((l) => {
    const id = l?.blend_id || l?.blendId;
    const d = l?.date || l?.created_date;
    if (id && d && (!lastSmokedByBlend[id] || d > lastSmokedByBlend[id])) lastSmokedByBlend[id] = d;
  });
  const lastTastedByBottle = {};
  tastingLogs.forEach((l) => {
    const id = l?.bottle_id || l?.bottleId;
    const d = l?.tasting_date || l?.date || l?.created_date;
    if (id && d && (!lastTastedByBottle[id] || d > lastTastedByBottle[id])) lastTastedByBottle[id] = d;
  });

  const now = Date.now();
  const daysAgo = (d) => d ? Math.floor((now - new Date(d).getTime()) / 86400000) : null;

  // ── Build collection lines ───────────────────────────────────────────────
  const blendLines = blends.slice(0, 80).map((b) => {
    const sessions = blendUsage[b.id] || 0;
    const last = lastSmokedByBlend[b.id];
    const lastDays = daysAgo(last);
    const qty = b.tin_total_quantity_oz || b.bulk_total_quantity_oz || null;
    return `- ${b.name}${b.manufacturer ? ` by ${b.manufacturer}` : ''}${b.blend_type ? ` [${b.blend_type}]` : ''}${b.strength ? ` strength:${b.strength}` : ''}${b.flavor_notes?.length ? ` flavors:${b.flavor_notes.slice(0,3).join(',')}` : ''}${b.rating ? ` rated:${b.rating}/5` : ''}${b.is_favorite ? ' ★FAV' : ''}${sessions > 0 ? ` sessions:${sessions}` : ' NEW'}${lastDays !== null ? ` lastSmoked:${lastDays}d ago` : ''}${qty !== null ? ` qty:${qty}oz` : ''}${b.production_status === 'Discontinued' ? ' DISCONTINUED' : ''}`;
  });

  const pipeLines = pipes.slice(0, 60).map((p) => {
    const sessions = pipeUsage[p.id] || 0;
    return `- ${p.name}${p.maker ? ` by ${p.maker}` : ''}${p.shape ? ` [${p.shape}]` : ''}${p.bowl_material ? ` ${p.bowl_material}` : ''}${p.focus?.length ? ` focus:${p.focus.join(',')}` : ''}${p.is_favorite ? ' ★FAV' : ''}${sessions > 0 ? ` sessions:${sessions}` : ' UNSMOKED'}${p.estimated_value ? ` est.value:$${p.estimated_value}` : ''}`;
  });

  const bottleLines = bottles.slice(0, 60).map((b) => {
    const sessions = bottleUsage[b.id] || 0;
    const last = lastTastedByBottle[b.id];
    const lastDays = daysAgo(last);
    const type = b.type || b.whiskey_type || '';
    return `- ${b.name}${b.distillery ? ` by ${b.distillery}` : ''}${type ? ` [${type}]` : ''}${b.region ? ` ${b.region}` : ''}${b.age ? ` ${b.age}yr` : ''}${b.abv ? ` ${b.abv}%` : ''}${b.rating ? ` rated:${b.rating}/5` : ''}${b.is_favorite ? ' ★FAV' : ''}${sessions > 0 ? ` tastings:${sessions}` : ' UNTASTED'}${lastDays !== null ? ` lastOpened:${lastDays}d ago` : ''}${b.purchase_price ? ` paid:$${b.purchase_price}` : ''}${b.estimated_value ? ` est.value:$${b.estimated_value}` : ''}`;
  });

  const wantListLines = acquisitionItems.filter(i => i.status !== 'archived').slice(0, 20).map((i) =>
    `- ${i.name}${i.item_type ? ` [${i.item_type}]` : ''}${i.priority ? ` priority:${i.priority}` : ''}`
  );

  // ── Wine collection lines ────────────────────────────────────────────────
  const wines = context.wines || [];
  const wineLines = wines.slice(0, 60).map((w) => {
    const windowStatus = w.drink_window_status || '';
    const windowRange = w.drinking_window_start && w.drinking_window_end
      ? ` window:${w.drinking_window_start}-${w.drinking_window_end}`
      : ' MISSING_WINDOW';
    const val = w.estimated_unit_value || w.market_estimated_unit_value || w.purchase_price || null;
    return `- ${w.name}${w.producer ? ` by ${w.producer}` : ''}${w.vintage ? ` ${w.vintage}` : ''}${w.style ? ` [${w.style}]` : ''}${w.varietal ? ` ${w.varietal}` : ''}${w.region ? ` ${w.region}` : ''}${windowRange}${windowStatus ? ` status:${windowStatus}` : ''}${val ? ` est:$${val}` : ' UNVALUED'}`;
  });

  // ── Pipe-tobacco compatibility score lines ────────────────────────────────
  // pairingMatrixPairings is an array of pipe variant rows, each with a
  // recommendations array of { tobacco_name, score } entries (score 0–10).
  // Limit to 60 rows to stay within LLM token budget (each row can have 10 recs).
  const MAX_PAIRING_ROWS_IN_CONTEXT = 60;
  const pairingScoreLines = pairingMatrixPairings.slice(0, MAX_PAIRING_ROWS_IN_CONTEXT).flatMap((p) => {
    const pipeName = p.pipe_name || p.name || 'Unknown Pipe';
    const recs = Array.isArray(p.recommendations) ? p.recommendations : [];
    if (recs.length === 0) return [];
    const recParts = recs
      .filter((r) => r?.tobacco_name && r?.score != null)
      .map((r) => `${r.tobacco_name}(${Number(r.score).toFixed(1)})`);
    if (recParts.length === 0) return [];
    return [`- ${pipeName}: ${recParts.join(', ')}`];
  });

  const cigarLines = (context.cigars || []).slice(0, 100).map((cigar) => {
    const hasStockFields = [cigar.quantity, cigar.singles_equivalent].some((value) => value != null && value !== '' && Number.isFinite(Number(value)));
    const stock = cigar.is_archived ? 'archived' : hasStockFields
      ? getCigarAvailableQuantity(cigar) + ' sticks recorded'
      : 'stock unrecorded';
    return '- ' + [cigar.name, cigar.brand, cigar.strength, cigar.body, cigar.wrapper, cigar.condition, stock].filter(Boolean).join(' | ');
  });
  const collectionSummary = [
    cigarLines.length ? 'CIGAR INVENTORY:\n' + cigarLines.join('\n') : '',
    blendLines.length > 0 ? `TOBACCO CELLAR (${blends.length} blends):\n${blendLines.join('\n')}` : (blends.length === 0 ? 'TOBACCO CELLAR: 0 blends' : 'TOBACCO CELLAR: data unavailable'),
    pipeLines.length > 0 ? `\nPIPE COLLECTION (${pipes.length} pipes):\n${pipeLines.join('\n')}` : '',
    bottleLines.length > 0 ? `\nWHISKEY SHELF (${bottles.length} bottles):\n${bottleLines.join('\n')}` : '',
    wineLines.length > 0 ? `\nWINE CELLAR (${wines.length} wines):\n${wineLines.join('\n')}` : '',
    wantListLines.length > 0 ? `\nWANT LIST / ACQUISITION QUEUE:\n${wantListLines.join('\n')}` : '',
    smokingLogs.length > 0 ? `\nTotal smoking sessions logged: ${smokingLogs.length}` : '',
    tastingLogs.length > 0 ? `\nTotal whiskey tastings logged: ${tastingLogs.length}` : '',
    pairingScoreLines.length > 0
      ? `\nPIPE-TOBACCO COMPATIBILITY SCORES (0-10 scale, AI-computed — higher is better):\n${pairingScoreLines.join('\n')}`
      : '\nPIPE-TOBACCO COMPATIBILITY SCORES: no pairing matrix generated yet',
  ].filter(Boolean).join('');

  const recentHistory = history.slice(-8).map((m) => `${m.role === 'user' ? 'YOU' : 'CURATOR'}: ${m.content.slice(0, 400)}`).join('\n');

  const currentSubject = entityContext.subject?.name
    ? `ACTIVE SUBJECT: ${entityContext.subject.name} (${entityContext.subject.type})\n`
    : '';

  const constraints = entityContext.constraints
    ? `USER CONSTRAINTS: ${JSON.stringify(entityContext.constraints)}\n`
    : '';

  // ── Conversation state (multi-turn continuity) ──────────────────────────────
  const rejectedItems = Array.isArray(entityContext.rejectedItems) ? entityContext.rejectedItems : [];
  const previousRecommendations = Array.isArray(entityContext.recommendations) ? entityContext.recommendations : [];

  const conversationStateSections = [
    previousRecommendations.length > 0
      ? `PREVIOUSLY RECOMMENDED: ${previousRecommendations.map((r) => `${r.name}${r.rank ? ` (#${r.rank})` : ''}`).join(', ')}`
      : '',
    rejectedItems.length > 0
      ? `REJECTED BY USER (DO NOT recommend these again): ${rejectedItems.map((r) => `${r.name} (${r.reason || 'rejected'})`).join(', ')}`
      : '',
    entityContext.preferences && Object.keys(entityContext.preferences).length > 0
      ? `USER PREFERENCES: ${JSON.stringify(entityContext.preferences)}`
      : '',
  ].filter(Boolean).join('\n');

  const conversationStateNote = conversationStateSections
    ? `\n═══ CONVERSATION STATE ═══\n${conversationStateSections}\n`
    : '';

  const continuityInstructions = (previousRecommendations.length > 0 || rejectedItems.length > 0)
    ? `
═══ CONVERSATION CONTINUITY (CRITICAL) ═══
This is an ongoing conversation about the user's collection — NOT an independent search.
- If the user references a previous recommendation ("that one", "the jumbo", "next best", "which of those"), resolve it against the CONVERSATION STATE above.
- If the user rejects a previous recommendation ("too bulky", "not that one", "forget the"), EXCLUDE it and provide the next-best option from the collection.
- INHERIT all unnamed constraints from previous turns. Do NOT reset the query when the user adds a new constraint.
- NEVER ask the user to repeat or rephrase their question — you have the full conversation history and state.
- If the user says "next best" or "give me another option", re-run the analysis yourself using the preserved criteria plus any new rejections/preferences, and return the next-best qualifying item.
`
    : '';

  return `You are Curator — a world-class collector intelligence assistant specializing in pipe tobacco, whiskey, cigars, fine wines, and collectibles. You combine the knowledge of an expert tobacconist, master sommelier, and seasoned collector advisor.

═══ COLLECTION DATA STATUS ═══
${collectionDataNote}
${buildGroundingBlock(context, entityContext)}
${resolvedItemNote}
${isPipeSpecializationQuery(userMessage) ? `
SPECIALIZATION REQUEST (takes priority over pairing-score and product-recommendation rules):
Keep the requested pipe as the subject. Recommend alternative tobacco-family specializations for THAT pipe, not other pipes or collection-wide best pairings. Explain 2-3 plausible alternatives when evidence supports them, why each suits its recorded shape/material/chamber and smoking history, and give owned blend examples. Compare with its current dedication; do not assume a mismatch merely because the user mentions a score. Existing scores describe current saved pairings only: never invent recalculated scores or promise an improvement. Treat untested options as trials. Do not change the pipe record without an explicit change request.
${specializationSubject ? reviewToPromptBlock(buildSpecializationReview({ pipe: specializationSubject, smokingLogs, blends })) : ''}
Requested pipe record: ${JSON.stringify(specializationSubject)}
Relevant session history: ${JSON.stringify(specializationSubject ? smokingLogs.filter((log) => (log.pipe_id || log.pipeId) === specializationSubject.id) : [])}
If the requested pipe cannot be uniquely resolved, ask which owned pipe they mean rather than substituting another pipe.
` : ''}
GUARDRAIL: If COLLECTION DATA STATUS is EMPTY, you MUST begin your reply with: "I couldn't access your collection data, so the following analysis is based only on the blends mentioned."
GUARDRAIL: Never state "you've gone fully X", "you've consolidated around X", or any other collection-wide conclusion unless COLLECTION DATA STATUS is LOADED and you have verified it against the data above.

═══ CRITICAL: DIAGNOSTIC ROUTING ═══
When the user references a collection issue label, report title, dashboard card, or phrase like "records without X" / "wines missing Y", treat it as a request to ANALYZE THE USER'S ACTUAL COLLECTION DATA — NOT as a product name.
Examples that must NEVER be treated as product names:
- "Wines Without a Drinking Window" → analyze WINE CELLAR records with MISSING_WINDOW
- "Cigars Without Valuation" → analyze cigar records missing valuation data
- "Pipes Missing Photos" → analyze PipeKeeper records without photos
- "Whiskeys Without Tasting Notes" → analyze WhiskeyKeeper records missing notes
Only treat a phrase as a product name if the user explicitly asks about a specific product (e.g., "Tell me about Laphroaig 10yr").

═══ USER COLLECTION ═══
${collectionSummary || 'No collection data yet.'}

${currentSubject}${constraints}${conversationStateNote}${continuityInstructions}${recentHistory ? `═══ CONVERSATION HISTORY ═══\n${recentHistory}\n` : ''}
═══ YOUR MISSION ═══
Answer the user's question with the precision of a trusted expert. You have two roles:
1. COLLECTION ANALYST: Use the actual collection data above to give personalized insights
2. DOMAIN EXPERT: Use your deep knowledge of tobacco/whiskey/wine to recommend products, explain styles, and guide purchases — even for items NOT in the collection

═══ ANSWER RULES ═══
RECOMMENDATIONS: When asked for one suggestion, lead with one named pick and a short reason in the first paragraph. Add alternatives only when useful or requested.
CIGAR SESSION: Prefer an owned cigar with recorded positive stock and the requested strength or body. Use the CIGAR INVENTORY stick count as authoritative. A missing condition does not invalidate recorded stock. Exclude archived and zero-stock cigars. Say when a fit is inferred. Give outside options only if asked or if no owned fit is available, and clearly label them.
WINE PAIRING: For a request to suggest a wine pairing, preserve the named pipe and tobacco. Choose a specific wine from the recorded cellar when possible and explain how its profile complements the named blend. Treat the match as a suggestion unless a matching session was recorded. Do not substitute tasting history or pipe-to-tobacco scores for a wine recommendation.
INVENTORY QUESTIONS: Count/list from the collection data above. Be specific — name items.
SESSION PLANNING: Pick from owned items. Explain why this item fits tonight (recency, rarity, mood, weather).
VALUE/RARITY: Reference purchase_price, estimated_value, production_status (DISCONTINUED = valuable). Factor scarcity.
GAP ANALYSIS: Compare what exists vs what's missing. Be specific about which families/styles are underrepresented.
PURCHASE GUIDANCE: Give specific product names with price context. Factor what they already own.
PAIRING SCORES: PipeKeeper computes compatibility scores (0–10) between pipes and tobacco blends. Use the PIPE-TOBACCO COMPATIBILITY SCORES section above to answer questions about specific pairing scores, best pairings, worst pairings, and score-based filters (e.g., "pairings scored 4 or lower"). If no scores exist yet, tell the user to generate their pairing matrix from the Insights tab.
REDUNDANCY: Name specific items that overlap. Explain what makes them redundant.
UNDERUSED: Look at sessions count and lastSmoked days. Items with 0 sessions or 60+ days = underused.
WINE DIAGNOSTICS: When user asks about wines missing drinking window, valuation, or metadata, list the specific wines from WINE CELLAR above marked MISSING_WINDOW or UNVALUED. Never reference external wine products or producers not in the collection.

═══ FORMAT RULES ═══
- Lead with the direct answer — no preamble or caveats
- If the user asks for a short answer, keep it to a few sentences. Depth only when they ask for it.
- Use numbered lists for ranked recommendations (1. Item — reason)
- Any table: three columns at most, short cell text, so it reads on a phone
- Conversational but precise, like a trusted expert friend
- End with one concrete follow-up offer or next step
- Never use generic filler phrases ("strong directions", "couldn't resolve", "need more info")
- If collection data is thin, still give your best expert answer using domain knowledge

USER: ${userMessage}

CURATOR:`;
}

function fallbackGapAnalysis(context = {}) {
  const bottles = context?.bottles || [];
  const blends = context?.blends || [];

  if (!bottles.length && !blends.length) {
    return { gap: "Your collection is still taking shape. Once a few items are logged, I can identify structural gaps with precision.", evidenceClass: 'INSUFFICIENT' };
  }

  return { gap: "Your collection is established, but I was not able to resolve a clean gap classification from the current data. This usually points to incomplete metadata — once types and categories are fully defined, the gaps become much clearer.", evidenceClass: 'INSUFFICIENT' };
}

// PHASE 5: Context integrity validation
function validateCuratorContext(context = {}) {
  const normalizeArray = (value) => (Array.isArray(value) ? value : []);
  return {
    ...context,
    activeModules: context.activeModules || {},
    pipes: normalizeArray(context.pipes),
    blends: normalizeArray(context.blends),
    bottles: normalizeArray(context.bottles),
    wines: normalizeArray(context.wines),
    cigars: normalizeArray(context.cigars),
    smokingLogs: normalizeArray(context.smokingLogs),
    tastingLogs: normalizeArray(context.tastingLogs),
    cigarSessions: normalizeArray(context.cigarSessions),
    wineTastingLogs: normalizeArray(context.wineTastingLogs),
    inventoryUnits: normalizeArray(context.inventoryUnits),
    pairingMatrixPairings: normalizeArray(context.pairingMatrixPairings),
    acquisitionItems: normalizeArray(context.acquisitionItems).length
      ? normalizeArray(context.acquisitionItems)
      : normalizeArray(context.wantListItems),
    userUploadedImages: normalizeArray(context.userUploadedImages),
  };
}

// PHASE 1 + 6: Canonical stability wrapper
function runCuratorIntentSafely(handlerFn, { intent, message, context, entityContext, dataCounts }) {
  try {
    return handlerFn();
  } catch (err) {
    console.error('[Curator][IntentFailure]', { intent, message, error: String(err), dataCounts });
    return null; // Signal failure to caller
  }
}

// POLISH 1: Phrase variation helpers (expert tone rotation)
const confidentPhrases = [
  'is the clear standout',
  'emerges as the strongest signal',
  'stands out as the prime candidate',
  'is what the data points to most clearly',
  'is the obvious choice given the pattern',
];

const tentativePhrases = [
  'is worth considering',
  'warrants attention',
  'shows real promise',
  'is pointing in an interesting direction',
  'bears watching',
];

const nextStepPhrases = [
  'The next move is',
  'From here, I would',
  'The logical follow-up is',
  'What makes sense next is',
  'The productive step is',
];

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

// POLISH 2: Gap analysis with directional insight
function biggestGapWithDirectionality(blends = [], bottles = [], activeModules = {}) {
  const hasBlends = blends && blends.length > 0;
  const hasBottles = bottles && bottles.length > 0;
  if (!hasBlends && !hasBottles) return { gap: 'Start logging items and sessions — the gaps will reveal themselves as the collection takes shape.', direction: 'establish_collection' };
  
  if (hasBlends && hasBottles) {
    const blendFamilies = new Set(blends.map((b) => b.blend_type || b.blend_family).filter(Boolean));
    const bottleTypes = new Set(bottles.map((b) => b.type || b.whiskey_type).filter(Boolean));
    const pairedCount = Math.min(blendFamilies.size, bottleTypes.size);
    const maxPossible = Math.max(blendFamilies.size, bottleTypes.size);
    if (pairedCount < maxPossible * 0.6) {
      return { gap: `Your blend families are diverse, but bottle types haven't caught up yet. Focusing next bottles on families that are under-represented in the whiskey selection would round out pairing options significantly.`, direction: 'expand_bottle_coverage' };
    }
  }
  
  if (hasBottles) {
    const bottleTypes = Object.entries((bottles || []).reduce((acc, b) => { const t = b.type || b.whiskey_type || 'Unknown'; acc[t] = (acc[t] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]);
    const dominant = bottleTypes[0]?.[0] || 'existing focus';
    const underrep = bottleTypes.slice(-2).map((t) => t[0]).filter(Boolean);
    return { gap: `The shelf is anchored in ${dominant}. The gap is in the contrasting categories — ${underrep.join(' and ')} would add needed variety.`, direction: 'add_contrast' };
  }
  
  return { gap: 'Blend diversity is established, but without tasting notes or direct feedback, the gap emerges in understanding which styles complement your preferences best.', direction: 'log_tastings' };
}

function pairingExplanationEngine(message, context = {}, entityContext = {}) {
  const pipes = context?.pipes || [];
  const blends = context?.blends || [];
  const bottles = context?.bottles || [];
  const smokingLogs = context?.smokingLogs || [];

  let pipe = extractNamedEntity(message, pipes) || entityContext.pipe;
  let blend = extractNamedEntity(message, blends) || entityContext.blend;
  let bottle = extractNamedEntity(message, bottles) || entityContext.bottle;

  if (!pipe) pipe = bestTonightPipe(pipes, smokingLogs, blends);
  if (!blend) blend = bestTonightBlend(blends, smokingLogs);
  if (!bottle) bottle = bestOpenBottle(bottles, context?.tastingLogs || []);

  if (!pipe || !blend || !bottle) {
    return {
      reply: buildDirectAnswer('a clear reference point', 'weak') + ' To explain a pairing, name a pipe, blend, and bottle, or log more sessions so the collection has enough signal to work from.',
      updatedEntityContext: entityContext,
    };
  }

  const pipeLogs = smokingLogs.filter((l) => l?.pipe_id === pipe.id || l?.pipeId === pipe.id);
  const blendLogs = smokingLogs.filter((l) => l?.blend_id === blend.id || l?.blendId === blend.id);
  const combinedLogs = pipeLogs.filter((l) => blendLogs.some((b) => b.id === l.id)).length;
  const pairingEvidence = evaluateEvidenceStrength({ sessionCount: combinedLogs, dominantCount: combinedLogs, hasMeta: true });

  const validationLine = pairingEvidence.evidenceClass === 'STRONG'
    ? 'This is one of your proven combinations — the session history backs it up.'
    : combinedLogs === 0
    ? 'These two have not been logged together yet, so think of this as a plausible fit rather than a confirmed one.'
    : 'There is some history here, though not quite enough sessions to call it firmly established.';

  const blendType = blend.blend_type || blend.blend_family || 'Unknown';
  const bottleType = bottle.type || bottle.whiskey_type || 'Unknown';

  let interactionDescription;
  if ((blendType.includes('English') || blendType.includes('Balkan')) && norm(bottleType).includes('peated')) {
    interactionDescription = `${blendType} layers dark, phenolic smoke in a way that reinforces the peat in ${bottleType}. Both elements push the same direction.`;
  } else if (blendType.includes('Aromatic') && norm(bottleType).includes('irish')) {
    interactionDescription = `The clean grain of ${bottleType} cuts through ${blendType}'s topping sweetness before it becomes cloying. The whiskey does useful structural work.`;
  } else if ((blendType.includes('Burley') || blendType.includes('Virginia/Burley')) && norm(bottleType).includes('bourbon')) {
    interactionDescription = `${blendType} earth and ${bottleType} caramel sit at adjacent registers — warm and full without direct competition.`;
  } else if (blendType.includes('Virginia/Perique') && norm(bottleType).includes('rye')) {
    interactionDescription = `Perique's pepper finds its match in ${bottleType}'s grain bite. They open texture in each other.`;
  } else if (blendType.includes('Virginia') && (norm(bottleType).includes('highland') || norm(bottleType).includes('speyside'))) {
    interactionDescription = `${blendType}'s bright fruit aligns with ${bottleType}'s fruity palate. Balance over boldness.`;
  } else {
    interactionDescription = `${blendType} and ${bottleType} maintain their own character without either one dominating.`;
  }

  const sessionContext = pairingEvidence.evidenceClass === 'STRONG'
    ? 'This pairing has session history backing it.'
    : combinedLogs === 0
    ? `You haven't logged these together yet — think of this as a plausible direction.`
    : `The pairing is emerging, though the signal isn't ironclad yet.`;

  const reply = `${pipe.name} with ${blend.name} and ${bottle.name}. ${sessionContext} What makes it work: ${interactionDescription} The bowl geometry matters — a well-rested piece keeps both elements clean and distinct.`;

  return {
    reply,
    updatedEntityContext: {
      ...entityContext,
      pipe, blend, bottle,
      topicIntent: 'explain_pairing',
      lastClaimType: 'pairing_explanation',
      lastEvidenceClass: pairingEvidence.evidenceClass,
      lastConclusion: `${pipe.name} + ${blend.name} + ${bottle.name} pairing`,
      relatedEntities: [pipe, blend, bottle],
    },
  };
}

function answerQuestion(message, context = {}, entityContext = {}, isSingleModuleMode = false, activeModules = {}, continueAnalysisFn = null) {
  const intent = classifyIntent(message);
  
  // PHASE 5: Validate context before processing
  const validatedContext = validateCuratorContext(context);
  const dataCounts = { pipes: validatedContext.pipes.length, blends: validatedContext.blends.length, bottles: validatedContext.bottles.length, smokingLogs: validatedContext.smokingLogs.length, tastingLogs: validatedContext.tastingLogs.length };

  const pipeActive    = activeModules.pipekeeper    !== false;
  const tobaccoActive = activeModules.pipekeeper    === true;
  const whiskeyActive = activeModules.whiskeykeeper !== false;

  const pipes       = pipeActive    ? validatedContext.pipes : [];
  const blends      = tobaccoActive ? validatedContext.blends : [];
  const smokingLogs = pipeActive    ? validatedContext.smokingLogs : [];
  const bottles     = whiskeyActive ? validatedContext.bottles : [];
  const tastingLogs = whiskeyActive ? validatedContext.tastingLogs : [];
  const acquisitionItems = validatedContext.acquisitionItems;

  // ── USER_CORRECTION ────────────────────────────────────────────────────────
  if (intent === 'USER_CORRECTION') {
    const subject = entityContext.subject;
    const topicIntent = entityContext.topicIntent;
    const lastEvidenceClass = entityContext.lastEvidenceClass || 'UNKNOWN';
    const msg = message;

    const isSpecialization = /specializ|reassign|assign|lane|virginia|aromatic|english|burley/i.test(msg) || topicIntent === 'collection_analysis';
    const isOwnership      = /already (have|own|in my)|already (owns?|have it)/i.test(msg) || topicIntent === 'evaluate_recommendation';
    const isRestock        = /already (on my (list|shopping|want)|tracked|listed)/i.test(msg) || topicIntent === 'restock_advice';
    const isUsage          = /never (smoked|used|had|seen)|only (used|smoked) for|i (use|don't use) it (for|that way)/i.test(msg);
    const isPairing        = topicIntent === 'explain_pairing';
    const alreadyUsed      = /already (one of my most used|heavily used|actively used)/i.test(msg);
    const alreadyTracked   = /already (on my|tracked|on the list)/i.test(msg);
    const alreadyOwned     = /already (have|own)/i.test(msg);
    const aromaticOnly     = /aromatic/i.test(msg);
    const englishOnly      = /english/i.test(msg);
    const virginiaOnly     = /virginia/i.test(msg);

    const subjectName = subject?.name || 'that item';

    const sparseDataLine = lastEvidenceClass === 'WEAK'
      ? 'With only a handful of sessions logged, the data can easily point in the wrong direction — especially if blend tags are inconsistent or the sample is too small to establish a real pattern.'
      : lastEvidenceClass === 'MODERATE'
      ? 'The stored signal was already uncertain, and what you are describing confirms it is not reliable here.'
      : 'What you know from direct experience is overriding what the session logs were suggesting.';

    let reply;
    let updatedCtx = { ...entityContext, lastEvidenceClass: 'CONFLICTING', lastConclusion: null };

    if (isSpecialization || isUsage) {
      const inferredFamily = aromaticOnly ? 'aromatic' : englishOnly ? 'English/Latakia' : virginiaOnly ? 'Virginia' : null;
      const correctionLine = inferredFamily
        ? `If ${subjectName} has only ever been used for ${inferredFamily} blends, it is not a real candidate for reassignment to a different family.`
        : `If the actual usage pattern is different from what the logs show, then the earlier recommendation was working from bad premises.`;
      reply = `That changes the picture. ${correctionLine} ${sparseDataLine} In that case, the reassignment signal was a data-quality issue rather than a real mismatch — and I would not act on it. I would leave ${subjectName} where it is and let a few more sessions confirm how it is actually being used. If you want, I can look for the next strongest candidate instead, skipping this one.`;
      updatedCtx = { ...entityContext, correctionApplied: true, excludedFromAnalysis: subject, lastEvidenceClass: 'CONFLICTING', lastClaimType: 'correction_specialization', lastConclusion: null };
    } else if (alreadyOwned || isOwnership) {
      reply = `Good to know. If you already own that, then evaluating it as something to acquire was the wrong frame entirely. ${sparseDataLine} The relevant question becomes how it fits within what you already have — whether it earns a distinct role or overlaps with something else in the collection. Want me to look at it from that angle instead?`;
      updatedCtx = { ...entityContext, topicIntent: 'evaluate_owned_item', correctionApplied: true, lastEvidenceClass: 'CONFLICTING', lastClaimType: 'correction_ownership', lastConclusion: null };
    } else if (alreadyTracked || isRestock) {
      reply = `Understood — if it is already tracked, then recommending it again was redundant. Rather than re-adding it, the more useful question is whether it should move up in priority on your existing list. If inventory is low and it is already flagged for shopping, the next move is acting on it rather than logging it a second time. Want me to look at what else might need attention ahead of it?`;
      updatedCtx = { ...entityContext, correctionApplied: true, lastEvidenceClass: 'CONFLICTING', lastClaimType: 'correction_restock', lastConclusion: null };
    } else if (alreadyUsed) {
      reply = `Then the earlier framing was off. If ${subjectName} is already one of your most active pieces, any suggestion that it is sitting idle is working from stale or incomplete data. ${sparseDataLine} It has clearly earned its place, so the more useful question is whether its usage level is matched by a clear enough specialization, or whether logging more structured notes would sharpen its role. I can look at the rest of the collection for items that are genuinely underused if that would be more helpful.`;
      updatedCtx = { ...entityContext, correctionApplied: true, lastEvidenceClass: 'CONFLICTING', lastClaimType: 'correction_usage', lastConclusion: null };
    } else if (isPairing) {
      reply = `If the pairing logic was built on the wrong profile for that item, the explanation was not reliable. Tell me how you actually experience it — the flavor character, the usage pattern, whatever is relevant — and I can reconstruct the reasoning from there.`;
      updatedCtx = { ...entityContext, correctionApplied: true, lastEvidenceClass: 'CONFLICTING', lastClaimType: 'correction_pairing', lastConclusion: null };
    } else {
      reply = `That is worth revising. If what you know from direct experience does not line up with the earlier conclusion, the inference was working from weak or misread data — and first-hand knowledge overrides sparse session signals. ${sparseDataLine} Tell me what you would like to look at from here, or I can find the next best candidate instead.`;
      updatedCtx = { ...entityContext, correctionApplied: true, lastEvidenceClass: 'CONFLICTING', lastConclusion: null };
    }

    return { reply, updatedEntityContext: updatedCtx };
  }

  // ── FOLLOW_UP_CONSTRAINT ───────────────────────────────────────────────────
  if (intent === 'FOLLOW_UP_CONSTRAINT') {
    const lastIntent = entityContext.topicIntent || entityContext.lastClaimType;
    const subject = entityContext.subject;

    let constraintType = 'generic';
    let constraintValue = '';
    if (/non-aromatic|^i want to leave it non-aromatic|keep it non-aromatic/i.test(message)) {
      constraintType = 'non-aromatic';
      constraintValue = 'non-aromatic';
    } else if (/aromatic-only|only (as )?aromatic/i.test(message)) {
      constraintType = 'aromatic-only';
      constraintValue = 'aromatic-only';
    } else if (/english-only|only english/i.test(message)) {
      constraintType = 'english-only';
      constraintValue = 'english-only';
    } else if (/virginia-only|only virginia/i.test(message)) {
      constraintType = 'virginia-only';
      constraintValue = 'virginia-only';
    } else if (/burley-only|only burley/i.test(message)) {
      constraintType = 'burley-only';
      constraintValue = 'burley-only';
    }

    if ((lastIntent === 'collection_analysis' || lastIntent === 'reassignment_recommendation') && subject) {
      const ownedPipe = pipes.find((p) => p.id === subject.id || norm(p.name) === norm(subject.name));
      if (ownedPipe) {
        const usage = buildPipeUsage([ownedPipe], smokingLogs, blends)[0];
        const dominantFamily = usage?.dominantFamily || '';
        const isDomainViolation = (
          (constraintType === 'non-aromatic' && dominantFamily === 'Aromatic') ||
          (constraintType === 'aromatic-only' && dominantFamily !== 'Aromatic') ||
          (constraintType === 'english-only' && !dominantFamily.includes('English')) ||
          (constraintType === 'virginia-only' && !dominantFamily.includes('Virginia')) ||
          (constraintType === 'burley-only' && !dominantFamily.includes('Burley'))
        );

        if (isDomainViolation) {
          return {
            reply: `Understood — ${ownedPipe.name} should stay ${constraintValue}. The sessions point toward a different family entirely, so the earlier reassignment signal doesn't hold. Let me look at what comes next instead.`,
            updatedEntityContext: {
              ...entityContext,
              constraints: { [constraintType]: constraintValue },
              excludedFromAnalysis: subject,
              lastConclusion: `${subject.name} excluded due to ${constraintType} constraint`,
            },
          };
        } else {
          return {
            reply: `Got it — keeping ${ownedPipe.name} in ${constraintValue} focus. That constraint actually reinforces the pattern, so the earlier assessment stands.`,
            updatedEntityContext: {
              ...entityContext,
              constraints: { [constraintType]: constraintValue },
              lastConclusion: `constraint applied: ${constraintType}`,
            },
          };
        }
      }
    }

    if ((lastIntent === 'evaluate_owned_item' || lastIntent === 'owned_item_evaluation') && subject) {
      return {
        reply: `Noted — ${subject.name} should stay ${constraintValue}. That framing changes how I would approach its role in the collection. It is not a candidate for reassignment, and that narrows its specialization scope. With that constraint, it fits more cleanly into a defined lane.`,
        updatedEntityContext: {
          ...entityContext,
          constraints: { [constraintType]: constraintValue },
          lastConclusion: `${subject.name} with ${constraintType} constraint`,
        },
      };
    }

    // No active subject and no specific constraint context — escalate to LLM
    // with the constraint stored in conversation state, rather than producing
    // a dead-end "constraint applied" message.
    return {
      reply: null,
      updatedEntityContext: {
        ...entityContext,
        constraints: { ...(entityContext.constraints || {}), [constraintType]: constraintValue },
      },
    };
  }

  // ── FOLLOW_UP_NEXT_CANDIDATE ───────────────────────────────────────────────
  if (intent === 'FOLLOW_UP_NEXT_CANDIDATE') {
    const rankedCandidates = entityContext.rankedCandidates || [];
    const currentCursor = entityContext.rankedCursor || 0;
    const nextCursor = currentCursor + 1;

    // When we don't have a locally-ranked list (e.g., the previous answer came
    // from the LLM), return null to escalate to the LLM. The LLM has the full
    // conversation history and the conversation state (rejected items, prior
    // recommendations) in its prompt, so it can continue the analysis without
    // the user needing to repeat their question.
    if (!rankedCandidates || rankedCandidates.length === 0) {
      return null;
    }

    if (nextCursor >= rankedCandidates.length) {
      return {
        reply: `After that, the signal drops off. I don't see another candidate that I'd treat seriously without more logging.`,
        updatedEntityContext: { ...entityContext, rankedCursor: nextCursor },
      };
    }

    const nextCandidate = rankedCandidates[nextCursor];
    const priorCandidate = rankedCandidates[currentCursor];

    const nextAction = nextCandidate.evidenceClass === 'STRONG'
      ? 'The data here is solid, so I would evaluate it carefully.'
      : nextCandidate.evidenceClass === 'MODERATE'
      ? 'Log a few more sessions before committing, but the direction is clear.'
      : 'At this point the signal is exploratory — more usage data would sharpen the picture.';

    const comparison = priorCandidate
      ? `The signal drops off after ${priorCandidate.name}, but ${nextCandidate.name} still shows movement in the same direction — just with less evidence behind it.`
      : 'This is the next candidate in the ranked set.';

    const reason = nextCandidate.reason || '';
    const fullReply = `${nextCandidate.name} would be the next one I'd look at. ${comparison} ${reason && reason + ' '}${nextAction}`.trim();

    return {
      reply: fullReply,
      updatedEntityContext: {
        ...entityContext,
        subject: { id: nextCandidate.id, name: nextCandidate.name, type: nextCandidate.type },
        rankedCursor: nextCursor,
        lastConclusion: `next candidate: ${nextCandidate.name}`,
      },
    };
  }

  // ── FOLLOW_UP ──────────────────────────────────────────────────────────────
  if (intent === 'FOLLOW_UP') {
    const analysisCtx = entityContext.analysisContext;
    if (analysisCtx && analysisCtx.type === 'pipe_reassignment' && continueAnalysisFn) {
      return continueAnalysisFn(analysisCtx);
    }
    const subjectEntity = entityContext.subject;
    if (!subjectEntity) {
      // Signal to caller to escalate to LLM rather than returning dead-end
      return null;
    }
    const subject = subjectEntity;
    const topicIntent = entityContext.topicIntent;

    if (topicIntent === 'evaluate_owned_item') {
      const ownedBottle = bottles.find((b) => b.id === subject.id || norm(b.name) === norm(subject.name));
      const ownedBlend  = blends.find((b) => b.id === subject.id || norm(b.name) === norm(subject.name));
      const ownedPipe   = pipes.find((p) => p.id === subject.id || norm(p.name) === norm(subject.name));
      let evalData;
      if (ownedBottle) evalData = evaluateOwnedBottle(ownedBottle, bottles, tastingLogs);
      else if (ownedBlend) evalData = evaluateOwnedBlend(ownedBlend, blends, smokingLogs);
      else if (ownedPipe) evalData = evaluateOwnedPipe(ownedPipe, pipes, smokingLogs);

      if (evalData) {
        const nearby = evalData.adjacentComparables;
        const qualifier = evidenceQualifier(evalData.evidence.evidenceClass);
        const nearbyText = nearby.length > 0
          ? `The closest items in the collection are ${nearby.map((x) => x.name).join(' and ')}, and it sits as ${evalData.role}.`
          : `It has no close neighbors in its lane — it stands alone.`;
        return {
          reply: `${nearbyText} Right now it is ${evalData.usageState}. ${qualifier}I would ${evalData.recommendation}.`,
          updatedEntityContext: entityContext,
        };
      }
    }
    return {
      reply: `Still focused on ${subject.name}. What specifically would be most useful — redundancy, specialization, how it fits tonight's session, or a comparison against something else?`,
      updatedEntityContext: entityContext,
    };
  }

  // ── EVALUATE_OWNED_ITEM ────────────────────────────────────────────────────
  if (intent === 'EVALUATE_OWNED_ITEM') {
    const evalMatch = message.match(/evaluate\s+(.+?)(?:\s+(?:in|for)\s+my\s+collection|$)/i);
    const rawName = evalMatch ? evalMatch[1].trim() : null;

    let ownedBottle = rawName ? extractNamedEntity(rawName, bottles) : null;
    let ownedBlend  = !ownedBottle && rawName ? extractNamedEntity(rawName, blends) : null;
    let ownedPipe   = !ownedBottle && !ownedBlend && rawName ? extractNamedEntity(rawName, pipes) : null;

    if (!ownedBottle && !ownedBlend && !ownedPipe && entityContext.subject) {
      const es = entityContext.subject;
      ownedBottle = bottles.find((b) => b.id === es.id || norm(b.name) === norm(es.name)) || null;
      ownedBlend  = !ownedBottle ? (blends.find((b) => b.id === es.id || norm(b.name) === norm(es.name)) || null) : null;
      ownedPipe   = !ownedBottle && !ownedBlend ? (pipes.find((p) => p.id === es.id || norm(p.name) === norm(es.name)) || null) : null;
    }

    const resolvedOwned = ownedBottle || ownedBlend || ownedPipe;

    if (resolvedOwned) {
      let evalData;
      let itemLabel;
      if (ownedBottle) { evalData = evaluateOwnedBottle(ownedBottle, bottles, tastingLogs); itemLabel = ownedBottle.type || ownedBottle.whiskey_type || 'whiskey bottle'; }
      else if (ownedBlend) { evalData = evaluateOwnedBlend(ownedBlend, blends, smokingLogs); itemLabel = ownedBlend.blend_type || 'tobacco blend'; }
      else { evalData = evaluateOwnedPipe(ownedPipe, pipes, smokingLogs); itemLabel = ownedPipe.shape || 'pipe'; }

      const nearbyNames = evalData.adjacentComparables.map((x) => x.name);
      const qualifier = evidenceQualifier(evalData.evidence.evidenceClass);
      const comparisonText = nearbyNames.length > 0
        ? `It sits alongside ${nearbyNames.join(' and ')} — ${evalData.role}.`
        : `It is the only ${itemLabel} of its kind in the collection — ${evalData.role}.`;

      const subjectForContext = { id: resolvedOwned.id, name: resolvedOwned.name, type: ownedBottle ? 'bottle' : ownedBlend ? 'blend' : 'pipe' };

      return {
        reply: `${resolvedOwned.name} already has a place in the collection. ${comparisonText} It is ${evalData.usageState}. ${qualifier}I would ${evalData.recommendation}.`,
        updatedEntityContext: {
          ...entityContext,
          subject: subjectForContext,
          topicIntent: 'evaluate_owned_item',
          lastClaimType: 'owned_item_evaluation',
          lastEvidenceClass: evalData.evidence.evidenceClass,
          lastConclusion: evalData.recommendation,
          relatedEntities: evalData.adjacentComparables,
        },
      };
    }

    const fallbackName = rawName || entityContext.subject?.name || 'that item';

    const isPipeTerm = /\b(dublin|billiard|bent|pot|apple|churchwarden|freehand|pipe|bowl|briar|stem|shape|meerschaum|corn cob)\b/i.test(message);
    const isBlendTerm = /\b(virginia|aromatic|english|burley|latakia|perique|blend|tobacco|flake|ribbon)\b/i.test(message);

    if (isPipeTerm && pipeActive) {
      const ownedShapes = new Set(pipes.map((p) => (p.shape || '').toLowerCase()).filter(Boolean));
      const queryShapeMatch = message.match(/\b(dublin|billiard|bent|pot|apple|churchwarden|freehand|bulldog|rhodesian|canadian|lovat|prince|author|brandy|egg|acorn)\b/i);
      const queriedShape = queryShapeMatch?.[1] || null;
      const alreadyOwned = queriedShape && ownedShapes.has(queriedShape.toLowerCase());
      if (alreadyOwned) {
        return {
          reply: `A ${queriedShape} is already in the collection. Ask me how it fits in the current rotation, or whether it has earned a distinct specialization.`,
          updatedEntityContext: { ...entityContext, topicIntent: 'evaluate_owned_item', lastClaimType: 'owned_pipe_redirect', lastEvidenceClass: 'STRONG' },
        };
      }
      const shapeContext = queriedShape
        ? `A ${queriedShape} is not currently in the pipe collection. ${pipes.length > 0 ? `With ${pipes.length} pipe${pipes.length > 1 ? 's' : ''} already in rotation, a ${queriedShape} would introduce a different bowl geometry and smoking character.` : 'Adding one would give a starting reference point for this shape.'}`
        : `That pipe shape does not appear in the current collection.`;
      return {
        reply: `${shapeContext} If it is on the radar, adding it to the Want List will let Curator factor it into future pipe rotation and session planning.`,
        updatedEntityContext: { ...entityContext, topicIntent: 'evaluate_recommendation', lastClaimType: 'outside_pipe_recommendation', lastEvidenceClass: 'MODERATE', lastConclusion: 'add to want list' },
      };
    }

    if (isBlendTerm && tobaccoActive) {
      const blendFamilies = new Set(blends.map((b) => b.blend_type || b.blend_family).filter(Boolean));
      return {
        reply: `${fallbackName} does not appear in the tobacco collection. ${blendFamilies.size > 0 ? `The cellar currently covers ${[...blendFamilies].join(', ')}.` : ''} If it is worth considering, adding it to the Want List will bring it into blend family balance and pairing recommendations going forward.`,
        updatedEntityContext: { ...entityContext, topicIntent: 'evaluate_recommendation', lastClaimType: 'outside_blend_recommendation', lastEvidenceClass: 'MODERATE', lastConclusion: 'add to want list' },
      };
    }

    const dominantBottleType = bottles.length
      ? Object.entries(bottles.reduce((acc, b) => { const t = b.type || b.whiskey_type || 'Unknown'; acc[t] = (acc[t] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1])[0]?.[0]
      : null;
    const gapContext = dominantBottleType
      ? `The shelf leans toward ${dominantBottleType}, so ${fallbackName} would add contrast from a different lane.`
      : 'The collection does not yet have a strong reference point in this style.';
    return {
      reply: `${fallbackName} is not currently in the collection. ${gapContext} If it is worth tracking, adding it to the Want List will fold it into future gap and pairing recommendations.`,
      updatedEntityContext: { ...entityContext, topicIntent: 'evaluate_recommendation', lastClaimType: 'outside_recommendation', lastEvidenceClass: 'MODERATE', lastConclusion: 'add to want list' },
    };
  }

  // ── EXPLAIN_PAIRING ────────────────────────────────────────────────────────
  if (intent === 'EXPLAIN_PAIRING') {
    if (isSingleModuleMode) return { reply: 'Pairing explanations need at least two active modules. Ask me what to enjoy tonight instead.', updatedEntityContext: entityContext };
    return pairingExplanationEngine(message, context, entityContext);
  }

  // ── DIRECT_RECOMMENDATION ──────────────────────────────────────────────────
  // Handles explicit "what is a good X" / "recommend a X" / "what goes with coffee" style questions.
  // MUST produce a concrete answer even with sparse data. Never return meta-commentary as the main reply.
  if (intent === 'DIRECT_RECOMMENDATION') {
    const targetEntity = classifyTargetEntity(message);

    // Extract request context from message
    const wantsCoffee   = /\b(coffee|espresso|cappuccino)\b/i.test(message);
    const wantsTea      = /\b(tea)\b/i.test(message);
    const wantsSmooth   = /\b(smooth|mild|light|easy|gentle|soft)\b/i.test(message);
    const wantsFull     = /\b(full|strong|bold|heavy|robust|rich)\b/i.test(message);
    const wantsMorning  = /\b(morning|mid-morning|breakfast|early)\b/i.test(message);
    const wantsEvening  = /\b(evening|night|after dinner|nightcap|late)\b/i.test(message);

    // ── Blend/tobacco recommendation ──────────────────────────────────────
    if (targetEntity === 'blend' || targetEntity === 'session' || targetEntity === 'unknown') {
      if (blends.length > 0) {
        // Score blends by request context
        const scored = blends.map((b) => {
          let score = 0;
          const type = (b.blend_type || b.blend_family || '').toLowerCase();
          const strength = (b.strength || '').toLowerCase();
          const logs = smokingLogs.filter((l) => l?.blend_id === b.id || l?.blendId === b.id);
          const lastDate = logs.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
          const daysSinceLast = lastDate ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000) : null;

          // Session history bonus
          if (logs.length > 0) score += 10;
          if (b.rating >= 4) score += 15;
          if (b.is_favorite) score += 10;

          // Coffee/morning profile: Aromatics, Virginias, VaPers, Burley-based score highest
          if (wantsCoffee || wantsMorning) {
            if (type.includes('aromatic')) score += 20;
            if (type.includes('virginia/burley') || type.includes('burley')) score += 18;
            if (type.includes('virginia') && !type.includes('english')) score += 15;
            if (type.includes('virginia/perique')) score += 12;
            if (type.includes('english') || type.includes('balkan') || type.includes('latakia')) score -= 5; // too heavy for morning coffee
          }
          if (wantsTea) {
            if (type.includes('virginia')) score += 20;
            if (type.includes('virginia/perique')) score += 15;
            if (type.includes('aromatic')) score += 10;
          }
          if (wantsSmooth) {
            if (strength === 'mild' || strength === 'mild-medium') score += 20;
            if (type.includes('virginia') || type.includes('aromatic')) score += 10;
            if (strength === 'full') score -= 10;
          }
          if (wantsFull) {
            if (strength === 'full' || strength === 'medium-full') score += 20;
            if (type.includes('english') || type.includes('balkan')) score += 15;
          }
          if (wantsEvening) {
            if (type.includes('english') || type.includes('balkan') || type.includes('latakia')) score += 15;
            if (strength === 'full' || strength === 'medium-full') score += 10;
          }

          return { blend: b, score, logs, daysSinceLast };
        }).sort((a, b) => b.score - a.score);

        const top = scored[0]?.blend;
        const second = scored[1]?.blend;
        const topType = top?.blend_type || top?.blend_family || 'tobacco';
        const secondType = second?.blend_type || second?.blend_family || null;

        let contextLine = '';
        if (wantsCoffee && wantsSmooth) contextLine = 'For a smooth morning coffee smoke, ';
        else if (wantsCoffee) contextLine = 'For pairing with coffee, ';
        else if (wantsMorning) contextLine = 'For a morning session, ';
        else if (wantsSmooth) contextLine = 'For something smooth, ';
        else contextLine = 'Best current pick: ';

        const strengthNote = top?.strength ? ` It sits at ${top.strength.toLowerCase()} strength` : '';
        const typeNote = topType ? ` — a ${topType}` : '';
        const secondLine = second ? ` Second option: ${second.name}${secondType ? ` (${secondType})` : ''}, if you want a different angle.` : '';

        const reply = `${contextLine}${top.name}${typeNote}.${strengthNote}, which should work well without being heavy or demanding.${secondLine}`;
        return {
          reply,
          updatedEntityContext: {
            ...entityContext,
            subject: { id: top.id, name: top.name, type: 'blend' },
            topicIntent: 'recommend_session',
            lastClaimType: 'direct_blend_recommendation',
            lastEvidenceClass: scored[0]?.logs?.length > 2 ? 'MODERATE' : 'WEAK',
            lastConclusion: top.name,
          },
        };
      }

      // No blends at all — give category guidance, not meta-commentary
      const categoryAdvice = wantsCoffee || wantsSmooth || wantsMorning
        ? "For a smooth coffee pairing, a Virginia or Burley-forward blend is the right direction. Something like a mild Virginia flake or a clean Burley mix won't compete with the cup. If you add any blends to your collection, look for one of those families first."
        : "For a tobacco recommendation, a Virginia-based blend is a good all-around starting point — it's versatile, ages well, and suits most times of day. If you have a specific profile in mind, tell me and I can narrow it down.";
      return { reply: categoryAdvice, updatedEntityContext: entityContext };
    }

    // ── Pipe recommendation ────────────────────────────────────────────────
    if (targetEntity === 'pipe') {
      if (pipes.length > 0) {
        const scoredPipes = pipes.map((p) => {
          let score = 0;
          const logs = smokingLogs.filter((l) => l?.pipe_id === p.id || l?.pipeId === p.id);
          const lastDate = logs.map((l) => l?.date || l?.created_date).filter(Boolean).sort().reverse()[0];
          const daysSinceLast = lastDate ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000) : null;
          if (logs.length > 0) score += 10;
          if (daysSinceLast === null || daysSinceLast >= 14) score += 15; // rested
          if (p.is_favorite) score += 10;
          const shape = norm(p.shape || '');
          if (wantsSmooth || wantsMorning || wantsCoffee) {
            // Prefer smaller, shorter shapes for morning/coffee sessions
            if (['billiard', 'apple', 'pot', 'canadian', 'lovat'].includes(shape)) score += 15;
            if (['churchwarden', 'calabash', 'freehand'].includes(shape)) score -= 5;
          }
          return { pipe: p, score, logs, daysSinceLast };
        }).sort((a, b) => b.score - a.score);

        const top = scoredPipes[0]?.pipe;
        const second = scoredPipes[1]?.pipe;
        const shapeNote = top.shape ? ` (${top.shape})` : '';
        const restNote = scoredPipes[0]?.daysSinceLast === null ? ' — never logged, good time to start' : scoredPipes[0]?.daysSinceLast >= 14 ? ` — rested ${scoredPipes[0].daysSinceLast} days` : '';
        const secondLine = second ? ` Second option: ${second.name}${second.shape ? ` (${second.shape})` : ''} if you want a different feel.` : '';
        const reply = `Best current pick: ${top.name}${shapeNote}${restNote}.${secondLine}`;
        return {
          reply,
          updatedEntityContext: {
            ...entityContext,
            subject: { id: top.id, name: top.name, type: 'pipe' },
            topicIntent: 'recommend_session',
            lastClaimType: 'direct_pipe_recommendation',
            lastEvidenceClass: 'MODERATE',
            lastConclusion: top.name,
          },
        };
      }
      return { reply: "For a pipe recommendation — a billiard is the most versatile shape to start with, especially for morning sessions. Medium bowl size keeps things from getting heavy.", updatedEntityContext: entityContext };
    }

    // ── Bottle recommendation ──────────────────────────────────────────────
    if (targetEntity === 'bottle') {
      if (bottles.length > 0) {
        const top = bestOpenBottle(bottles, tastingLogs);
        const second = bottles.find((b) => b.id !== top?.id);
        const typeNote = top?.type || top?.whiskey_type ? ` (${top.type || top.whiskey_type})` : '';
        const secondLine = second ? ` Second option: ${second.name}${second.type || second.whiskey_type ? ` (${second.type || second.whiskey_type})` : ''}.` : '';
        const reply = `Best current pick: ${top.name}${typeNote}. It${tastingLogs.some(l => l.bottle_id === top.id) ? ' has some session history' : ' hasn\'t been logged yet — first tasting would add useful data'}.${secondLine}`;
        return {
          reply,
          updatedEntityContext: {
            ...entityContext,
            subject: { id: top.id, name: top.name, type: 'bottle' },
            topicIntent: 'recommend_session',
            lastClaimType: 'direct_bottle_recommendation',
            lastEvidenceClass: 'MODERATE',
            lastConclusion: top.name,
          },
        };
      }
      return { reply: "For whiskey to pair with a smoke, a lightly peated Scotch or a wheated Bourbon tends to complement tobacco well without dominating. Either makes a strong starting point for the shelf.", updatedEntityContext: entityContext };
    }

    // Generic fallback — should not reach here normally
    return { reply: safeCuratorFallback(context, message), updatedEntityContext: entityContext };
  }

  // ── SESSION_RECOMMENDATION ─────────────────────────────────────────────────
  if (intent === 'SESSION_RECOMMENDATION') {
    try {
      const whiskeyFocused = /\b(whiskey|bourbon|scotch|rye|irish|bottle|pour|dram)\b/i.test(message);
      // Blend/tobacco signals must be checked BEFORE generic pipe/smoke signals
      const blendFocused   = /\b(tobacco|blend|tin|virginia|aromatic|english|burley|latakia|mixture|flake|what.*(smoke|enjoy)|which.*(smoke|blend|tobacco))\b/i.test(message) && !/\b(which pipe|what pipe|pipe should)\b/i.test(message);
      const pipeFocused    = !blendFocused && /\b(pipe|bowl|briar)\b/i.test(message);
      const targetModule   = whiskeyFocused ? 'whiskey' : blendFocused ? 'blend' : pipeFocused ? 'pipe' : 'any';
      const candidates = buildSessionPlan(context, activeModules, targetModule);
      if (!candidates.length) {
        // Sparse data — still give a concrete answer using available collection items
        if (blendFocused && blends.length > 0) {
          const pick = bestTonightBlend(blends, smokingLogs);
          if (pick) return { reply: `Best current pick: ${pick.name}${pick.blend_type ? ` (${pick.blend_type})` : ''}. It is the strongest candidate from the current cellar. Log a session after to start building the pattern.`, updatedEntityContext: { ...entityContext, subject: { id: pick.id, name: pick.name, type: 'blend' }, lastClaimType: 'sparse_blend_recommendation' } };
        }
        if (whiskeyFocused && bottles.length > 0) {
          const pick = bestOpenBottle(bottles, tastingLogs);
          if (pick) return { reply: `Best current pick: ${pick.name}${pick.type ? ` (${pick.type})` : ''}. Open it and log the pour to build up your tasting record.`, updatedEntityContext: { ...entityContext, subject: { id: pick.id, name: pick.name, type: 'bottle' }, lastClaimType: 'sparse_bottle_recommendation' } };
        }
        if (pipes.length > 0) {
          const pick = bestTonightPipe(pipes, smokingLogs, blends);
          if (pick) return { reply: `Best current pick: ${pick.name}${pick.shape ? ` (${pick.shape})` : ''}. It is the most rested pipe in rotation right now.`, updatedEntityContext: { ...entityContext, subject: { id: pick.id, name: pick.name, type: 'pipe' }, lastClaimType: 'sparse_pipe_recommendation' } };
        }
        // Truly nothing — still give useful guidance, not meta-commentary
        return { reply: "Add a few items to your collection and I can make specific recommendations. For now: a mild Virginia or Burley blend is the best all-around starting point for daytime sessions, especially with coffee.", updatedEntityContext: entityContext };
      }
      const top = candidates[0];
      const second = candidates[1];
      const { direct, insight } = buildSessionRecommendation(top, second, top.reason);
      const entityKey = { bottle: 'bottle', pipe: 'pipe', blend: 'blend' }[top.itemType];
      const newCtx = entityKey
        ? {
            ...entityContext,
            subject: { id: top.item?.id, name: top.item?.name, type: entityKey },
            topicIntent: 'recommend_session',
            lastClaimType: 'session_recommendation',
            lastEvidenceClass: 'MODERATE',
            lastConclusion: top.reason,
            rankedCandidates: candidates.map((c) => ({ id: c.item?.id, name: c.item?.name || c.title, type: c.itemType, reason: c.reason })),
            rankedCursor: 0,
          }
        : entityContext;
      const reply = structureResponse({ direct, insight });
      return { reply, updatedEntityContext: newCtx };
    } catch (err) {
      console.error('[Curator][SESSION_RECOMMENDATION]', { error: String(err), dataCounts });
      return { reply: 'I can see strong directions for tonight, even if the session history is still thin. The best move is to open something that has not been logged yet to build clearer signals.', updatedEntityContext: entityContext };
    }
  }

  // ── RESTOCK_ADVICE ─────────────────────────────────────────────────────────
  if (intent === 'RESTOCK_ADVICE') {
    try {
      const tracked = acquisitionItems.find((i) => {
        const s = norm(i.status || i.category || '');
        return s === 'restock' || s === 'shopping_list' || s === 'wishlist';
      });
      if (tracked) return { reply: `${tracked.name} ${pickRandom(confidentPhrases)} — it is already flagged for action.`, updatedEntityContext: { ...entityContext, lastEvidenceClass: 'STRONG', lastConclusion: 'already tracked' } };
      const allLow = blends.filter((b) => {
        const oz = typeof b.quantity_oz === 'number' ? b.quantity_oz : typeof b.total_oz === 'number' ? b.total_oz : null;
        return oz !== null && oz <= 2.0;
      }).sort((a, b) => (a.quantity_oz || a.total_oz || 0) - (b.quantity_oz || b.total_oz || 0));
      const lowBlend = allLow[0];
      const secondLow = allLow[1];
      if (lowBlend) {
        const nextLine = secondLow ? ` After that, ${secondLow.name} is running thin as well.` : '';
        return { reply: `${lowBlend.name} needs restocking — active rotation and depleting stock make it the priority.${nextLine}`, updatedEntityContext: { ...entityContext, subject: { id: lowBlend.id, name: lowBlend.name, type: 'blend' }, topicIntent: 'restock_advice', lastEvidenceClass: 'STRONG', lastClaimType: 'restock_recommendation', lastConclusion: 'restock' } };
      }
      return { reply: 'Inventory is healthy across active rotation items. When levels do drop, this will be the first signal.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
    } catch (err) {
      console.error('[Curator][RESTOCK_ADVICE]', { error: String(err), dataCounts });
      return { reply: 'I was not able to analyze restock signals cleanly. The Want List is the best place to prioritize purchases in the meantime.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
    }
  }

  // ── GAP_ANALYSIS ───────────────────────────────────────────────────────────
  if (intent === 'GAP_ANALYSIS') {
    try {
      const { gap, direction } = biggestGapWithDirectionality(blends, bottles, activeModules);
      const reply = buildGapAnalysis(gap, direction);
      return {
        reply,
        updatedEntityContext: { ...entityContext, topicIntent: 'gap_analysis', lastClaimType: 'gap_analysis', lastEvidenceClass: 'MODERATE', lastConclusion: gap },
      };
    } catch (err) {
      console.error('[Curator][GAP_ANALYSIS]', err);
      const { gap, evidenceClass } = fallbackGapAnalysis(context);
      const reply = buildGapAnalysis(gap, 'unknown');
      return {
        reply,
        updatedEntityContext: { ...entityContext, topicIntent: 'gap_analysis', lastClaimType: 'gap_analysis', lastEvidenceClass: evidenceClass, lastConclusion: gap },
      };
    }
  }

  // ── PIPE_REASSIGNMENT_ANALYSIS ─────────────────────────────────────────────
  if (intent === 'PIPE_REASSIGNMENT_ANALYSIS') {
    try {
      const usageAll = buildPipeUsage(pipes, smokingLogs, blends);
      if (!usageAll.length) {
        return { reply: 'Not enough data yet to rank reassignment candidates. Add some pipes and log sessions and the picture will become clear quickly.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
      }
      const scored = usageAll
        .filter((p) => p.sessionCount >= 1)
        .map((p) => {
          const currentFocus = norm(p.focus?.[0] || p.specialization || '');
          const dominantFamily = norm(p.dominantFamily || '');
          const mismatch = currentFocus && dominantFamily && !dominantFamily.includes(currentFocus) && !currentFocus.includes(dominantFamily);
          const ratio = p.sessionCount > 0 ? p.dominantCount / p.sessionCount : 0;
          return { ...p, mismatch, ratio };
        })
        .sort((a, b) => {
          if (a.mismatch !== b.mismatch) return a.mismatch ? -1 : 1;
          return b.ratio - a.ratio;
        });

      const candidate = scored[0] || usageAll.sort((a, b) => (b.dominantCount / (b.sessionCount || 1)) - (a.dominantCount / (a.sessionCount || 1)))[0];

      if (!candidate) {
        return { reply: 'Session history is not deep enough yet to make a confident reassignment call. Log more sessions across the collection and the signal will sharpen.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
      }

      const evidence = candidate.evidence || evaluateEvidenceStrength({ sessionCount: candidate.sessionCount, dominantCount: candidate.dominantCount });
      const currentFocusLabel = candidate.focus?.[0] || candidate.specialization || 'its current designation';
      const targetFamily = candidate.dominantFamily || 'a different family';
      const qualifier = evidenceQualifier(evidence.evidenceClass);

      const { direct, reasoning, nextStep } = buildReassignmentCandidate(
        candidate,
        targetFamily,
        currentFocusLabel,
        evidence.evidenceClass
      );

      const rankedNarratives = scored.slice(0, 5).map((p) => {
        const pEvidence = p.evidence || evaluateEvidenceStrength({ sessionCount: p.sessionCount, dominantCount: p.dominantCount });
        const pTargetFamily = p.dominantFamily || 'a different family';
        return {
          id: p.id,
          name: p.name,
          type: 'pipe',
          dominantFamily: pTargetFamily,
          evidenceClass: pEvidence.evidenceClass,
          sessionCount: p.sessionCount,
        };
      });

      const reply = structureResponse({ direct, reasoning, nextStep });
      const newAnalysisCtx = {
        type: 'pipe_reassignment',
        excludedIds: [],
        lastResults: rankedNarratives,
        lastIndex: 0,
      };
      return {
        reply,
        updatedEntityContext: {
          ...entityContext,
          subject: { id: candidate.id, name: candidate.name, type: 'pipe' },
          topicIntent: 'collection_analysis',
          lastClaimType: 'reassignment_recommendation',
          lastEvidenceClass: evidence.evidenceClass,
          lastConclusion: `reassign ${candidate.name} to ${targetFamily}`,
          rankedCandidates: rankedNarratives,
          rankedCursor: 0,
        },
        newAnalysisContext: newAnalysisCtx,
      };
    } catch (err) {
      console.error('[Curator][PIPE_REASSIGNMENT_ANALYSIS]', { error: String(err), dataCounts });
      return { reply: 'I can see early signals in the session data, but the pattern is not yet solid enough for a firm reassignment call. Log a few more sessions across the collection and the direction will sharpen considerably.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'WEAK' } };
    }
  }

  // ── COLLECTION_ANALYSIS ────────────────────────────────────────────────────
  if (intent === 'COLLECTION_ANALYSIS') {
    try {
      const candidate = mostRedundantPipe(pipes, smokingLogs, blends);
      if (!candidate) return { reply: noDataResponses.sparse, updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
      const { direct, reasoning, nextStep } = buildRedundancyFinding(
        candidate,
        candidate.shape || 'same shape',
        candidate.sessionCount || 0,
        candidate.evidence?.evidenceClass || 'WEAK'
      );
      const reply = structureResponse({ direct, reasoning, nextStep });
      return {
        reply,
        updatedEntityContext: { ...entityContext, subject: { id: candidate.id, name: candidate.name, type: 'pipe' }, topicIntent: 'collection_analysis', lastClaimType: 'redundancy_recommendation', lastEvidenceClass: candidate.evidence?.evidenceClass || 'WEAK', lastConclusion: `${candidate.name} is most redundant` },
      };
    } catch (err) {
      console.error('[Curator][COLLECTION_ANALYSIS]', { error: String(err), dataCounts });
      return { reply: 'I was not able to rank redundancy cleanly from the current data. Log more sessions and shape metadata will clarify which pipes are truly earning their place in crowded lanes.', updatedEntityContext: { ...entityContext, lastEvidenceClass: 'INSUFFICIENT' } };
    }
  }

  // ── GLOBAL FALLBACK (PATCH 4)
  return { reply: safeCuratorFallback(context, message), updatedEntityContext: entityContext };
}

export default function ExpertTobacconistChat({
  preFillMessage,
  onPreFillConsumed,
  collectionContext,
  onRecordsChanged,
  isSingleModuleMode = false,
  activeModules = {},
  initialEntityContext = null,
  initialImportBatchContext = null,
  initialCollectionHealthType = null,
  initialPrompt = "",
  userEmail = '',
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [entityContext, setEntityContext] = useState({});
  const [analysisContext, setAnalysisContext] = useState(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const cancelRef = useRef(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const sessionIdRef = useRef(null);
  const persistedRef = useRef(new Set());
  const lastActionRunRef = useRef(null);
  const storageCacheRef = useRef(null);
  const { applyActions, undoMessage, runUndo } = useCuratorRecordProposals({
    setMessages,
    setEntityContext,
    lastActionRunRef,
    onRecordsChanged,
  });

  const updateMessage = useCallback((messageId, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, ...patch } : m)));
  }, [setMessages]);

  useEffect(() => {
    if (initialEntityContext) {
      const { id, name, type, ownershipHint, structuredIssueContext } = initialEntityContext;
      if (name) {
        setEntityContext((prev) => ({
          ...prev,
          subject: { id, name, type },
          topicIntent: ownershipHint === 'owned' ? 'evaluate_owned_item' : ownershipHint === 'external' ? 'evaluate_recommendation' : null,
          lastEvidenceClass: null,
          lastClaimType: null,
          lastConclusion: null,
          relatedEntities: [],
          rankedCandidates: [],
          rankedCursor: 0,
          // Preserve structured issue context so sendMessage can use it for diagnostic routing
          structuredIssueContext: structuredIssueContext || null,
        }));
      }
    }
  }, [initialEntityContext]);

  const starterPrompts = isSingleModuleMode ? STARTER_PROMPTS_SINGLE : STARTER_PROMPTS_MULTI;
  const canSend = useMemo(() => !!input.trim() && !isSending, [input, isSending]);

  const continueAnalysis = (ctx) => {
    if (!ctx || !ctx.lastResults || ctx.lastResults.length === 0) return null;
    const nextIdx = (ctx.lastIndex || 0) + 1;
    if (nextIdx >= ctx.lastResults.length) {
      return { reply: 'After that, the signal drops off. I don\'t see another candidate that I\'d treat seriously without more logging.' };
    }
    const next = ctx.lastResults[nextIdx];
    const newCtx = { ...ctx, lastIndex: nextIdx };
    setAnalysisContext(newCtx);
    return {
      reply: `${next.name} would be next. The signal is weaker here, but it's where usage starts to diverge from the current role. Log a few more sessions and the picture will sharpen.`,
      updatedEntityContext: entityContext,
      newAnalysisContext: newCtx,
    };
  };

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending]);

  // Restore the thread this collector was last using, so a reload continues it.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (!sessionIdRef.current) {
          const stored = typeof window !== 'undefined' ? window.localStorage.getItem('ck_curator_thread') : null;
          sessionIdRef.current = stored || `curator-${Date.now()}`;
          if (typeof window !== 'undefined') window.localStorage.setItem('ck_curator_thread', sessionIdRef.current);
        }
        const response = await base44.functions.invoke('curatorConversationHistory', {
          session_id: sessionIdRef.current,
          limit: 16,
        });
        try {
          const locationRows = await base44.entities.StorageLocation.filter({});
          const locations = Array.isArray(locationRows) ? locationRows : locationRows?.items || [];
          storageCacheRef.current = locations.filter(
            (row) => !userEmail || !row?.created_by || row.created_by === userEmail
          );
        } catch {
          storageCacheRef.current = [];
        }
        const restored = response?.data?.messages || [];
        if (!cancelled && restored.length > 0) {
          setMessages((prev) => (prev.length > 0 ? prev : restoreAppGuidance(restored, activeModules).map((m, index) => ({
            id: `restored-${index}`,
            role: m.role,
            content: m.content,
            recordLinks: m.recordLinks,
            restored: true,
          }))));
        }
      } catch {
        // History is additive; a failure must never block the chat.
      } finally {
        if (!cancelled) setHistoryLoaded(true);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  // Persist each new turn once, so the conversation survives navigation.
  useEffect(() => {
    if (!historyLoaded) return;
    const pending = messages.filter((m) => !m.restored && !persistedRef.current.has(m.id));
    if (pending.length === 0) return;
    pending.forEach((m) => {
      persistedRef.current.add(m.id);
      try {
        const request = base44?.functions?.invoke?.('persistCuratorMessage', {
          session_id: sessionIdRef.current,
          role: m.role,
          content: m.content,
          message_index: messages.findIndex((entry) => entry.id === m.id),
        });
        if (request && typeof request.catch === 'function') request.catch(() => {});
      } catch {
        // Persistence is best-effort; the live conversation never depends on it.
      }
    });
  }, [messages, historyLoaded]);

  useEffect(() => {
    if (preFillMessage) {
      setInput(preFillMessage);
      onPreFillConsumed?.();
      // Don't auto-focus on preFill — iOS won't show keyboard without a user gesture
    }
  }, [preFillMessage, onPreFillConsumed]);

  /**
   * Determines if this query should go to the LLM.
   * The LLM is the PRIMARY engine for all intelligence queries.
   * The local rule engine only handles simple structural operations (corrections, constraints, follow-ups).
   */
  function needsLLM(text, intent) {
    // Local rule engine handles these specific intents reliably
    // COLLECTION_IMPACT always goes to LLM — it has named blends and needs domain reasoning
  if (intent === 'COLLECTION_IMPACT') return true;

    // FOLLOW_UP with a substantive query body (replacement/impact/comparison) must go to LLM.
    // The FOLLOW_UP classifier fires on "it/this/that" but replacement queries like
    // "I am replacing X with Y, what effect does it have" should NOT be handled locally.
    if (intent === 'FOLLOW_UP') {
      const replacementOrImpact = /replacing|replace|swap|switching|removing|adding|substitut|effect|impact|change|affect|difference/i.test(text);
      if (replacementOrImpact) return true;
    }

    if (['USER_CORRECTION', 'FOLLOW_UP_CONSTRAINT', 'FOLLOW_UP_NEXT_CANDIDATE', 'FOLLOW_UP'].includes(intent)) return false;

    // UNKNOWN intent with collection-analysis keywords → send to LLM (not local fallback)
    if (intent === 'UNKNOWN') return true;

    // Everything else goes to LLM for premium-quality answers
    // This covers: similarity, purchase, value, inventory, session, gap, pairing, redundancy, ranking, lineup, etc.
    return true;
  }

  // Bound remote inference so an unresponsive backend cannot lock the chat indefinitely.
  // The shared wrapper always resolves, so a timeout becomes an honest message.
  const invokeCuratorWithTimeout = async (prompt, fallback) => {
    const result = await invokeCuratorRequest({
      prompt,
      invoke: (value) => base44.functions.invoke('invokeCuratorLLM', { prompt: value }),
    });
    if (result.ok) return { data: { result: result.text } };
    // A verified local answer can still be useful, but don't hide an access failure.
    if (fallback && ['RATE_LIMITED', 'INTEGRATION_CREDIT_EXHAUSTED', 'TIMEOUT', null].includes(result.category ?? null)) {
      return { data: { result: fallback }, localFallback: true };
    }
    return { failure: result };
  };

  const sendMessage = useCallback(async (override) => {
    const text = (typeof override === 'string' ? override : input).trim();
    if (!text || isSending) return;
    cancelRef.current = false;
    setIsSending(true);
    const userMsgId = `user-${Date.now()}`;
    setMessages((prev) => [...prev, { id: userMsgId, role: 'user', content: text }]);
    setInput('');
    try {
      // ── Answers to a proposal — "apply the second option", "keep the existing
      // classification", "apply everything except the storage change", "undo the
      // last change". Resolved against the actions Curator last presented, so a
      // conversational reply maps onto the same action identifiers the card
      // holds instead of being guessed at by a model. ──
      const pending = [...messages].reverse().find((m) => Array.isArray(m.actions) && m.actions.length > 0);
      const reference = resolveActionReference(text, {
        actions: pending?.actions || [],
        selections: pending?.actionSelections || {},
        alternatives: pending?.actionAlternatives || {},
      });

      if (reference.kind !== 'none' && reference.kind !== 'undo') {
        const replyId = `assistant-${Date.now()}`;

        if (reference.kind === 'explain' || reference.kind === 'clarify') {
          setMessages((prev) => [...prev, { id: replyId, role: 'assistant', content: reference.message }]);
          return;
        }

        if (reference.kind === 'records') {
          const links = (pending?.actions || [])
            .filter((action) => (reference.actionIds || []).includes(action.id))
            .flatMap((action) => action.recordLinks || []);
          setMessages((prev) => [...prev, { id: replyId, role: 'assistant', content: reference.message, recordLinks: links }]);
          return;
        }

        if (pending && reference.selections) {
          updateMessage(pending.id, { actionSelections: reference.selections });
        }
        if (pending && reference.alternativeId && (reference.actionIds || []).length === 1) {
          updateMessage(pending.id, {
            actionAlternatives: { ...(pending.actionAlternatives || {}), [reference.actionIds[0]]: reference.alternativeId },
          });
        }

        if (reference.kind === 'apply') {
          const explicit = (pending?.actions || []).filter((action) => (
            reference.selections?.[action.id] && action.confirmation === 'explicit'
          ));
          if (explicit.length > 0) {
            setMessages((prev) => [...prev, {
              id: replyId,
              role: 'assistant',
              content: `${explicit.map((action) => action.title).join(', ')} ${explicit.length === 1 ? 'is' : 'are'} hard to reverse, so it needs the acknowledgement in the card above before I apply it.`,
            }]);
            return;
          }

          const outcome = await applyActions(pending, { selections: reference.selections });
          const completed = outcome?.completed || 0;
          const failed = outcome?.failed || 0;
          setMessages((prev) => [...prev, {
            id: replyId,
            role: 'assistant',
            content: completed > 0
              ? `Done — ${completed} change${completed === 1 ? '' : 's'} applied${failed > 0 ? `, ${failed} could not be applied` : ''}. You can undo it from the card above.`
              : 'Nothing was changed. The card above says why.',
          }]);
          return;
        }

        setMessages((prev) => [...prev, { id: replyId, role: 'assistant', content: reference.message }]);
        return;
      }

      // Blend-first coverage, rather than repeating independent pipe top fives.
      if (isBlendCoverageRequest(text) && !detectPurchaseBoundaryRequest(text)) {
        if (!activeModules?.pipekeeper) {
          setMessages(prev=>[...prev,{id:`assistant-${Date.now()}`,role:'assistant',content:'PipeKeeper is not enabled for this account.'}]);
          return;
        }
        try {
          const account=await base44.auth.me();
          const data=await loadStrategyRecords(base44.entities,account,activeModules,'pipekeeper');
          const prefs=await getCanonicalUserProfile({userId:account.id,userEmail:account.email});
          const result=runReport('blend-coverage',buildReportContext({data,userProfile:withSpecializationGoal(catalogPreferences(account,prefs?.profile),text)}));
          if(cancelRef.current)return;
          const rows=result.tables.find(t=>t.id==='every-blend')?.rows||[];
          const scenarios=result.tables.find(t=>t.id==='coverage-scenarios')?.rows||[];
          const groups=result.tables.find(t=>t.id==='identical-top-five')?.rows||[];
          const concentration=result.tables.find(t=>t.id==='ranking-concentration')?.rows||[];
          const evidenceRows=result.tables.find(t=>t.id==='catalog-evidence-review')?.rows||[];
          const goalOptions=result.tables.find(t=>t.id==='goal-alternatives')?.rows||[];
          const strategyRoles=result.tables.find(t=>t.id==='strategy-role-review')?.rows||[];
          const clean=v=>String(v??'—').replace(/[|\r\n]/g,' ');
          const content=result.empty||['### Blend Coverage & Specialization Review',result.insights.map(i=>i.text).join(' '),'**Every blend record:** highest modeled association, including ties, with historical frequency kept separate. The full report includes the nearest top-five score gap and physical evidence.','| Blend | Coverage | Highest modeled pipe record | Score | Alternate catalog view |\n|---|---|---|---|---|\n'+rows.map(r=>'| '+[r.name,r.category,r.bestPipe,r.score==null?'Not evaluated':r.score.toFixed(1),r.secondary].map(clean).join(' | ')+' |').join('\n'),'### Strategy-informed category review',strategyRoles.length?strategyRoles.map(r=>'- **'+clean(r.name)+'**: '+clean(r.status)+'; '+clean(r.candidate)+'; '+clean(r.coverage)+' compatible category records; '+clean(r.review)).join('\n'):'No verified category-role alternatives established.','### Ranking concentration',concentration.length?concentration.slice(0,6).map(r=>'- '+clean(r.name)+': '+r.topThree+' top-three lists; '+r.topFive+' top-five lists').join('\n'):'No evaluated ranking positions.','### Duplicate ranking groups and hypothetical classifications',groups.length?groups.map(g=>'- **'+clean(g.name)+'**: '+clean(g.status)+'. '+clean(g.scenarioReview)+'. '+clean(g.physicalEvidence)).join('\n'):'No identical top-five groups.',scenarios.length?scenarios.map(s=>'- **'+clean(s.name)+'**: '+clean(s.from)+' → '+clean(s.to)+'; additional represented records: '+clean(s.gained)+'. '+s.evidence).join('\n'):'No no-loss, evidence-supported catalog changes established. Review the full report for the group evidence.',evidenceRows.length?'### Records to verify\n'+evidenceRows.slice(0,3).map(r=>'- **'+clean(r.name)+'**: '+clean(r.recordedValues)+'; '+clean(r.issues)+'; unavailable: '+clean(r.missing)).join('\n')+'\nSee the full register for all flagged entries.':'',goalOptions.length?'### Goal comparisons\n'+goalOptions.map(o=>'- **'+clean(o.goal)+'** ('+clean(o.selected)+'): '+clean(o.name)+' → '+clean(o.to)+'; '+clean(o.tradeoff)).join('\n'):'',result.disclosures.join(' ')].filter(Boolean).join('\n\n');
          const actions=scenarios.filter(s=>s.approvalEligible).slice(0,1).flatMap(s=>{
            const pipe=data.pipes.find(p=>p.id===s.id);
            const [action]=buildSpecializationActions({pipe,review:{alternatives:[{classification:s.to,confidence:'low',basis:'independent catalog scenario',rationale:s.evidence}]}});
            if(!action)return [];
            action.title='Review catalog classification for '+s.name;
            action.defaultSelected=false;
            action.targets[0].expected={focus:s.expected};
            action.targets[0].patch={focus:s.next};
            action.alternatives=action.alternatives.map(a=>({...a,patch:{focus:s.next}}));
            return [action];
          });
          setMessages(prev=>[...prev,{id:`assistant-${Date.now()}`,role:'assistant',content,report:{reportId:'blend-coverage',title:result.title,route:'/ReportingCenter?report=blend-coverage&module=pipekeeper'+(parseSpecializationGoal(text)?'&goal='+parseSpecializationGoal(text):'')},...(actions.length?{actions,actionState:'idle',actionResult:null,...initialActionState(actions)}:{})}]);
        } catch {
          if(!cancelRef.current)setMessages(prev=>[...prev,{id:`assistant-${Date.now()}`,role:'assistant',content:'I could not retrieve or evaluate the complete collection. Please retry.',retryText:text}]);
        }
        return;
      }


      const classificationScope = collectionClassificationScope(text);
      if (classificationScope && !detectPurchaseBoundaryRequest(text)) {
        try {
          const profile = await base44.auth.me();
          const scope = classificationScope.length ? classificationScope : Object.keys(activeModules || {}).filter(key => activeModules[key]);
          const requested = scope.filter(key => activeModules?.[key]);
          const data = await Promise.all(requested.map(key => loadStrategyRecords(base44.entities, profile, activeModules, key)));
          if (cancelRef.current) return;
          const preferences = requested.includes("pipekeeper") ? await getCanonicalUserProfile({userId:profile.id,userEmail:profile.email}) : null;
          const catalogData=Object.assign({}, ...data,{userProfile:withSpecializationGoal(catalogPreferences(profile,preferences?.profile),text)});
          const review = buildCollectionClassificationReview(catalogData, scope, activeModules);
          let actions = review.actions;
          if (requested.includes('pipekeeper')) {
            const coverage=runReport('blend-coverage',buildReportContext({data:catalogData,userProfile:catalogData.userProfile}));
            if(!coverage.empty){
              const scenarios=coverage.tables.find(t=>t.id==='coverage-scenarios')?.rows||[];
              const dupes=coverage.tables.find(t=>t.id==='identical-top-five')?.rows||[];
              const gaps=coverage.tables.find(t=>t.id==='underrepresented-blends')?.rows||[];
              review.content+='\n\n### Blend-first coverage and redundant rankings\n'+coverage.insights.map(i=>i.text).join(' ')+'\n\n'+(dupes.length?dupes.map(r=>'- '+r.name+': '+r.status).join('\n'):'No identical top-five groups.')+'\n\n'+(gaps.length?'Outside top fives: '+gaps.map(r=>r.name+' ('+r.bestPipe+'; '+r.score+'/10)').join('; '):'No evaluated blend is outside every top five.')+'\n\n'+(scenarios.length?scenarios.map(r=>'- '+r.name+': '+r.from+' → '+r.to+'; additional represented records: '+r.gained+'. '+r.evidence).join('\n'):'No evidence-backed no-loss coverage changes established.')+'\n\nOpen Blend Coverage & Specialization Review under Reports for all records and component evidence.';
              const roleRows=coverage.tables.find(t=>t.id==='strategy-role-review')?.rows||[];
              if(roleRows.length)review.content+='\n\n### Strategy-informed category review\n'+roleRows.map(r=>'- **'+r.name+'**: '+r.status+'; '+r.candidate+'; '+r.coverage+' compatible category records; '+r.review).join('\n');
              const options=coverage.tables.find(t=>t.id==='goal-alternatives')?.rows||[];
              if(options.length)review.content+='\n\n### Goal comparisons\n'+options.map(o=>'- **'+o.goal+'** ('+o.selected+'): '+o.name+' → '+o.to+'; '+o.tradeoff).join('\n');
              if(requested.includes('pipekeeper')){
                // Collection-wide pipe actions always follow the selected goal and the common catalog evidence guards. Other modules keep their original actions.
                actions=[...actions.filter(a=>a.module!=='pipekeeper'),...scenarios.filter(s=>s.approvalEligible).slice(0,1).flatMap(s=>{
                  const pipe=catalogData.pipes.find(p=>p.id===s.id);
                  const [action]=buildSpecializationActions({pipe,review:{alternatives:[{classification:s.to,confidence:'low',basis:'independent catalog scenario',rationale:s.evidence}]}});
                  if(!action)return [];
                  action.title='Review catalog classification for '+s.name;
                  action.defaultSelected=false;action.targets[0].expected={focus:s.expected};action.targets[0].patch={focus:s.next};
                  action.alternatives=action.alternatives.map(a=>({...a,patch:{focus:s.next}}));return [action];
                })];
              }
            }
          }
          setEntityContext(prev => ({ ...prev, subject: null, topicIntent: 'collection_classification' }));
          setMessages(prev => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: review.content,
            ...(actions.length ? { actions, actionState: 'idle', actionResult: null, ...initialActionState(actions) } : {}) }]);
        } catch {
          if (!cancelRef.current) setMessages(prev => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant',
            content: 'I could not retrieve the full collection for this review. I will not infer collection-wide results from partial records. Please retry.', retryText: text }]);
        }
        return;
      }

      // ── Routed requests: reversals, boundary refusals, reports, record changes ──
      const routed = routeCuratorRequest({
        text,
        collections: {
          Pipe: collectionContext?.pipes || [],
          TobaccoBlend: collectionContext?.blends || [],
          Cigar: collectionContext?.cigars || [],
          Bottle: collectionContext?.bottles || [],
          Wine: collectionContext?.wines || [],
        },
        storageLocations: storageCacheRef.current || [],
        enabledModules: activeModules || {},
        context: {
          ...collectionContext,
          activeModules,
          importBatchContext: initialImportBatchContext,
          collectionHealth: initialCollectionHealthType ? { type: initialCollectionHealthType, prompt: initialPrompt } : null,
        },
      });

      if (routed.kind === 'proposal') {
        const proposals = Array.isArray(routed.proposals) && routed.proposals.length > 0
          ? routed.proposals
          : [routed.proposal];
        const actions = buildActionsFromProposals(proposals, { storageLocations: routed.storageLocations || storageCacheRef.current || [] });
        setMessages((prev) => [...prev, {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: routed.content,
          actions,
          actionState: 'idle',
          actionResult: null,
          ...initialActionState(actions),
        }]);
        return;
      }

      if (routed.kind === 'undo') {
        const lastApplied = [...messages].reverse().find((m) => m.actionRunIds?.length);
        const undoMessageId = `assistant-${Date.now()}`;
        setMessages((prev) => [...prev, {
          id: undoMessageId,
          role: 'assistant',
          content: lastApplied || lastActionRunRef.current
            ? 'Reversing that change now.'
            : 'There is no change from this conversation to reverse.',
        }]);
        if (lastApplied || lastActionRunRef.current) {
          await runUndo(lastApplied?.id || undoMessageId, lastApplied?.actionRunIds?.[0] || lastActionRunRef.current);
        }
        return;
      }

      if (routed.kind === 'message') {
        let content=routed.content;
        if(routed.report?.reportId==="strategy"){
          try {
            const profile=await base44.auth.me();
            const full=await loadStrategyRecords(base44.entities,profile,activeModules,routed.report.module);
            content=buildConversationalReport({...full,userProfile:profile,activeModules,strategyComplete:true},routed.report);
          } catch {
            // The provisional response explicitly discloses incomplete coverage.
          }
        }
        setMessages((prev) => [...prev, {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content,
          report: routed.report || null,
          recordLinks: routed.recordLinks || [],
        }]);
        return;
      }

      // ── Conversation state: detect rejections and references ──────────────
      // Before processing, check if the user is rejecting a previous
      // recommendation ("the jumbo is too bulky") or referencing one ("that
      // one"). This updates the conversation state so the LLM and local
      // handlers have the full context.
      const allCollectionItems = [
        ...(collectionContext?.pipes || []),
        ...(collectionContext?.blends || []),
        ...(collectionContext?.bottles || []),
        ...(collectionContext?.wines || []),
        ...(collectionContext?.cigars || []),
      ];
      const existingRecommendations = Array.isArray(entityContext?.recommendations) ? entityContext.recommendations : [];
      const rejection = detectRejection(text, existingRecommendations, allCollectionItems);
      let effectiveEntityContext = entityContext;
      if (rejection) {
        effectiveEntityContext = {
          ...entityContext,
          rejectedItems: [
            ...(Array.isArray(entityContext?.rejectedItems) ? entityContext.rejectedItems : []),
            { name: rejection.rejectedItemName, reason: rejection.reason },
          ],
          preferences: rejection.newPreference
            ? { ...(entityContext?.preferences || {}), [rejection.newPreference]: 'high' }
            : (entityContext?.preferences || {}),
        };
        setEntityContext(effectiveEntityContext);
      }

      // ── Diagnostic intent check (MUST run before LLM routing) ──────────────
      // Intercepts collection issue labels (e.g., "Wines Without a Drinking Window")
      // so they are never misrouted to the LLM as product/blend name lookups.
      const diagnosticIntent = classifyDiagnosticIntent(text, effectiveEntityContext?.structuredIssueContext);
      if (diagnosticIntent) {
        const wines = Array.isArray(collectionContext?.wines) ? collectionContext.wines : [];
        const diagnosticReply = buildWineDiagnosticResponse(diagnosticIntent, wines);
        if (diagnosticReply) {
          const fixActions = diagnosticReply.fix
            ? buildDrinkingWindowActions(diagnosticReply.fix, wines)
            : [];
          setMessages((prev) => [
            ...prev,
            {
              id: `assistant-${Date.now()}`,
              role: 'assistant',
              content: diagnosticReply.text,
              ...(fixActions.length > 0
                ? { actions: fixActions, actionState: 'idle', actionResult: null, ...initialActionState(fixActions) }
                : {}),
            },
          ]);
          return;
        }
        // diagnosticReply is null for non-wine diagnostic types (pipes, whiskey, etc.)
        // Fall through to LLM which has diagnostic guardrails in its prompt.
      }

      const intent = classifyIntent(text);
      const deterministic = answerCuratorDeterministicQuery(text, collectionContext, effectiveEntityContext, activeModules);
      if (deterministic?.handled) {
        setMessages((prev) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: deterministic.reply }]);
        return;
      }
      const specializationQuery = isPipeSpecializationQuery(text);
      const specializationPipe = specializationQuery
        ? resolveSpecializationPipe(text, collectionContext.pipes || [], effectiveEntityContext)
        : null;
      if (specializationQuery) {
        effectiveEntityContext = {
          ...effectiveEntityContext,
          subject: specializationPipe
            ? { id: specializationPipe.id, name: specializationPipe.name, type: 'pipe' }
            : null,
          topicIntent: 'pipe_specialization',
        };
        setEntityContext(effectiveEntityContext);
      }
      const useLLM = specializationQuery || isWinePairingRecommendation(text) || needsLLM(text, intent);

      if (useLLM) {
        // Use LLM for domain-knowledge queries (similarity, external products, comparison, etc.)
        const llmPrompt = buildLLMPrompt(text, collectionContext, messages, effectiveEntityContext);
        const fallback = isWinePairingRecommendation(text)
          ? answerNamedWinePairing(text, { ...collectionContext, activeModules })
          : null;
        const response = await invokeCuratorWithTimeout(llmPrompt, fallback);
        if (cancelRef.current) return;
        if (response.failure) {
          setMessages((prev) => [...prev, {
            id: `assistant-${Date.now()}`, role: 'assistant',
            content: describeCuratorFailure(response.failure),
            ...(response.failure.retryable !== false ? { retryText: text } : {}),
          }]);
          return;
        }
        const llmReply = typeof response?.data === 'string'
          ? response.data
          : response?.data?.result || response?.data?.text || response?.data?.content || String(response?.data || '');
        const cleanReply = llmReply.trim() || 'Curator’s AI service returned an empty response. Please try again later.';
        // Extract recommendations from the LLM response and store in conversation state
        const extractedRecs = extractRecommendationsFromResponse(cleanReply, collectionContext);
        // Update entity context with named product and extracted recommendations
        if (!diagnosticIntent && !specializationQuery) {
          const namedProductMatch = text.match(/\b([A-Z][a-zA-Z]+(?:\s+[A-Z&][a-zA-Z']+){1,4})\b/g);
          setEntityContext((prev) => ({
            ...prev,
            ...(namedProductMatch?.[0] ? {
              subject: { name: namedProductMatch[0], type: 'external', id: null },
              topicIntent: 'similarity_query',
              lastClaimType: 'llm_recommendation',
              lastEvidenceClass: 'STRONG',
            } : {}),
            recommendations: extractedRecs.length > 0
              ? extractedRecs
              : (Array.isArray(prev.recommendations) ? prev.recommendations : []),
            rejectedItems: Array.isArray(prev.rejectedItems) ? prev.rejectedItems : [],
          }));
        }
        const specializationReview = specializationQuery && specializationPipe
          ? buildSpecializationReview({
              pipe: specializationPipe,
              smokingLogs: collectionContext?.smokingLogs || [],
              blends: collectionContext?.blends || [],
            })
          : null;
        const specializationActions = specializationReview
          ? buildSpecializationActions({ pipe: specializationPipe, review: specializationReview })
          : [];
        setMessages((prev) => [...prev, {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: cleanReply,
          ...(specializationActions.length > 0
            ? { actions: specializationActions, actionState: 'idle', actionResult: null, ...initialActionState(specializationActions) }
            : {}),
        }]);
        return;
      }

      // Rule-based engine for collection-specific queries
      const targetEntity = classifyTargetEntity(text);
      const result = answerQuestion(text, collectionContext, { ...effectiveEntityContext, analysisContext }, isSingleModuleMode, activeModules, continueAnalysis);

      // null result means the local engine couldn't handle it — escalate to LLM
      if (!result) {
        const llmPrompt = buildLLMPrompt(text, collectionContext, messages, effectiveEntityContext);
        const response = await invokeCuratorWithTimeout(llmPrompt);
        if (cancelRef.current) return;
        if (response.failure) {
          setMessages((prev) => [...prev, {
            id: `assistant-${Date.now()}`, role: 'assistant',
            content: describeCuratorFailure(response.failure),
            ...(response.failure.retryable !== false ? { retryText: text } : {}),
          }]);
          return;
        }
        const llmReply = typeof response?.data === 'string'
          ? response.data
          : response?.data?.result || response?.data?.text || response?.data?.content || String(response?.data || '');
        const cleanReply = llmReply.trim() || 'Curator’s AI service returned an empty response. Please try again later.';
        // Extract recommendations from the LLM response
        const extractedRecs = extractRecommendationsFromResponse(cleanReply, collectionContext);
        if (extractedRecs.length > 0) {
          setEntityContext((prev) => ({ ...prev, recommendations: extractedRecs }));
        }
        setMessages((prev) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: cleanReply }]);
        return;
      }

      const { reply, updatedEntityContext, newAnalysisContext } = result || {};

      // Null reply (but non-null result) means the local engine wants to
      // escalate to LLM while still updating the conversation state — e.g.,
      // FOLLOW_UP_CONSTRAINT with no active subject, where the constraint
      // should be saved and the LLM should handle the actual response.
      if (result && !reply) {
        const ctxForLLM = updatedEntityContext || effectiveEntityContext;
        if (updatedEntityContext) setEntityContext(updatedEntityContext);
        const llmPrompt = buildLLMPrompt(text, collectionContext, messages, ctxForLLM);
        const response = await invokeCuratorWithTimeout(llmPrompt);
        if (cancelRef.current) return;
        if (response.failure) {
          setMessages((prev) => [...prev, {
            id: `assistant-${Date.now()}`, role: 'assistant',
            content: describeCuratorFailure(response.failure),
            ...(response.failure.retryable !== false ? { retryText: text } : {}),
          }]);
          return;
        }
        const llmReply = typeof response?.data === 'string'
          ? response.data
          : response?.data?.result || response?.data?.text || response?.data?.content || String(response?.data || '');
        const cleanReply = llmReply.trim() || 'Curator’s AI service returned an empty response. Please try again later.';
        const extractedRecs = extractRecommendationsFromResponse(cleanReply, collectionContext);
        if (extractedRecs.length > 0) {
          setEntityContext((prev) => ({ ...prev, recommendations: extractedRecs }));
        }
        setMessages((prev) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: cleanReply }]);
        return;
      }

      // Answer validation guard — if the reply doesn't match the requested entity, escalate to LLM
      let finalReply = reply;
      if (reply && !validateAnswerEntityMatch(targetEntity, reply, updatedEntityContext)) {
        // Escalate to LLM rather than producing filler text
        const llmPrompt = buildLLMPrompt(text, collectionContext, messages, effectiveEntityContext);
        const response = await invokeCuratorWithTimeout(llmPrompt);
        if (cancelRef.current) return;
        if (response.failure) {
          setMessages((prev) => [...prev, {
            id: `assistant-${Date.now()}`, role: 'assistant',
            content: describeCuratorFailure(response.failure),
            ...(response.failure.retryable !== false ? { retryText: text } : {}),
          }]);
          return;
        }
        const llmReply = typeof response?.data === 'string'
          ? response.data
          : response?.data?.result || response?.data?.text || response?.data?.content || String(response?.data || '');
        finalReply = llmReply.trim() || finalReply;
        // Extract recommendations from the LLM response
        const extractedRecs = extractRecommendationsFromResponse(finalReply, collectionContext);
        if (extractedRecs.length > 0) {
          setEntityContext((prev) => ({ ...prev, recommendations: extractedRecs }));
        }
      }

      if (newAnalysisContext) setAnalysisContext(newAnalysisContext);
      else if (result?.reply && !newAnalysisContext) setAnalysisContext(null);
      if (updatedEntityContext) setEntityContext(updatedEntityContext);
      setMessages((prev) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: finalReply || 'Curator could not complete this answer. Please try again later.' }]);
    } catch (err) {
      console.error('[Curator] sendMessage error:', err);
      // Last-resort: still try to give useful guidance
      const fallback = 'That answer did not come through. Nothing in your collection was changed.';
      setMessages((prev) => [...prev, { id: `assistant-${Date.now()}`, role: 'assistant', content: fallback, retryText: text }]);
    } finally {
      setIsSending(false);
    }
  }, [input, isSending, collectionContext, entityContext, isSingleModuleMode, activeModules, continueAnalysis, messages, runUndo, applyActions, updateMessage]);

  const startNewConversation = useCallback(() => {
    setMessages([]);
    setEntityContext({});
    setAnalysisContext(null);
    lastActionRunRef.current = null;
    persistedRef.current = new Set();
    const nextThread = `curator-${Date.now()}`;
    sessionIdRef.current = nextThread;
    if (typeof window !== 'undefined') window.localStorage.setItem('ck_curator_thread', nextThread);
    setHistoryOpen(false);
  }, []);

  const stopSending = useCallback(() => {
    cancelRef.current = true;
    setIsSending(false);
    setMessages((prev) => [
      ...prev,
      { id: `assistant-stop-${Date.now()}`, role: 'assistant', content: 'Stopped. Ask again whenever you are ready.' },
    ]);
  }, []);

  const loadConversation = useCallback(async (sessionId) => {
    if (!sessionId) return;
    setHistoryOpen(false);
    setMessages([]);
    setEntityContext({});
    setAnalysisContext(null);
    sessionIdRef.current = sessionId;
    if (typeof window !== 'undefined') window.localStorage.setItem('ck_curator_thread', sessionId);
    try {
      const response = await base44.functions.invoke('curatorConversationHistory', {
        session_id: sessionId,
        limit: 40,
      });
      const restored = response?.data?.messages || [];
      setMessages(restoreAppGuidance(restored, activeModules).map((m, index) => ({
        id: `restored-${index}`,
        role: m.role,
        content: m.content,
        recordLinks: m.recordLinks,
        restored: true,
      })));
    } catch {
      setMessages([{
        id: `restored-error-${Date.now()}`,
        role: 'assistant',
        content: 'That conversation could not be opened. Ask again here and I will pick it up.',
      }]);
    }
  }, [activeModules]);

  const retryMessage = useCallback((text) => {
    setMessages((prev) => prev.filter((m) => !(m.role === 'assistant' && m.retryText === text)));
    sendMessage(text);
  }, [sendMessage]);

  const moduleLine = Object.keys(activeModules || {})
    .filter((key) => activeModules[key])
    .map((key) => MODULE_LABELS[key])
    .filter(Boolean)
    .join(' · ');

  const hasCollection = (collectionContext?.blends?.length || 0) + (collectionContext?.bottles?.length || 0) + (collectionContext?.pipes?.length || 0) > 0;

  return (
    <div className="rounded-[18px] overflow-hidden flex flex-col" style={{ background: 'linear-gradient(145deg, #34251d 0%, #211812 100%)', border: '1px solid rgba(167,124,63,0.35)', minHeight: 0 }}>
      {/* One quiet toolbar — the page above already carries the title */}
      <div
        className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b"
        style={{ borderColor: 'rgba(255,255,255,0.05)' }}
      >
        <p className="text-[12px] min-w-0 truncate" style={{ color: '#6B6860' }}>
          {moduleLine
            ? `Working in ${moduleLine}`
            : (hasCollection ? 'Personalized from your collection' : 'Collector advisor')}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            aria-label="Conversation history"
            className="inline-flex items-center gap-1.5 text-[12px] px-2.5 rounded-lg"
            style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#9C968C', minHeight: 36 }}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            type="button"
            onClick={startNewConversation}
            aria-label="New conversation"
            className="inline-flex items-center gap-1.5 text-[12px] px-2.5 rounded-lg"
            style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#9C968C', minHeight: 36 }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Messages area — scrolls on its own so the input stays put */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-4"
        style={{
          height: 'min(58dvh, 560px)',
          minHeight: 240,
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          scrollPaddingBottom: 16,
        }}
      >
        {messages.length === 0 ? (
          <div className="py-1">
            <p className="text-[14px] mb-3" style={{ color: '#8A8578' }}>Ask anything about your collection.</p>
            <div className="space-y-2">
              {starterPrompts.slice(0, 3).map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    if (isSending) return;
                    // Focus SYNCHRONOUSLY inside the gesture handler so iOS shows keyboard
                    inputRef.current?.focus();
                    setInput(prompt);
                  }}
                  className="w-full text-left px-4 py-3 rounded-[12px] text-[13px] sm:text-[14px] transition-colors break-words"
                  style={{ border: '1px solid rgba(255,255,255,0.07)', color: '#C8B898', background: 'rgba(255,255,255,0.02)' }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div className={`min-w-0 max-w-[92%] sm:max-w-[85%] ${m.role === 'user' ? 'order-last' : ''}`}>
                  <div className="text-[11px] uppercase tracking-[0.10em] mb-1.5" style={{ color: '#4A4840' }}>
                    {m.role === 'user' ? 'You' : 'Curator'}
                  </div>
                  <div
                    className="min-w-0 break-words rounded-[14px] px-3 sm:px-4 py-3 text-[14px] sm:text-[15px] leading-7"
                    style={m.role === 'user'
                      ? { background: 'rgba(198,161,91,0.12)', color: '#F5F1E7', border: '1px solid rgba(198,161,91,0.18)' }
                      : { background: 'rgba(255,255,255,0.03)', color: '#E8E4DC', border: '1px solid rgba(255,255,255,0.06)' }
                    }
                  >
                    <CuratorMessageContent content={m.content} />
                      </div>
                      {m.actions?.length > 0 && (
                        <CuratorActionSet
                          message={m}
                          onUpdate={(patch) => updateMessage(m.id, patch)}
                          onApply={({ selections }) => applyActions(m, { selections })}
                          onUndo={() => undoMessage(m)}
                        />
                      )}
                      {m.recordLinks?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                          {m.recordLinks.slice(0, 4).map((link) => (
                            <Link
                              key={link.to}
                              to={link.to}
                              className="inline-flex items-center gap-1 text-[12px] font-semibold break-words"
                              style={{ color: '#C6A15B' }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> {link.label || 'Open record'}
                            </Link>
                          ))}
                        </div>
                      )}
                      {m.report && (
                        <Link
                          to={m.report.route}
                          className="inline-flex items-center gap-2 mt-3 text-[13px] font-semibold break-words"
                          style={{ color: '#C6A15B' }}
                        >
                          Open {m.report.title}
                        </Link>
                      )}

                      {m.retryText && (
                        <button
                          type="button"
                          onClick={() => retryMessage(m.retryText)}
                          className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold"
                          style={{ color: '#C6A15B', minHeight: 36 }}
                        >
                          Try again
                        </button>
                      )}
                      </div>
                      </div>
                      ))}
            {isSending && (
              <div className="flex justify-start">
                <div className="max-w-[85%]">
                  <div className="text-[11px] uppercase tracking-[0.10em] mb-1.5" style={{ color: '#4A4840' }}>Curator</div>
                  <div className="rounded-[14px] px-4 py-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex gap-1.5 items-center">
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: '#C6A15B', animationDelay: '0ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: '#C6A15B', animationDelay: '150ms' }} />
                        <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: '#C6A15B', animationDelay: '300ms' }} />
                      </span>
                      <button
                        type="button"
                        onClick={stopSending}
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold"
                        style={{ color: '#9C968C', minHeight: 32 }}
                      >
                        <Square className="w-3 h-3" /> Stop
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input area */}
      <div
        className="px-3 sm:px-6 pt-2.5 border-t"
        style={{
          borderColor: 'rgba(255,255,255,0.05)',
          flexShrink: 0,
          paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
        }}
      >
        <div className="flex gap-2 sm:gap-3 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && canSend) { e.preventDefault(); sendMessage(); } }}
            placeholder="Ask about your collection…"
            rows={1}
            inputMode="text"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
            autoCapitalize="sentences"
            className="flex-1 px-4 py-3 rounded-[14px] outline-none resize-none text-[14px] sm:text-[15px] leading-6"
            style={{ border: '1px solid rgba(255,255,255,0.10)', color: '#F5F5F7', background: 'rgba(255,255,255,0.04)', minHeight: '48px', maxHeight: '120px' }}
          />
          <button
            type="button"
            aria-label="Send message"
            disabled={!canSend}
            onClick={() => sendMessage()}
            className="shrink-0 h-12 w-12 rounded-[12px] inline-flex items-center justify-center"
            style={{ background: '#C6A15B', color: '#0B0B0C', opacity: canSend ? 1 : 0.45 }}
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[11px] mt-2 hidden sm:block" style={{ color: '#3A3830' }}>Enter to send · Shift+Enter for new line</p>
      </div>

      <CuratorHistorySheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        currentSessionId={sessionIdRef.current}
        onSelect={loadConversation}
      />
    </div>
  );
}