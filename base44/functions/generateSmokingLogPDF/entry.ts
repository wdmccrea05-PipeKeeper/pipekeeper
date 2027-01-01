import { encodeReportBytes } from '../../shared/encodeReportBytes.ts';
import { requireEntitlement } from '../../shared/requireEntitlement.ts';
import { readUsageReportLogs, usageReportRange, usageReportRow } from '../../shared/usageReportData.ts';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { jsPDF } from 'npm:jspdf@2.5.1';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (String(user.role || '').toLowerCase() !== 'admin') {
      const gate = await requireEntitlement(req, 'EXPORT_REPORTS');
      if (!gate.ok) return Response.json({ error: gate.error || 'Export access required' }, { status: gate.status || 403 });
    }

    const payload = await req.json().catch(() => ({}));
    const { startDate, endDate } = payload || {};
    const range = usageReportRange(startDate, endDate);
    if (!range) return Response.json({ error: 'Valid start and end dates are required' }, { status: 400 });
    const filteredLogs = await readUsageReportLogs(base44.entities.SmokingLog, {id:user.id,email:user.email}, range);

    if (filteredLogs.length === 0) {
      return Response.json({ 
        error: 'No smoking sessions found in the selected date range. Try expanding your date range.' 
      }, { status: 400 });
    }

    const doc = new jsPDF();
    let y = 24;
    const pageHeader = () => {
      doc.setFontSize(10);
      doc.text('CollectionKeeper — Smoking Log Report', 14, 12);
      doc.setFontSize(8);
      doc.text(startDate + ' to ' + endDate + ' (UTC dates) | ' + filteredLogs.length + ' records', 14, 18);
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
    for (const log of filteredLogs) {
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

    const pdfBytes = doc.output('arraybuffer');
    if (payload.response_format === 'base64') return Response.json({ base64: encodeReportBytes(pdfBytes), mime_type: 'application/pdf' });
    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=smoking-log-${startDate}-to-${endDate}.pdf`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});