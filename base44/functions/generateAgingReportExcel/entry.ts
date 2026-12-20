import { encodeReportBytes } from '../../shared/encodeReportBytes.ts';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import * as XLSX from 'npm:xlsx@0.18.5';
import { differenceInMonths } from 'npm:date-fns@3.6.0';
import { requireEntitlement } from '../../shared/requireEntitlement.ts';
import { fetchAllEntitiesServer } from '../../shared/fetchAllEntitiesServer.ts';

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

    const getAgingStatus = (months: number, potential: string): string => {
      if (potential === 'Excellent') return months >= 24 ? 'Ready' : 'Aging';
      if (potential === 'Good') return months >= 12 ? 'Ready' : 'Aging';
      if (potential === 'Fair') return months >= 3 ? 'Ready' : 'Aging';
      return 'Ready'; // Poor/unknown = best fresh, always ready
    };

    const payload = await req.json();
    const { startDate, endDate } = payload || {};
    if (!startDate || !endDate || !Number.isFinite(Date.parse(startDate)) || !Number.isFinite(Date.parse(endDate)) || Date.parse(startDate) > Date.parse(endDate)) {
      return Response.json({ error: 'Valid start and end dates are required' }, { status: 400 });
    }

    const blends = await fetchAllEntitiesServer(base44.entities.TobaccoBlend, { created_by: user.email }, '-created_date', 5000, 200, 'agingReportExcel:blends');
    const cellarLogs = await fetchAllEntitiesServer(base44.entities.CellarLog, { created_by: user.email }, '-date', 5000, 200, 'agingReportExcel:cellarLogs');

    const startDateObj = new Date(startDate);
    const endDateObj = new Date(endDate);

    const cellaredBlends = blends.filter(b => {
      const hasCellared = (b.tin_tins_cellared || 0) > 0 || 
                          (b.bulk_cellared || 0) > 0 || 
                          (b.pouch_pouches_cellared || 0) > 0;
      return hasCellared;
    });

    const agingData = cellaredBlends
      .map(b => {
        const dates = [b.tin_cellared_date, b.bulk_cellared_date, b.pouch_cellared_date].filter(Boolean);
        const oldestDate = dates.length > 0 ? new Date(Math.min(...dates.map(d => new Date(d)))) : null;
        
        if (!oldestDate || oldestDate < startDateObj || oldestDate > endDateObj) return null;

        const months = differenceInMonths(new Date(), oldestDate);
        const totalOz = Math.max(0, cellarLogs
          .filter(l => l.blend_id === b.id)
          .reduce((sum, l) => {
            const amt = Number(l.amount_oz) || 0;
            return l.transaction_type === 'added' ? sum + amt : sum - amt;
          }, 0));

        return {
          Blend: b.name,
          Manufacturer: b.manufacturer || 'Unknown',
          'Cellared Date': oldestDate.toLocaleDateString(),
          'Months Aging': months,
          'Total Oz': totalOz.toFixed(2),
          'Aging Potential': b.aging_potential || 'Unknown',
          Status: getAgingStatus(months, b.aging_potential || 'Poor')
        };
      })
      .filter(Boolean)
      .sort((a, b) => parseInt(b['Months Aging']) - parseInt(a['Months Aging']));

    const worksheet = XLSX.utils.json_to_sheet(agingData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Aging Report');

    worksheet['!cols'] = [
      { wch: 30 },
      { wch: 25 },
      { wch: 15 },
      { wch: 15 },
      { wch: 12 },
      { wch: 18 },
      { wch: 12 }
    ];

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    if (payload.response_format === 'base64') return Response.json({ base64: encodeReportBytes(excelBuffer), mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return new Response(new Uint8Array(excelBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename=aging-report-${startDate}-to-${endDate}.xlsx`
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});