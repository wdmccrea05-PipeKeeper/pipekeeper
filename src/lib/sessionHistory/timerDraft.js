// Timer-only draft. Never store the owner's journal content or attach a draft
// automatically to a different record. Scope by account and module.
export function timerDraftKey(user, module) {
  const account = user?.id || user?.email;
  return account && ['pipe','cigar'].includes(module) ? 'ck-timer-v1:' + encodeURIComponent(account) + ':' + module : null;
}
export function readTimerDraft(key, storage = globalThis.localStorage, now = Date.now()) {
  if (!key) return null;
  try {
    const timer = JSON.parse(storage.getItem(key));
    if (!timer || typeof timer.id !== 'string' || !Number.isFinite(timer.seconds) || timer.seconds < 0 ||
      (timer.startedAt !== null && (!Number.isFinite(timer.startedAt) || timer.startedAt > now)) ||
      !Number.isFinite(timer.updatedAt) || timer.updatedAt > now || now - timer.updatedAt > 24*60*60*1000) return null;
    if (timer.seconds + (timer.startedAt === null ? 0 : Math.floor((now - timer.startedAt)/1000)) > 86400) return null;
    return timer;
  } catch { return null; }
}
export function writeTimerDraft(key, timer, storage = globalThis.localStorage, now = Date.now()) {
  if (!key || !timer?.id) return;
  try { storage.setItem(key, JSON.stringify({...timer,updatedAt:now})); } catch { /* storage unavailable */ }
}
export function clearTimerDraft(key, timerId, storage = globalThis.localStorage) {
  if (!key || !timerId) return;
  try {
    const current = JSON.parse(storage.getItem(key));
    if (current?.id === timerId) storage.removeItem(key);
  } catch { /* storage unavailable */ }
}
export function newTimer(now = Date.now()) {
  return { id: globalThis.crypto?.randomUUID?.() || String(now)+'-'+Math.random().toString(36).slice(2), seconds:0,startedAt:now };
}
