/**
 * curatorInvocation.js
 *
 * One place that calls the Curator model, so no surface can await a backend
 * forever. The call is bounded by a timeout and always resolves to a result
 * object — the chat can then report a timeout honestly instead of freezing.
 */

export const CURATOR_TIMEOUT_MS = 45000;

/** Pull assistant text out of the shapes invokeCuratorLLM can return. */
export function extractCuratorReply(response) {
  const data = response?.data ?? response;
  if (!data || data.error || data.ok === false || data.success === false) return '';
  if (typeof data === 'string') return data.trim();
  const candidate = data.result || data.text || data.content || data.reply || '';
  if (typeof candidate === 'string') return candidate.trim();
  if (candidate && typeof candidate === 'object') {
    const nested = candidate.text || candidate.content || candidate.reply || '';
    if (typeof nested === 'string') return nested.trim();
  }
  return '';
}

/**
 * Invoke Curator with a hard timeout.
 *
 * @returns {Promise<{ok: boolean, text?: string, error?: string, timedOut: boolean, durationMs: number}>}
 */
export async function invokeCuratorWithTimeout({
  prompt,
  invoke,
  timeoutMs = CURATOR_TIMEOUT_MS,
} = {}) {
  const startedAt = Date.now();
  if (typeof invoke !== 'function') {
    return { ok: false, timedOut: false, error: 'No Curator endpoint available', durationMs: 0 };
  }

  let timer;
  try {
    const response = await Promise.race([
      invoke(prompt),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error('Curator request timed out');
          error.code = 'CURATOR_TIMEOUT';
          reject(error);
        }, timeoutMs);
      }),
    ]);

    const data = response?.data ?? response;
    if (data?.error || data?.ok === false || data?.success === false) {
      return { ok: false, timedOut: false, ...curatorFailureDetails(data), durationMs: Date.now() - startedAt };
    }
    const text = extractCuratorReply(response);
    const durationMs = Date.now() - startedAt;
    if (!text) return { ok: false, timedOut: false, error: 'Empty response', durationMs };
    return { ok: true, text, timedOut: false, durationMs };
  } catch (error) {
    return {
      ok: false,
      timedOut: error?.code === 'CURATOR_TIMEOUT',
      ...curatorFailureDetails(error),
      durationMs: Date.now() - startedAt,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Preserve the SDK/HTTP error envelope without interpreting it as assistant text. */
export function curatorFailureDetails(error) {
  const data = error?.response?.data ?? error?.data ?? error;
  const status = Number(error?.status ?? error?.response?.status ?? data?.status) || null;
  const code = data?.error || data?.code || error?.code;
  const message = error?.message || (typeof code === 'string' ? code : 'Curator request failed');
  const signal = [code, message, data?.error_category, status].filter(Boolean).join(' ');
  let category = data?.error_category || null;
  if (/CURATOR_DAILY_LIMIT|DAILY_RATE_LIMITED|Daily AI limit|midnight UTC/i.test(signal)) category = 'DAILY_RATE_LIMITED';
  else if (/CURATOR_CAPACITY_EXHAUSTED|INTEGRATION_CREDIT_EXHAUSTED|credit limit|quota|limit of integrations/i.test(signal)) category = 'INTEGRATION_CREDIT_EXHAUSTED';
  else if (/CURATOR_REQUIRES_PRO|NO_ENTITLEMENT/i.test(signal) || status === 403) category = 'ACCESS_REQUIRED';
  else if (/UNAUTHENTICATED|Unauthorized/i.test(signal) || status === 401) category = 'UNAUTHENTICATED';
  else if (/RATE_LIMITED|429|rate limit/i.test(signal)) category = 'RATE_LIMITED';
  else if (/CURATOR_TIMEOUT|timed out/i.test(signal) || status === 504) category = 'TIMEOUT';
  else if (/CURATOR_CONTEXT_TOO_LARGE/i.test(signal)) category = 'CONTEXT_TOO_LARGE';
  return { error: message, category, status, requestId: data?.request_id || null, retryAt: data?.retry_at || null, retryable: data?.retryable !== false };
}

/** Plain-language message for a failed Curator call. */
export function describeCuratorFailure(result) {
  if (result?.timedOut || result?.category === 'TIMEOUT') {
    return 'That took longer than expected, so I stopped waiting rather than leaving you hanging. Ask again and I will retry — your question was not lost.';
  }
  if (result?.category === 'INTEGRATION_CREDIT_EXHAUSTED') {
    return 'Curator’s AI service has temporarily reached its available capacity. Your question is valid and your collection is unchanged. Please try again once service is restored.';
  }
  if (result?.category === 'DAILY_RATE_LIMITED') {
    return 'You have reached the AI service’s daily limit. Curator’s AI access resets at midnight UTC. Your question is valid and your collection is unchanged; please try again after the reset.';
  }
  if (result?.category === 'RATE_LIMITED') {
    return 'Curator’s AI service is temporarily busy or has reached a service limit. Your question is valid and your collection is unchanged. Please try again later.';
  }
  if (result?.category === 'ACCESS_REQUIRED') return 'Curator could not verify your Pro access. Please check your subscription or contact support if you already have access.';
  if (result?.category === 'UNAUTHENTICATED') return 'Your session has expired. Please sign in again before using Curator.';
  if (result?.category === 'CONTEXT_TOO_LARGE') return 'This request includes more collection context than Curator can process at once. Please ask about a smaller part of your collection.';
  return 'Curator’s AI service could not complete that answer. Your collection is unchanged. Please try again later.';
}