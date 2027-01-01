import { encodeReportBytes } from '../../shared/encodeReportBytes.ts';
import { requireEntitlement } from '../../shared/requireEntitlement.ts';
import { readUsageReportLogs, usageReportRange, usageReportRow } from '../../shared/usageReportData.ts';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import * as XLSX from 'npm:xlsx@0.18.5';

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

    const rows = filteredLogs.map(usageReportRow);

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Smoking Log');

    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 25 },
      { wch: 30 },
      { wch: 8 },
      { wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 25 }, { wch: 25 }, { wch: 25 },
      { wch: 40 }
    ];

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    if (payload.response_format === 'base64') return Response.json({ base64: encodeReportBytes(excelBuffer), mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return new Response(new Uint8Array(excelBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename=smoking-log-${startDate}-to-${endDate}.xlsx`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});