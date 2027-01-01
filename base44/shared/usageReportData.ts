/** Owner-scoped, complete report data. Never export an ambiguous partial page. */
const DAY_MS = 86400000;

function validDay(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00.000Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value ? time : NaN;
}

export function usageReportRange(start: unknown,end: unknown) {
  const from = validDay(start), last = validDay(end);
  if (!Number.isFinite(from) || !Number.isFinite(last) || from > last) return null;
  return { from, before: last + DAY_MS };
}

const norm = (value: unknown) => String(value || '').trim().toLowerCase();

export async function readUsageReportLogs(entity: any, user: {id:string,email:string}, range: {from:number,before:number}, pageSize=200, maxPages=200) {
  if (!user?.id || !norm(user.email)) throw new Error('Missing report owner');
  const records = new Map<string,any>();
  for (const filter of [{created_by_id:user.id},{created_by:user.email}]) {
    const seen = new Set<string>();
    let complete = false, skip = 0;
    for (let i=0;i<maxPages;i++) {
      const page = await entity.filter(filter,'id',pageSize,skip);
      if (!Array.isArray(page)) throw new Error('Invalid report history page');
      if (!page.length) { complete = true; break; }
      for (const row of page) {
        if (!row?.id || seen.has(row.id)) throw new Error('Partial or repeated report history page');
        seen.add(row.id);
        if ('created_by_id' in filter) {
          if (row.created_by_id !== user.id) throw new Error('Report query returned a different owner');
        } else {
          if (norm(row.created_by) !== norm(user.email)) throw new Error('Report query returned a different owner');
          if (row.created_by_id && row.created_by_id !== user.id) continue;
        }
        records.set(row.id,row);
      }
      skip += page.length;
    }
    if (!complete) throw new Error('Report history exceeded the safe page limit. Contact support for a complete history export.');
  }
  return [...records.values()].filter(row=>{
    const time=Date.parse(row.date);
    return Number.isFinite(time)&&time>=range.from&&time<range.before;
  }).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||String(a.id).localeCompare(String(b.id)));
}

export function usageReportRow(log: any) {
  return {
    Date: new Date(log.date).toISOString().slice(0,10),
    Pipe: log.pipe_name || log.external_pipe_name || 'Unknown',
    Tobacco: log.blend_name || log.external_blend_name || 'Unknown',
    Bowls: log.bowls_used ?? log.bowls_smoked ?? 1,
    'Duration (min)': log.duration_minutes ?? '',
    'Session rating': log.session_rating ?? '',
    'Recorded quantity (g)': log.recorded_quantity_grams ?? '',
    Condition: log.condition_observation || '',
    'Residual aroma': log.residual_aroma_observation || '',
    Location: log.session_location || '',
    Notes: log.notes || ''
  };
}

/** The injected PDF document keeps rendering independently testable. */
export function renderUsageReportPdf(doc: any, logs: any[], startDate: string, endDate: string) {
    let y = 24;
    const pageHeader = () => {
      doc.setFontSize(10);
      doc.text('CollectionKeeper — Smoking Log Report', 14, 12);
      doc.setFontSize(8);
      doc.text(startDate + ' to ' + endDate + ' (UTC dates) | ' + logs.length + ' records', 14, 18);
    };
    const nextPage = () => { doc.addPage(); pageHeader(); y = 24; };
    const paragraph = (value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(9);
      for (const line of doc.splitTextToSize(value, 182)) {
        if (y > 272) nextPage();
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(9);
        doc.text(line, 14, y);
        y += 4.5;
      }
    };
    pageHeader();
    for (const log of logs) {
      const row = usageReportRow(log);
      if (y > 250) nextPage();
      paragraph(row.Date + ' | ' + row.Pipe + ' | ' + row.Tobacco, true);
      // The PDF and workbook use the same data projection and do not omit long notes.
      for (const [label, value] of Object.entries(row)) {
        if (['Date','Pipe','Tobacco'].includes(label) || value === '' || value == null) continue;
        paragraph(label + ': ' + String(value));
      }
      y += 4;
    }
    for (let page = 1; page <= doc.getNumberOfPages(); page++) {
      doc.setPage(page); doc.setFontSize(8);
      doc.text('Page ' + page + ' of ' + doc.getNumberOfPages(), 196, 286, {align:'right'});
    }

}
