import { describe, expect, it } from 'vitest';
import { buildPipeScarcityReview, isPipeScarcityQuestion, pipeScarcityDescription } from '../pipeScarcityReview.js';
import { routeCuratorRequest } from '../curatorRequestRouter.js';
import { appGuidance } from '../curatorAppGuidance.js';

const pipes = [
  { id: 'limited', name: 'QA TEST Limited Edition', production_classification: 'limited', edition_number: 16, edition_size: 125 },
  { id: 'unique', name: 'QA TEST Unique Commission', production_classification: 'unique', edition_number: 1, edition_size: 1 },
  { id: 'standard', name: 'QA TEST Shape Verification', production_classification: 'standard' },
  { id: 'unknown', name: 'QA TEST Unknown', maker: 'Example' },
];
const modules = { pipekeeper: true };
const scoped = { collections: { Pipe: pipes }, enabledModules: modules };
const broad = 'Using only my test collection records, identify which pipe records are numbered limited editions, one-of-a-kind commissions, or standard production. State the recorded edition sizes and replacement difficulty where documented. Do not suggest purchases, usage, or record changes.';
const named = 'What is the recorded production classification and edition size of QA TEST Unique Commission and QA TEST Limited Edition?';

describe('Curator factual production-scarcity audit', () => {
  it('routes the full collection question past generic help and lists actual canonical evidence', () => {
    expect(appGuidance(broad)).toBeNull();
    const result = routeCuratorRequest({text: broad, ...scoped});
    expect(result.kind).toBe('message');
    expect(result.content).toContain('16 of 125');
    expect(result.content).toContain('1 of 1');
    expect(result.content).toContain('**Hard**');
    expect(result.content).toContain('**Irreplaceable**');
    expect(result.content).toContain('Standard production');
    expect(result.content).toContain('**Unknown**');
    expect(result.content).toContain('No records were changed');
    expect(result.proposal).toBeUndefined();
    expect(result.recordLinks).toHaveLength(4);
  });
  it('limits explicit multi-record lookups to the exact named pipes', () => {
    const result = routeCuratorRequest({text: named, ...scoped});
    expect(result.content).toContain('16 of 125');
    expect(result.content).toContain('1 of 1');
    expect(result.content).not.toContain('QA TEST Shape Verification');
    expect(result.content).not.toContain('QA TEST Unknown');
    expect(result.recordLinks.map(link => link.to)).toEqual(['/PipeDetail?id=limited', '/PipeDetail?id=unique']);
  });
  it('keeps unknown production counts, numbers and market availability distinct', () => {
    const unknownNumber = pipeScarcityDescription({production_classification:'limited',edition_size:125});
    expect(unknownNumber.classification).toContain('125 pieces');
    expect(unknownNumber.classification).toContain('individual edition number not recorded');
    expect(unknownNumber.replacement).toBe('Hard');
    expect(pipeScarcityDescription({production_classification:'limited'}).classification).toContain('run unknown');
    expect(pipeScarcityDescription({}).replacement).toBe('Unknown');
    expect(pipeScarcityDescription({production_classification:'standard'}).reason).toContain('exact availability unverified');
    expect(pipeScarcityDescription({production_classification:'unique',replacement_difficulty_override:'easy'}).replacement).toBe('Irreplaceable');
  });
  it('does not disclose the record or link when the module is disabled', () => {
    const result = buildPipeScarcityReview(broad, pipes, {pipekeeper:false});
    expect(result.content).toContain('not enabled');
    expect(result.content).not.toContain('16 of 125');
    expect(result.recordLinks).toBeUndefined();
  });
  it('does not substitute other collection records for an unknown single-record query', () => {
    const result = buildPipeScarcityReview('What is the replacement difficulty of my unknown-model pipe in my collection?', pipes, modules);
    expect(result.content).toContain('exact collection name');
    expect(result.recordLinks).toBeUndefined();
  });
  it('does not confuse one recorded name with another longer model name', () => {
    const longer = {...pipes[0], id:'edition-2', name:'QA TEST Limited Edition 2', edition_number:2};
    const result = buildPipeScarcityReview('What is the edition size of QA TEST Limited Edition 2?', [...pipes,longer], modules);
    expect(result.recordLinks.map(link=>link.to)).toEqual(['/PipeDetail?id=edition-2']);
    expect(result.content).toContain('2 of 125');
    expect(result.content).not.toContain('16 of 125');
  });
  it.each(['How do I edit the edition size of my pipe?', 'Update my pipe production classification to standard production', 'What is the scarcity of my whiskey collection?', 'Download an insurance report showing pipe scarcity', 'How do I start an import of pipes?'])('does not divert other feature intents: %s', text => {
    expect(isPipeScarcityQuestion(text,pipes)).toBe(false);
  });
  it.each(['Which of my pipes are limited editions?', 'How difficult is QA TEST Limited Edition to replace?', named, broad])('recognizes factual requests: %s', text => {
    expect(isPipeScarcityQuestion(text,pipes)).toBe(true);
  });
  it('does not send subordinate where-clauses to help, but retains explicit navigation', () => {
    expect(appGuidance('List the recorded pipe details where documented.')).toBeNull();
    expect(appGuidance('Where can I find the FAQ?').recordLinks[0].to).toBe('/FAQFull');
  });
});
