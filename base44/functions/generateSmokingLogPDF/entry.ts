import { encodeReportBytes } from '../../shared/encodeReportBytes.ts';
import { requireEntitlement } from '../../shared/requireEntitlement.ts';
import { readUsageReportLogs, usageReportRange, renderUsageReportPdf } from '../../shared/usageReportData.ts';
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
    renderUsageReportPdf(doc, filteredLogs, startDate, endDate);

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