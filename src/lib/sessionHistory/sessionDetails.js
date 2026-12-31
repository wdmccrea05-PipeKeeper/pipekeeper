export function elapsedSeconds(timer, now = Date.now()) {
  if (!timer) return 0;
  return Math.max(0, Number(timer.seconds) || 0) + (timer.startedAt == null ? 0 : Math.max(0, Math.floor((now - timer.startedAt) / 1000)));
}
export function optionalNumber(value, max, min = 0) {
  if (value == null || String(value).trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error('Invalid session detail');
  return n;
}
export function durationMinutes(form, now = Date.now()) {
  if (form._timer) {
    const seconds = elapsedSeconds(form._timer, now);
    return seconds > 0 ? optionalNumber(Math.round(seconds / 60 * 100) / 100, 1440) : null;
  }
  return optionalNumber(form.duration_minutes, 1440);
}
export function pipeSessionDetails(form, now = Date.now()) {
  const text = key => String(form[key] ?? '').trim().slice(0, 500) || null;
  const rating = optionalNumber(form.session_rating, 5, 1);
  if (rating != null && !Number.isInteger(rating)) throw new Error('Invalid session rating');
  return {
    duration_minutes: durationMinutes(form, now),
    session_rating: rating,
    recorded_quantity_grams: optionalNumber(form.recorded_quantity_grams, 1000),
    condition_observation: text('condition_observation'),
    residual_aroma_observation: text('residual_aroma_observation'),
    session_location: text('session_location'),
  };
}
export function sessionDetailsDraft(log = {}) {
  return Object.fromEntries(['duration_minutes','session_rating','recorded_quantity_grams','condition_observation','residual_aroma_observation','session_location'].map(k => [k, log[k] ?? '']));
}
