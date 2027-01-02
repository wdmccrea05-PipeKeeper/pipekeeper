import { balancingReviewLink } from '../collection/balancingRoute.js';
import { parseSpecializationGoal, SPECIALIZATION_GOALS } from '../collection/specializationGoals.js';
import { FINDING_TYPES } from '../actions/collectionFindings.js';

const FINDING_REVIEW_STEPS = {
  storage: 'Open a finding and preview assigning it to a storage location you already use. Leave the finding open if the location is uncertain.',
  classification: 'Open a finding and compare the suggested classification with the item label or your notes. Confirm a change only if they agree.',
  documentation: 'Open one finding and check which details are missing. Add only details you can verify from the item, a photo, or your notes. Leave unknown fields blank and keep the finding open for later.',
  valuation: 'Open the record and add a valuation only when you have a documented amount and source.',
  condition: 'Open the record and check its current condition. Update the notes with what you can confirm.',
  duplicate: 'Compare both records before choosing one to keep. If they are distinct items, leave them separate.',
};

function collectionHealthGuidance(question, context) {
  const handoff = context.collectionHealth;
  const type = FINDING_TYPES.find(({ key, label }) =>
    (handoff?.prompt === question && handoff.type === key)
    || (/\bcollection health\b/i.test(question) && /\b(review|findings?)\b/i.test(question)
      && question.toLowerCase().includes(label.toLowerCase()))
  );
  if (!type) return null;
  return {
    content: FINDING_REVIEW_STEPS[type.key],
    recordLinks: [{ to: `/CollectionHealth?type=${type.key}`, label: `Review ${type.label.toLowerCase()}` }],
  };
}

const TYPES = [
  { pattern: /\b(blends?|tobacco)\b/i, entity: 'TobaccoBlend', module: 'pipekeeper', importType: 'pipekeeper_blends', label: 'blends' },
  { pattern: /\bpipes?\b/i, entity: 'Pipe', module: 'pipekeeper', importType: 'pipekeeper_pipes', label: 'pipes' },
  { pattern: /\bcigars?\b/i, entity: 'Cigar', module: 'cigarkeeper', importType: 'cigarkeeper_cigars', label: 'cigars' },
  { pattern: /\b(whisk(?:e)?y|bourbon|scotch)\b/i, entity: 'Bottle', module: 'whiskeykeeper', importType: 'whiskeykeeper_bottles', label: 'whiskey bottles' },
  { pattern: /\bwines?\b/i, entity: 'Wine', module: 'winekeeper', importType: 'winekeeper_wines', label: 'wines' },
];

export function appGuidance(text, enabledModules = {}, context = {}) {
  const question = String(text || '').trim();
  const health = collectionHealthGuidance(question, context || {});
  if (health) return health;
  const batch = context?.importBatchContext;
  if (
    batch?.batchId
    && /^[A-Za-z0-9_-]{8,80}$/.test(batch.batchId)
    && TYPES.some((type) => type.importType === batch.importType)
    && /\b(review|resume|continue|preview)\b/i.test(question)
  ) {
    return {
      content: 'Your import preview is saved in this browser and scoped to your account. Open the same batch to review validation, duplicates, conflicts, and the confirmation step.',
      recordLinks: [{
        to: `/Import?batch=${encodeURIComponent(batch.batchId)}&type=${encodeURIComponent(batch.importType)}`,
        label: 'Open import preview',
      }],
    };
  }
  if (!/\b(how|where|steps?|help|start|why|troubleshoot|troubleshooting|faq|frequently asked)\b/i.test(question)) return null;
  const duplicate = /\b(duplicate|duplicates)\b/i.test(question) && /\b(merge|review|find|manage)\b/i.test(question);
  const importing = /\b(import|upload)\b/i.test(question) && !duplicate;
  if (/\b(report|export|compare|value|summari[sz]e)\b/i.test(question)) return null;

  if (duplicate || importing) {
    const types = TYPES.filter((type) => type.pattern.test(question));
    if (types.length !== 1) return null;
    const type = types[0];
    if (enabledModules[type.module] === false) {
      return {
        content: `That collection is not enabled. Open your profile to manage available modules before working with ${type.label}.`,
        recordLinks: [{ to: '/Profile', label: 'Open module settings' }],
      };
    }

    if (duplicate) {
      return {
        content: `Open duplicate review for ${type.label}, choose the record to keep, and review the merge before confirming. The other records are archived, not deleted.`,
        recordLinks: [{ to: `/CollectionTools?tab=duplicates&module=${type.entity}`, label: `Review duplicate ${type.label}` }],
      };
    }

    return {
      content: `The import page accepts CSV files. Choose a template or upload a CSV for ${type.label}, review the validation results, then import. Import requires paid access; Excel files must first be saved as CSV.`,
      recordLinks: [{ to: `/Import?type=${type.importType}`, label: `Start ${type.label} import` }],
    };
  }

  if (/\b(troubleshoot|troubleshooting|not working|isn't|is not|doesn't work|not showing|missing|can't|cannot|error|problem|issue)\b/i.test(question)) {
    return {
      content: 'I can help narrow down the cause. Open the troubleshooting guide for verified checks and recovery steps; I cannot inspect account-specific diagnostics from this answer alone.',
      recordLinks: [{ to: '/TroubleshootingFull', label: 'Open troubleshooting' }],
    };
  }

  if (/\bwhere\s+(is|are)\b/i.test(question)) return null;

  if (/\b(faq|frequently asked|where can i find)\b/i.test(question)) {
    return {
      content: 'Open the current FAQ for product guidance. If you share the feature or question, I can narrow down the relevant steps.',
      recordLinks: [{ to: '/FAQFull', label: 'Open FAQs' }],
    };
  }

  if (/\b(how\s+(do|can|to)|steps?|help|start)\b/i.test(question) || /^(?:please\s+)?where\b/i.test(question)) {
    return {
      content: 'Open the how-to guides for verified instructions. If the task needs a specific form or setting, tell me which feature and I will link to that screen when available.',
      recordLinks: [{ to: '/HowTo', label: 'Open how-to guides' }],
    };
  }

  return null;
}

export function restoreAppGuidance(messages, enabledModules = {}) {
  return messages.map((message, index) => {
    const previous = messages[index - 1];
    if (message.role !== 'assistant') return message;
    // Restore only known read/review navigation, never old mutation proposals.
    const coverage = /(?:### Blend Coverage & Specialization Review|### Blend-first coverage and redundant rankings)/.test(message.content || '');
    if (enabledModules.pipekeeper && coverage) {
      const stored = SPECIALIZATION_GOALS.find(g => g.id === message.review_goal)?.id;
      const embedded = SPECIALIZATION_GOALS.find(g => (message.content || '').includes('Review goal: '+g.label) || (message.content || '').includes(g.label + '. ' + g.description))?.id;
      const goal = stored || embedded || parseSpecializationGoal(previous?.content) || 'balanced';
      return {...message, recordLinks:[balancingReviewLink(goal)], report:{reportId:'blend-coverage',title:'Blend Coverage & Specialization Review',route:'/ReportingCenter?report=blend-coverage&module=pipekeeper&goal='+goal}};
    }
    if (previous?.role !== 'user') return message;
    const guidance = appGuidance(previous.content, enabledModules);
    return guidance?.content === message.content ? { ...message, recordLinks: guidance.recordLinks } : message;
  });
}
