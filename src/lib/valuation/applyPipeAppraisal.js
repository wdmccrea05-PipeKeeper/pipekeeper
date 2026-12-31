// Appraisals are returned and stored in USD, regardless of the display currency.
export function appraisalAmount(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > Number.MAX_SAFE_INTEGER / 100) return null;
  const cents = Math.round(numeric * 100);
  return cents > 0 ? cents / 100 : null;
}

/** Save only the accepted estimate, then read the actual record back. Never
 * manufacture a successful local update if the server did not persist it. */
export async function applyPipeAppraisal({ pipeId, userEmail, value, update, read }) {
  const amount = appraisalAmount(value);
  if (!pipeId || !userEmail) throw new Error('Please sign in and reopen the pipe before saving.');
  if (amount == null) throw new Error('The appraisal did not return a valid positive amount.');
  const before = await read(pipeId);
  if (!before || String(before.id) !== String(pipeId) || before.created_by !== userEmail) {
    throw new Error('This pipe could not be verified as part of your collection.');
  }
  await update('Pipe', pipeId, { estimated_value: amount }, userEmail);
  const fresh = await read(pipeId);
  if (!fresh || String(fresh.id) !== String(pipeId) || fresh.created_by !== userEmail || appraisalAmount(fresh.estimated_value) !== amount) {
    throw new Error('The saved amount could not be verified. Reopen the pipe to check its value before trying again.');
  }
  return fresh;
}
