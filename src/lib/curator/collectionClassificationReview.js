import { uniqueJournalRecords, summarizeJournalEvidence, pipeJournalGroups, journalEvidenceSentence } from '@/lib/sessionHistory/journalEvidence';
import { reviewCatalogEvidence } from '@/lib/collection/catalogEvidenceReview';
/** Collection-wide catalog review. No saved pairing scores or writes are used. */
import { isActiveRecord } from '@/lib/collection/activeFilters';
import { describeCatalogPreferences, pipePreferenceEvidence, recordedBlendCharacteristics } from '@/lib/collection/pipeCatalogPreferences';
import { catalogDesignations, designationKey, pipeCatalogProfile, catalogOverlap } from '@/lib/collection/pipeCatalogProfile';
import { buildSpecializationActions } from './curatorActionPresenter.js';

const CATALOGS = {
  pipekeeper: [
    { key: 'pipes', label: 'Pipes', fields: ['shape', 'bowl_material'] },
    { key: 'blends', label: 'Tobacco blends', fields: ['blend_type', 'cut'], profile: ['manufacturer', 'blend_type', 'cut', 'strength'] },
  ],
  cigarkeeper: [{ key: 'cigars', label: 'Cigars', fields: ['vitola', 'wrapper', 'country_of_origin'], profile: ['brand', 'vitola', 'wrapper', 'strength'] }],
  whiskeykeeper: [{ key: 'bottles', label: 'Whiskey', fields: ['type', 'region'], profile: ['distillery', 'type', 'region', 'age', 'abv'] }],
  winekeeper: [{ key: 'wines', label: 'Wine', fields: ['style', 'region', 'varietal'], profile: ['producer', 'style', 'region', 'varietal', 'vintage'] }],
};
const known = v => v != null && !/^(?:|unknown|other|none|unclassified|n\/a|not recorded|unspecified)$/i.test(String(v).trim());
const norm = v => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const active = rows => (rows || []).filter(r => r?.id && isActiveRecord(r) && !r.retired && !r.wishlist && !r.shopping_list && (!r.lifecycle_status || norm(r.lifecycle_status) === 'active'));
// A documented non-aromatic exclusion must not be contradicted by a
// hypothetical aromatic label (or vice versa). Never infer a constraint
// from historical records alone.
const aromaticLabel = v => /\baromatics?\b/i.test(String(v)) && !/\bnon[- ]aromatic\b/i.test(String(v));
const nonAromaticLabel = v => /\bnon[- ]aromatic\b/i.test(String(v));
const conflicts = (current, candidate) => (current.some(nonAromaticLabel) && aromaticLabel(candidate)) ||
  (current.some(aromaticLabel) && nonAromaticLabel(candidate));
const focusOf = p => Array.isArray(p.focus) && p.focus.length ? p.focus.filter(known) : Array.isArray(p.specialization) ? p.specialization.filter(known) : known(p.specialization) ? [p.specialization] : [];
const name = r => String(r.name || 'Unnamed record').replace(/[\r\n|]/g, ' ');
const label = v => String(v).replace(/_/g, ' ').replace(/[\r\n|]/g, ' ');
const group = (rows, get) => {
  const groups = new Map();
  for (const r of rows) for (const v of new Set(get(r).filter(known).map(norm))) {
    if (!groups.has(v)) groups.set(v, []);
    groups.get(v).push(r);
  }
  return groups;
};
const summary = groups => [...groups].sort((a,b) => b[1].length-a[1].length || a[0].localeCompare(b[0]))
  .map(([k, rows]) => label(k) + ': ' + rows.length).join('; ') || 'none recorded';

