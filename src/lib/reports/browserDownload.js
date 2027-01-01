// Local exports are private. Keep their URL alive long enough for Safari/iOS
// and other browsers to resolve the navigation, then release it.
export const DOWNLOAD_URL_LIFETIME_MS = 60_000;

export function downloadBlob(blob, filename, doc = document) {
  const urlApi = doc.defaultView?.URL || URL;
  const url = urlApi.createObjectURL(blob);
  let link;
  let clicked = false;
  try {
    link = doc.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    doc.body.appendChild(link);
    link.click();
    clicked = true;
  } finally {
    link?.remove();
    if (clicked) setTimeout(() => urlApi.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
    else urlApi.revokeObjectURL(url);
  }
}

// Quote every cell, preserve numeric values, and neutralize formula-looking
// collector-supplied strings, including leading whitespace or a BOM.
export function escapeCsvCell(value) {
  const text = String(value ?? '');
  const dangerous = typeof value === 'string' &&
    (/^[\t\r\n]/.test(text) || /^[\s\uFEFF]*[=+@\-]/.test(text));
  return '"' + (dangerous ? "'" + text : text).replace(/"/g, '""') + '"';
}

export const PDF_MIME = 'application/pdf';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The Base44 function transport is JSON-safe. Reject invalid response bodies
// instead of presenting JSON/errors or a corrupt blob as a downloaded report.
export function reportResponseBlob(data, mime) {
  if (!data || typeof data.base64 !== 'string' || !data.base64 || data.mime_type !== mime) {
    throw new Error('The report service did not return the requested file type.');
  }
  const bytes = Uint8Array.from(atob(data.base64), char => char.charCodeAt(0));
  const magic = mime === PDF_MIME ? [37, 80, 68, 70, 45] : mime === XLSX_MIME ? [80, 75, 3, 4] : null;
  if (!magic || !magic.every((byte, i) => bytes[i] === byte)) throw new Error('The report file is invalid.');
  return new Blob([bytes], { type: mime });
}
