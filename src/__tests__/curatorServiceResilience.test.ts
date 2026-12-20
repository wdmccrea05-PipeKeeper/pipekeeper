import { describe, expect, it, vi } from 'vitest';
import { curatorServiceFailure, invokeCuratorModel } from '../../base44/shared/curatorModel.ts';
import { describeCuratorFailure, invokeCuratorWithTimeout, extractCuratorReply } from '../lib/curator/curatorInvocation.js';

describe('Curator production integration rejection regression', () => {
  it.each(['PipeKeeper', 'CigarKeeper', 'WineKeeper', 'WhiskeyKeeper', 'CollectionKeeper'])(
    'uses the supported default model and one paid call for %s', async (module) => {
      const model = vi.fn().mockResolvedValue({ text: 'A useful answer' });
      const prompt = 'Question about ' + module;
      expect(await invokeCuratorModel({ InvokeLLM: model }, prompt)).toBe('A useful answer');
      expect(model).toHaveBeenCalledExactlyOnceWith({ prompt, add_context_from_internet: false });
    },
  );

  it('preserves a provider 429 without retrying or claiming it is an invalid question', async () => {
    const error = Object.assign(new Error('Request failed with status code 429'), { status: 429 });
    const model = vi.fn().mockRejectedValue(error);
    await expect(invokeCuratorModel({ InvokeLLM: model }, 'question')).rejects.toBe(error);
    expect(model).toHaveBeenCalledTimes(1);
    const failure = curatorServiceFailure(error);
    expect(failure).toMatchObject({ status: 429, category: 'RATE_LIMITED', code: 'CURATOR_RATE_LIMITED', retryable: true });
  });

  it('recognizes exhausted credits buried in SDK error details rather than generic HTTP text', () => {
    const failure = curatorServiceFailure({ status: 429, message: 'Request failed with status code 429', data: { error: { code: 'INSUFFICIENT_CREDITS', message: 'Monthly integration quota exhausted' } } });
    expect(failure).toMatchObject({ status: 503, category: 'INTEGRATION_CREDIT_EXHAUSTED', code: 'CURATOR_CAPACITY_EXHAUSTED', retryable: false });
  });

  it('rejects an error-shaped LLM result and never caches fictitious JSON as a reply', async () => {
    await expect(invokeCuratorModel({ InvokeLLM: async () => ({ error: 'too many requests', status: 429 }) }, 'question')).rejects.toThrow();
    await expect(invokeCuratorModel({ InvokeLLM: async () => ({ unexpected: true }) }, 'question')).rejects.toThrow('Empty Curator model response');
    expect(extractCuratorReply({ data: { error: 'CURATOR_RATE_LIMITED', result: 'not an answer' } })).toBe('');
  });

  it('handles the published legacy 500 wrapping a 429 with an honest service message', async () => {
    const result = await invokeCuratorWithTimeout({ prompt: 'question', invoke: async () => {
      throw Object.assign(new Error('Request failed with status code 500'), { status: 500, data: { error: 'Request failed with status code 429' } });
    } });
    expect(result).toMatchObject({ ok: false, category: 'RATE_LIMITED' });
    expect(describeCuratorFailure(result)).toContain('service limit');
    expect(describeCuratorFailure(result)).not.toMatch(/rephras/i);
  });

  it('handles typed rate rejection without parsing it as a recommendation', async () => {
    const result = await invokeCuratorWithTimeout({ prompt: 'question', invoke: async () => ({ data: { error: 'CURATOR_RATE_LIMITED', error_category: 'RATE_LIMITED', request_id: 'test-1', retryable: true } }) });
    expect(result).toMatchObject({ ok: false, category: 'RATE_LIMITED', requestId: 'test-1', retryable: true });
  });

  it('preserves a nonretryable capacity outage and subscription rejection', async () => {
    const capacity = await invokeCuratorWithTimeout({ prompt: 'question', invoke: async () => ({ data: { error: 'CURATOR_CAPACITY_EXHAUSTED', error_category: 'INTEGRATION_CREDIT_EXHAUSTED', retryable: false } }) });
    expect(capacity).toMatchObject({ ok: false, retryable: false });
    expect(describeCuratorFailure(capacity)).toContain('capacity');
    const access = await invokeCuratorWithTimeout({ prompt: 'question', invoke: async () => { throw Object.assign(new Error('Forbidden'), { status: 403, data: { error: 'CURATOR_REQUIRES_PRO' } }); } });
    expect(access).toMatchObject({ ok: false, category: 'ACCESS_REQUIRED' });
    expect(describeCuratorFailure(access)).toContain('Pro access');
  });
});