export function collectionClassificationScope(message) {
  const t = String(message || '').toLowerCase();
  if (/\b(how|where|steps?|help)\b/.test(t) && /\b(merge|import|upload|collection health)\b/.test(t)) return null;
  if (/\b(export|report|print|download)\b/.test(t) || /^(?:please\s+)?(?:set|update|change|assign|move|tag|merge|delete)\b/.test(t)) return null;
  const topic = /\b(speciali[sz]\w*|dedicat\w*|(?:re)?classif\w*|categor\w*|reassign\w*|repurpos\w*|redundan\w*|overlap\w*|duplicat\w*|concentrat\w*|diversity|coverage)\b/.test(t);
  if (!topic) return null;
  const genericPipe = /\b(?:which|what|any)\s+(?:of my\s+|my\s+)?pipes?\b|\bmost redundant pipe\b|^review (?:my |the )?speciali[sz]ations\b/.test(t);
  const plural = genericPipe || /\b(collection|inventory|cellar|humidor|all|every|each|across|overall|pipes|blends|cigars|bottles|whiskeys|whiskies|wines)\b/.test(t);
  if (!plural || /\b(this|that) (pipe|bottle|cigar|wine|blend)\b/.test(t) && !/\b(all|every|each|across|overall)\b/.test(t)) return null;
  const modules = [];
  if (/\b(pipekeeper|pipes?|tobacco|blends?)\b/.test(t)) modules.push('pipekeeper');
  if (/\b(cigarkeeper|cigars?|humidor)\b/.test(t)) modules.push('cigarkeeper');
  if (/\b(whiskeykeeper|whiskeys?|whiskies|whisky|bourbon|scotch)\b/.test(t)) modules.push('whiskeykeeper');
  if (/\b(winekeeper|wines?)\b/.test(t)) modules.push('winekeeper');
  if (!modules.length && (genericPipe || /\b(speciali[sz]\w*|dedicat\w*|reassign\w*|repurpos\w*)\b/.test(t))) modules.push('pipekeeper');
  return modules;
}

function observations(pipe, logs, blends) {
  const linked = logs.filter(l => (l.pipe_id || l.pipeId || l.pipe?.id) === pipe.id);
  const counts = new Map(), identities = new Map(), cuts = new Map();
  for (const log of linked) {
    const blend = blends.get(log.blend_id || log.blendId || log.blend?.id);
    if (!blend) continue;
    if (known(blend.name)) identities.set(label(blend.name),(identities.get(label(blend.name))||0)+1);
    if (known(blend.cut)) cuts.set(label(blend.cut),(cuts.get(label(blend.cut))||0)+1);
    const family = known(blend.blend_type) ? blend.blend_type : blend.blend_family;
    if (known(family)) { const canonical = designationKey(family); const saved = [...counts.keys()].find(key=>designationKey(key)===canonical) || label(family); counts.set(saved, (counts.get(saved) || 0) + 1); }
  }
  const ranked = [...counts].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
  return { total: linked.length, ranked, identities:[...identities], cuts:[...cuts], notes:linked.filter(l=>typeof l.notes==="string" && /burn|moist|dry|wet|heat|relight|draw|ash|combust/i.test(l.notes)).map(l=>({date:l.date||"", note:l.notes.replace(/[|\r\n]/g," ")})) };
}

