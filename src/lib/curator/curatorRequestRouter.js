/**
 * curatorRequestRouter.js
 *
 * Decides what an incoming Curator message is asking for before any model call:
 * a reversal, a product-boundary refusal, a report, or a concrete record change
 * with a preview. Everything it returns is either grounded in the collector's
 * records or an honest statement that it could not resolve the request.
 */

import {
  BOUNDARY_REFUSAL,
  buildConversationalReport,
  detectPurchaseBoundaryRequest,
  detectReportRequest,
} from './curatorGrounding.js';
import {
  buildChangeProposal,
  buildChangeProposals,
  detectRecordChangeRequest,
  detectUndoRequest,
  formatAmbiguity,
  formatProposalSet,
} from './curatorRecordChanges.js';
import { recordLink, storageAlternatives } from './curatorActionPresenter.js';
import { appGuidance } from './curatorAppGuidance.js';
import { isPipeScarcityQuestion, buildPipeScarcityReview } from './pipeScarcityReview.js';

const TAG_READ = /^(?:please\s+)?(?:what tags(?: are(?: currently)? saved)?|which tags(?: are(?: currently)? saved)?|(?:show|list)(?: me)?(?: the)?(?: current| saved)? tags)\s+(?:for|on|of)\s+(.+?)(?:[?!.](?:\s|$)|$)/i;

function readTagRecordName(text) {
  return String(text || '').trim().match(TAG_READ)?.[1]?.trim();
}

const REASON_MESSAGES = {
  module_locked: 'That module is not enabled on this account, so I cannot change its records. Turn it on and I will show you the change first.',
  unknown_storage: 'I could not match that to a storage location you have recorded. Tell me the exact name of the location and I will use it.',
  no_match: 'I could not find that item in your collection. Give me the name exactly as it appears on the record and I will show you the change before anything is written.',
  unsupported_field: 'I can change storage location, tags, specialization, condition, classification, notes and provenance fields. Tell me which of those you want changed.',
  no_records: 'I do not have your collection records loaded, so I will not guess at a change.',
  merge_entity_mismatch: 'Those two records live in different modules, so they cannot be merged.',
  no_change: 'That record already reads the way you described, so there is nothing to change.',
  unparsed: null,
};

/**
 * @returns {{kind: 'none'|'undo'|'proposal'|'message', content?: string, proposal?: object, report?: object}}
 */
function reviewStorage(text, collections, storageLocations, enabledModules) {
  const request = String(text || '').match(/\bstorage (options|location) (?:for|of)\s+([^.!?;]+)/i);
  if (!request) return null;
  const name = request[2].replace(/\s+and\s+(?:propose|suggest|recommend)\b.*$/i, '').trim();
  const matches = Object.entries(collections).flatMap(([entity, records]) =>
    records.filter((record) => record.name?.toLowerCase() === name.toLowerCase())
      .map((record) => ({ entity, record }))
  );
  if (matches.length !== 1) {
    return { kind: 'message', content: matches.length ? formatAmbiguity(matches.map(({ record }) => record)) : REASON_MESSAGES.no_match };
  }

  const { entity, record } = matches[0];
  const current = storageLocations.find(({ id }) => id === record.storage_location_id);
  const currentDescription = current?.name || (record.storage_location_id ? 'an assigned location with no available name' : 'no assigned location');
  const link = recordLink(entity, record.id, record.name);
  const result = { kind: 'message', content: record.name + ' has ' + currentDescription + '.', recordLinks: link ? [link] : [] };
  if (request[1].toLowerCase() === 'location') return result;

  // Whiskey has no dedicated StorageLocation module in the current schema.
  const eligibleLocations = entity === 'Bottle'
    ? storageLocations.filter(({ module }) => !module || module === 'shared')
    : storageLocations;
  const alternatives = storageAlternatives(entity, record.storage_location_id, eligibleLocations);
  if (!alternatives.length) {
    result.content += ' I found no other recorded storage locations for this module.';
    return result;
  }
  const change = buildChangeProposal({ text: 'Move ' + record.name + ' to ' + alternatives[0].label, collections, storageLocations: eligibleLocations, enabledModules });
  if (!change.ok) {
    result.content += ' ' + (REASON_MESSAGES[change.reason] || REASON_MESSAGES.no_match);
    return result;
  }
  return { kind: 'proposal', proposal: change.proposal, storageLocations: eligibleLocations, content: formatProposalSet([change.proposal]) };
}

export function routeCuratorRequest({
  text,
  collections = {},
  storageLocations = [],
  enabledModules = {},
  context = {},
} = {}) {
  if (detectUndoRequest(text)) return { kind: 'undo' };

  const boundary = detectPurchaseBoundaryRequest(text);
  if (boundary) return { kind: 'message', content: BOUNDARY_REFUSAL, boundary: true };

  const pipes = collections.Pipe || context.pipes || [];
  if (isPipeScarcityQuestion(text, pipes)) return buildPipeScarcityReview(text, pipes, enabledModules);

  const guidance = appGuidance(text, enabledModules, context);
  if (guidance) return { kind: 'message', ...guidance };

  const report = detectReportRequest(text);
  if (report) return { kind: 'message', content: buildConversationalReport(context, report), report };

  const tagRecordName = readTagRecordName(text);
  if (tagRecordName) {
    const matches = Object.entries(collections).flatMap(([entity, records]) =>
      records.filter((record) => record.name?.toLowerCase() === tagRecordName.toLowerCase())
        .map((record) => ({ entity, record }))
    );
    if (matches.length !== 1) {
      return { kind: 'message', content: matches.length
        ? formatAmbiguity(matches.map(({ record }) => record))
        : 'I could not find that record. Use its exact collection name and I can read its saved tags.' };
    }

    const { entity, record } = matches[0];
    const tags = Array.isArray(record.tags) ? record.tags.filter(Boolean) : [];
    const link = recordLink(entity, record.id, record.name);
    return {
      kind: 'message',
      content: tags.length ? record.name + ' has these saved tags: ' + tags.join(', ') + '.' : record.name + ' has no saved tags.',
      recordLinks: link ? [link] : [],
    };
  }

  const storageReview = reviewStorage(text, collections, storageLocations, enabledModules);
  if (storageReview) return storageReview;

  if (!detectRecordChangeRequest(text)) return { kind: 'none' };

  // A message that asks for several separate changes becomes several
  // independent actions, each accepted or left on its own.
  const batch = buildChangeProposals({ text, collections, storageLocations, enabledModules });
  if (batch.length > 0) {
    const proposals = batch.map((entry) => entry.proposal);
    return {
      kind: 'proposal',
      proposal: proposals[0],
      proposals,
      content: formatProposalSet(proposals),
    };
  }

  const result = buildChangeProposal({ text, collections, storageLocations, enabledModules });

  if (result.reason === 'ambiguous') {
    return {
      kind: 'message',
      content: formatAmbiguity(result.candidates || []) || REASON_MESSAGES.no_match,
    };
  }

  const message = REASON_MESSAGES[result.reason];
  if (!message) return { kind: 'none' };
  return { kind: 'message', content: message };
}