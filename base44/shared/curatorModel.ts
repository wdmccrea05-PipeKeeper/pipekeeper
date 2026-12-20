import { classifyIntegrationError } from './integrationTelemetry.ts';

/** One paid request; rely on Base44's supported automatic model selection. */
export async function invokeCuratorModel(core: { InvokeLLM: (params: any) => Promise<any> }, prompt: string): Promise<string> {
  const result = await core.InvokeLLM({ prompt, add_context_from_internet: false });
  if (result?.error || result?.ok === false || result?.success === false) {
    throw Object.assign(new Error('Curator integration rejected the request'), { data: result, status: result.status });
  }
  const candidate = typeof result === 'string' ? result : (result?.text || result?.content || result?.result);
  const text = typeof candidate === 'string' ? candidate.trim() : '';
  if (!text) throw Object.assign(new Error('Empty Curator model response'), { code: 'CURATOR_EMPTY_RESPONSE' });
  return text;
}

/** Base44Error carries provider details in data, not necessarily message. Never echo them to clients. */
export function curatorServiceFailure(error: any) {
  const rawStatus = error?.status ?? error?.response?.status ?? error?.data?.status;
  const upstreamStatus = Number(rawStatus) || null;
  const detail = error?.data ?? error?.response?.data;
  const signal = [error?.message, error?.code, typeof detail === 'string' ? detail : null,
    detail?.message, detail?.detail, detail?.code, detail?.error?.message, detail?.error?.code,
    typeof detail?.error === 'string' ? detail.error : null, upstreamStatus].filter(Boolean).join(' ');
  const category = error?.code === 'CURATOR_EMPTY_RESPONSE' ? 'PARSE_ERROR'
    : /integration[_ -]credit|insufficient[_ -]credits?|credit.{0,20}(?:exhaust|limit|insufficient)|limit.{0,20}integration/i.test(signal)
      ? 'INTEGRATION_CREDIT_EXHAUSTED' : classifyIntegrationError({ message: signal });
  if (category === 'INTEGRATION_CREDIT_EXHAUSTED') {
    return { category, upstreamStatus, code: 'CURATOR_CAPACITY_EXHAUSTED', status: 503, retryable: false };
  }
  if (upstreamStatus === 429 || category === 'RATE_LIMITED') {
    return { category: 'RATE_LIMITED', upstreamStatus, code: 'CURATOR_RATE_LIMITED', status: 429, retryable: true };
  }
  if (category === 'TIMEOUT') {
    return { category, upstreamStatus, code: 'CURATOR_TIMEOUT', status: 504, retryable: true };
  }
  return { category, upstreamStatus, code: 'CURATOR_SERVICE_UNAVAILABLE', status: 503, retryable: true };
}