function pipeReview(pipes, context) {
  const currentGroups = group(pipes, p => catalogDesignations(p).map(d=>d.key));
  const overlapDetails = catalogOverlap(pipes,10001);
  const overlapCapped = overlapDetails.length>10000;
  const comparisons = overlapDetails.slice(0,10000);
  const blends = new Map((context.blends || []).map(b => [b.id, b]));
  const logs = uniqueJournalRecords(context.smokingLogs || []);
  const actions = [], rows = [];
  const reviewEvidence=reviewCatalogEvidence(pipes,[...blends.values()]);
  const conflictingPipes=new Set(reviewEvidence.filter(r=>r.module==='pipe'&&r.materialConflict).map(r=>r.id));
  const conflictingBlends=new Set(reviewEvidence.filter(r=>r.module==='tobacco'&&r.materialConflict).map(r=>r.id));
  // Catalog-only comparison: labels present on documented blends or cuts but
  // not assigned to any pipe are gaps in labels, not gaps in physical capability.
  const ownedLabels = group(active(context.blends), b => [b.blend_type || b.blend_family]);
  const unrepresented = [...ownedLabels].filter(([v]) => !currentGroups.has(designationKey(v)))
    .sort((a,b) => b[1].length-a[1].length || a[0].localeCompare(b[0])).map(([v]) => v);
  const proposed = new Map();
  for (const pipe of pipes) {
    const current = focusOf(pipe);
    const { total, ranked, identities, cuts, notes } = observations(pipe, logs, blends);
    const [top, count] = ranked[0] || [];
    const profile = pipeCatalogProfile(pipe);
    const physical = [profile.description,...pipePreferenceEvidence(pipe,context.userProfile||{})].join("; ").replace(/[|\r\n]/g, ' ');
    const documented=logs.filter(l=>l.pipe_id===pipe.id);
    const journal=journalEvidenceSentence(summarizeJournalEvidence(documented),{includeNotes:true});
    const bowlScopes=pipeJournalGroups(pipe,documented).map(g=>g.scope+' ('+g.logs+')').join(', ');
    const history = (ranked.map(([k,n]) => label(k) + ' (' + n + ')').join(', ') || 'no classified linked history') + (identities.length ? '; linked records: '+identities.map(([k,n])=>k+' ('+n+')').join(', ') : '') + (cuts.length ? '; recorded cuts: '+cuts.map(([k,n])=>k+' ('+n+')').join(', ') : '') + (notes.length ? '; recorded burn/condition notes: '+notes.map(n=>(n.date?n.date.slice(0,10)+': ':'')+n.note).join('; ') : '') + '; '+journal+(bowlScopes?'; bowl attribution: '+bowlScopes:'');
    const integrityConflict=conflictingPipes.has(pipe.id)||logs.some(log=>log.pipe_id===pipe.id&&conflictingBlends.has(log.blend_id));
    const confident = !integrityConflict && count >= 5 && count / total >= .6 && count > (ranked[1]?.[1] || 0);
    // Preserve custom, multi-label and collectible-only designations. Historical
    // alignment alone never proves a physical advantage or better pairing score.
    const currentIsFamily = current.length === 0 || (current.length === 1 && [...blends.values()].some(b => designationKey(b.blend_type || b.blend_family) === designationKey(current[0])));
    const candidate = confident && !pipe.ai_excluded && currentIsFamily && !current.some(v => designationKey(v) === designationKey(top)) && !conflicts(current, top) ? top : null;
    let result = pipe.ai_excluded ? 'Collectible-only; no proposal' : 'Keep saved classification; insufficient evidence for change';
    if (confident && current.some(v => designationKey(v) === designationKey(top))) result = 'Recorded history aligns with saved classification';
    if(integrityConflict&&!pipe.ai_excluded)result='Keep saved classification; verify contradictory pipe or linked blend evidence before reviewing any update';
    if (!candidate && !pipe.ai_excluded && !integrityConflict) {
      const shared = current.filter(v => current.filter(tag=>designationKey(tag)===designationKey(v)).length===1 && !nonAromaticLabel(v) && (currentGroups.get(designationKey(v))?.length || 0) > 1);
      const extra = ranked.find(([family]) => !current.some(v => designationKey(v) === designationKey(family)) && !conflicts(current, family));
      const alternative = extra?.[0];
      if (alternative && (!current.length || shared.length || extra)) {
        const destination = currentGroups.get(designationKey(alternative))?.length || 0;
        // A multi-label record is not an exclusive family. Preview replacing
        // only one shared label, keeping the other saved designations intact.
        const replace = shared.slice().sort((a,b) => currentGroups.get(designationKey(b)).length-currentGroups.get(designationKey(a)).length)[0];
        const sourceCount = replace ? currentGroups.get(designationKey(replace)).length : 0;
        const next = [...current.filter(v => v !== replace), alternative];
        const change = (replace ? label(replace) + ' ' + sourceCount + '→' + (sourceCount-1) + '; ' : '') + label(alternative) + ' ' + destination + '→' + (destination+1);
        result += '; label-only what-if: ' + change + (current.length ? '; resulting labels: ' + next.map(label).join(', ') : '') +
          (extra ? ' (' + extra[1] + '/' + total + ' historical logs; unverified, not a recommendation)' : ' (catalog label only; unverified, not a recommendation)');
        // If there is a recorded history basis, let the collector explicitly
        // review the hypothetical documentation edit. Never preselect it.
        if (extra) {
          const rationale = extra[1] + ' of ' + total + ' linked logs have label ' + alternative + '; recorded profile: '+physical+'. This is an optional catalog comparison, not a suitability or performance claim.';
          const [action] = buildSpecializationActions({ pipe, review: { alternatives: [{ classification: alternative, confidence: 'low', basis: 'recorded history / hypothetical label', rationale }], evidence: { families: ranked.map(([family,count]) => ({family,count})) } } });
          if (action) {
            action.title = 'Review label change for ' + name(pipe);
            action.defaultSelected = false;
            action.targets[0].expected = { focus: pipe.focus ?? null };
            action.targets[0].patch = { focus: next };
            action.alternatives = action.alternatives.map(a => ({ ...a, label: next.join(', '), patch: { focus: next } }));
            action.currentValues = action.proposedValues = [{ label: 'Specialization', from: current.join(', ') || 'none recorded', to: next.join(', ') }];
            actions.push(action);
          }
        }
      }
    }
    if (candidate) {
      const sourceCount = current.length ? currentGroups.get(designationKey(current[0]))?.length || 0 : 0;
      const destCount = currentGroups.get(designationKey(candidate))?.length || 0;
      result = 'Hypothetical ' + label(candidate) + ': ' + count + '/' + total + ' linked logs; ' + (current.length ? label(current[0]) + ' ' + sourceCount + '→' + (sourceCount-1) + '; ' : '') + label(candidate) + ' ' + destCount + '→' + (destCount+1);
      const rationale = count + ' of ' + total + ' linked logs have recorded classification ' + candidate + '; recorded profile: '+physical+'. This is a documentation alignment option, not a performance prediction.';
      const [action] = buildSpecializationActions({ pipe, review: { alternatives: [{ classification: candidate, confidence: 'high', basis: 'recorded history', rationale }], proposed: { focus: [candidate], confidence: 'high' }, evidence: { families: ranked.map(([family,count]) => ({family,count})) } } });
      if (action) {
        action.defaultSelected = false;
        action.targets[0].expected = { focus: pipe.focus ?? null };
        actions.push(action);
        proposed.set(pipe.id, [candidate]);
      }
    }
    rows.push('| ' + name(pipe) + ' | ' + (current.map(label).join(', ') || 'Not recorded') + ' | ' + (physical || 'Not recorded') + ' | ' + total + ' logs: ' + history + ' | ' + result + ' |');
  }
  const overlap = [...currentGroups].filter(([,v]) => v.length>1).map(([k,v]) => '- **' + label(k) + '** (' + v.length + '): ' + v.map(name).join(', '));
  const hypothetical = group(pipes, p => (proposed.get(p.id) || focusOf(p)).map(designationKey));
  return { actions, headline: pipes.length + ' pipes, ' + overlap.length + ' shared designation groups, ' + proposed.size + ' high-confidence historical alignments; ' + actions.length + ' optional review cards.', text: [
    '### Pipe specialization review',
    pipes.length + ' active pipe records; ' + pipes.filter(p => !focusOf(p).length).length + ' without a saved designation. Distinct designations are counted independently; equivalent aliases count once per pipe.',
    'Current distribution: ' + summary(currentGroups) + '.',
    'Recorded blend family labels with no exact saved pipe designation: ' + (unrepresented.map(label).join(', ') || 'none') + '. These are label gaps only, not performance gaps; broad or custom designations may already include them.',
    '### Explicit collector preferences',
    describeCatalogPreferences(context.userProfile||{}).join('; ') || 'No explicit preference fields available; no preference is inferred.',
    '### Recorded tobacco properties (catalog evidence, not predicted burn behavior)',
    active(context.blends).map(b=>'- '+name(b)+': '+(recordedBlendCharacteristics(b).join('; ')||'No characteristics documented')).join('\n') || 'No active blend records.',
    'Cut, components, treatment and documented moisture/condition are separate evidence. An actual burn observation requires a recorded note; it is not inferred from shape or label alone.',
    '### Shared designations (potential overlap, not confirmed redundancy)',
    overlap.join('\n') || 'No repeated recorded specialization labels.',
    'Shared labels can be intentional; recorded shape, material, size, construction and measurements distinguish records. Equivalent labels are grouped for analysis only. Missing values are not evidence of equality.',
    '### Physical differentiation among shared classifications',
    comparisons.length ? (overlapCapped?'First '+comparisons.length+' (of more than 10,000)':comparisons.length)+' shared-label pairs examined; '+comparisons.filter(c=>c.differences.length).length+' have recorded physical differences; '+comparisons.filter(c=>c.status.startsWith('Insufficient')).length+' lack comparable data. '+(comparisons.length>30?'Showing 30 comparisons here; '+(overlapCapped?'the specialization report also limits pair details to 10,000.':'all pairs are included in the specialization report.')+'\n':'\n')+comparisons.slice(0,30).map(c=>'- **'+name(c.a)+' / '+name(c.b)+'** ('+c.overlap.join(', ')+'): '+c.status+(c.differences.length?'; '+c.differences.join('; '):'')+(c.missing.length?'; unavailable comparison fields: '+c.missing.join(', '):'')+'.').join('\n') : 'No shared designation pairs.',
    '### Catalog label normalization',
    pipes.flatMap(p=>catalogDesignations(p).filter(d=>d.aliases.length>1).map(d=>'- '+name(p)+': '+d.aliases.join(' / ')+' — equivalent labels; retain original saved values until explicitly approved.')).join('\n') || 'No synonymous duplicate labels recorded.',
    'Physical differences do not establish a preferred tobacco use or justify changing historical classification. Missing evidence is not filled with invented measurements.',
    '### Hypothetical classification comparison',
    proposed.size ? 'If all ' + proposed.size + ' evidence-supported documentation proposals were accepted: ' + summary(hypothetical) + '. Individual comparisons assume only that one change; no scores are recalculated.' : 'No evidence-supported default changes identified. Existing labels may be intentional; no saved pairing scores were used.',
    '| Pipe | Current | Recorded characteristics | Historical evidence | Assessment |\n|---|---|---|---|---|\n' + rows.join('\n'),
    'Any proposed edits are optional and unselected. Label-only scenarios compare one change at a time; other saved labels are preserved. Confidence describes historical alignment, not suitability or future results. No records were changed.',
  ].join('\n\n') };
}
function catalogReview(records, spec) {
  const parts = ['### ' + spec.label + ' — ' + records.length + ' active records'];
  for (const field of spec.fields) {
    const groups = group(records, r => [r[field]]);
    parts.push('**' + label(field) + ':** ' + summary(groups) + '; missing: ' + records.filter(r => !known(r[field])).length + '.');
  }
  if (spec.profile) {
    const eligible = records.filter(r => spec.profile.every(f => known(r[f])));
    const groups = group(eligible, r => [spec.profile.map(f => norm(r[f])).join(' / ')]);
    const overlaps = [...groups].filter(([,v]) => v.length > 1);
    parts.push('**Potential profile overlap:** ' + eligible.length + '/' + records.length + ' records had every comparison field (' + spec.profile.map(label).join(', ') + ').');
    parts.push(overlaps.length ? overlaps.map(([k,v]) => '- ' + v.map(name).join(', ') + ': ' + label(k)).join('\n') : 'No matching complete profiles found. Incomplete records cannot be ruled out.');
    parts.push('Matching profiles do not establish duplicate identity. Distinct editions, vintages, packaging, provenance or inventory units may justify overlap. No automatic reclassification or merge is proposed without independent evidence.');
  }
  return parts.join('\n\n');
}

