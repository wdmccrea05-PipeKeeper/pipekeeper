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
// One visible cigar duration; preserve historic approximate/actual differences on unrelated edits.
export function recordedSessionDuration(record = {}, cigar=false) {
  const fields=cigar?[record.duration_actual_minutes,record.duration_minutes]:[record.duration_minutes];
  for(const value of fields)try{const duration=optionalNumber(value,1440);if(duration!=null)return duration;}catch{}
  return null;
}
export function cigarDurationDraft(record = {}) {
  return String(recordedSessionDuration(record,true) ?? '');
}
export function cigarDurationFields(form, previous = null, now = Date.now()) {
  if (previous && !form._timer && String(form.duration_minutes ?? '') === cigarDurationDraft(previous)) return {};
  const duration = durationMinutes(form, now);
  if (duration == null && !previous) return {};
  return {
    duration_minutes: duration,
    duration_actual_minutes: form._timer ? duration : null,
  };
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

// Compare only records for the same catalog item(s), never infer a target.
export function summarizeSessionHistory(selected, rows) {
  if (!selected || !selected.comparisonKey) return { count: 0, median: null };
  const dates = rows.filter(row => row.id !== selected.id && row.moduleType === selected.moduleType && row.comparisonKey === selected.comparisonKey && row.date < selected.date && row.duration != null && Number.isFinite(Number(row.duration)) && Number(row.duration) > 0)
    .map(row => Number(row.duration)).sort((a,b)=>a-b);
  const count = dates.length;
  if (!count) return { count, median: null };
  const middle = Math.floor(count/2);
  return { count, median: count % 2 ? dates[middle] : (dates[middle-1]+dates[middle])/2 };
}
