import { classifyIntegrationError } from './integrationTelemetry.ts';

/** One paid request; rely on Base44's supported automatic model selection. */
export async function invokeCuratorModel(invoke: (params: any) => Promise<any>, prompt: string): Promise<string> {
  const result = await invoke({ prompt, add_context_from_internet: false });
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
  if (/CURATOR_DAILY_LIMIT|DAILY_(?:AI_)?LIMIT|daily.{0,30}(?:AI|integration|request|usage)?.{0,15}(?:limit|quota)|resets at midnight UTC/i.test(signal)) {
    return { category: 'DAILY_RATE_LIMITED', upstreamStatus, code: 'CURATOR_DAILY_LIMIT', status: 429, retryable: true };
  }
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


/** Coalesce simultaneous equivalent requests and respect upstream limits per authenticated user.
 * Warm-runtime optimization only: Base44 remains the authoritative cross-instance limit.
 */
export function createCuratorRequestGate(now = () => Date.now()) {
  const inflight = new Map<string, Promise<any>>();
  const blocked = new Map<string, { until: number; daily: boolean }>();
  return {
    async run<T>(userId: string, key: string, call: () => Promise<T>): Promise<{ value: T; reused: boolean }> {
      const userKey = userId + '\u0000' + key;
      const existing = inflight.get(userKey);
      if (existing) return { value: await existing as T, reused: true };
      const t = now();
      for (const [id, value] of blocked) if (value.until <= t) blocked.delete(id);
      const cooldown = blocked.get(userId);
      if (cooldown) {
        throw Object.assign(new Error(cooldown.daily ? 'CURATOR_DAILY_LIMIT' : 'CURATOR_RATE_LIMITED'), {
          status: 429, retryAt: cooldown.until,
        });
      }
      const request = Promise.resolve().then(call).catch((error) => {
        const failure = curatorServiceFailure(error);
        if (failure.status === 429) {
          const daily = failure.category === 'DAILY_RATE_LIMITED';
          const current = now();
          const retryHeader = error?.response?.headers?.get?.('retry-after') ?? error?.response?.headers?.['retry-after'];
          const seconds = Number(retryHeader);
          const retryDate = Date.parse(String(retryHeader));
          const delay = retryHeader != null && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000
            : Number.isFinite(retryDate) && retryDate > current ? retryDate - current : 60_000;
          const date = new Date(current);
          const until = daily ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
            : current + Math.max(1000, Math.min(delay, 86_400_000));
          blocked.set(userId, { until, daily });
          // Bounded memory. Provider still enforces the limit if an old entry expires or is evicted.
          if (blocked.size > 1000) blocked.delete(blocked.keys().next().value!);
          throw Object.assign(new Error(failure.code), { status: 429, retryAt: until });
        }
        throw error;
      });
      inflight.set(userKey, request);
      try { return { value: await request, reused: false }; }
      finally { inflight.delete(userKey); }
    },
  };
}