export function buildCollectionClassificationReview(context, modules, enabled) {
  const requested = modules.length ? modules : Object.keys(CATALOGS).filter(m => enabled?.[m]);
  const selected = requested.filter(m => enabled?.[m] && CATALOGS[m]);
  const omitted = requested.filter(m => !selected.includes(m));
  const parts = [], actions = [], headlines = [];
  let total = 0;
  for (const module of selected) for (const spec of CATALOGS[module]) {
    const loaded = context[spec.key] || [];
    const records = active(loaded);
    if (loaded.length !== records.length) parts.push(spec.label + ': ' + loaded.length + ' owner-scoped records retrieved; ' + (loaded.length-records.length) + ' excluded by active-record filters (archived, retired, hidden, or nonactive lifecycle). Record counts are not bottle/stick quantities.');
    total += records.length;
    if (spec.key === 'pipes') {
      const review = pipeReview(records, context);
      if (records.length) { parts.push(review.text); actions.push(...review.actions); headlines.push(review.headline); }
      else parts.push('### Pipes\nNo active pipe records.');
    } else parts.push(catalogReview(records, spec));
  }
  const intro = '**Collection-wide classification review:** ' + total + ' active records across ' + selected.length + ' enabled module(s). Based on freshly retrieved owner-scoped records; this is a catalog review, not a consumption or purchase recommendation.';
  if (omitted.length) parts.unshift('Not reviewed (module not enabled): ' + omitted.join(', ') + '.');
  return { content: [[intro, ...headlines].join(' '), ...parts].join('\n\n'), actions };
}
