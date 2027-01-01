// Escape collector-controlled text before placing it in printable HTML.
export function escapeReportHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

// Report preview and print may load existing collector-provided photos only.
export function reportImageSource(value) {
  if (typeof value !== 'string') return null;
  const text=value.trim();
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(text)) return escapeReportHtml(text);
  try {
    const url=new URL(text);
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password) return null;
    return escapeReportHtml(url.href);
  } catch { return null; }
}
