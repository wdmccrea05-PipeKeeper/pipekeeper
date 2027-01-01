// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsPDF } from 'jspdf';
import { downloadBlob, DOWNLOAD_URL_LIFETIME_MS, escapeCsvCell, PDF_MIME, XLSX_MIME, reportResponseBlob } from './browserDownload';
import { escapeReportHtml, reportImageSource } from './reportMarkup';
import { encodeReportBytes } from '../../../base44/shared/encodeReportBytes.ts';
import { renderUsageReportPdf } from '../../../base44/shared/usageReportData.ts';

describe('browser report file safety', () => {
  afterEach(()=>vi.useRealTimers());
  function fixture() {
    const url = {createObjectURL:vi.fn(()=> 'blob:local'),revokeObjectURL:vi.fn()};
    const link = {style:{},click:vi.fn(),remove:vi.fn()};
    return {url,link,doc:{defaultView:{URL:url},createElement:vi.fn(()=>link),body:{appendChild:vi.fn()}}};
  }
  it('keeps object URL alive after the click for slow browsers, then frees it',()=>{
    vi.useFakeTimers();
    const {url,link,doc}=fixture();
    const blob=new Blob(['data']);
    downloadBlob(blob,'collection.csv',doc);
    expect(url.createObjectURL).toHaveBeenCalledWith(blob);
    expect(doc.body.appendChild).toHaveBeenCalledWith(link);
    expect(link.download).toBe('collection.csv');
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(DOWNLOAD_URL_LIFETIME_MS-1);
    expect(url.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:local');
  });
  it('cleans up immediately if a click fails',()=>{
    const {url,link,doc}=fixture();
    link.click.mockImplementation(()=>{throw new Error('blocked')});
    expect(()=>downloadBlob(new Blob(),'report.pdf',doc)).toThrow('blocked');
    expect(url.revokeObjectURL).toHaveBeenCalledWith('blob:local');
    expect(link.remove).toHaveBeenCalledOnce();
  });
  it.each(['=SUM(A1)', ' +25', '-test', '@example', '\tleading', '\nleading', '\uFEFF=1'])('neutralizes spreadsheet formula input %j', value=>{
    expect(escapeCsvCell(value)).toBe('"\''+value+'"');
  });
  it('preserves negative numeric values and escaped multiline quoted text',()=>{
    expect(escapeCsvCell(-4)).toBe('"-4"');
    expect(escapeCsvCell('A, "B"\nC')).toBe('"A, ""B""\nC"');
    expect(escapeCsvCell(null)).toBe('""');
  });
  it('round-trips a real multi-page rendered PDF without losing long notes',async()=>{
    const pdf=new jsPDF({compress:false});
    const logs=[{date:'2027-01-01',pipe_name:'FIRST_RECORD',blend_name:'Unit sample',notes:'long note '.repeat(1800)+'END_OF_NOTES'},{date:'2027-01-01',pipe_name:'FINAL_RECORD',blend_name:'Unit sample',bowls_used:0}];
    renderUsageReportPdf(pdf,logs,'2027-01-01','2027-01-01');
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    const contents=pdf.output();
    expect(contents).toContain('FIRST_RECORD');
    expect(contents).toContain('END_OF_NOTES');
    expect(contents).toContain('FINAL_RECORD');
    expect(contents).toContain('Bowls: 0');
    const bytes=pdf.output('arraybuffer');
    const blob=reportResponseBlob({base64:encodeReportBytes(bytes),mime_type:PDF_MIME},PDF_MIME);
    expect(blob.type).toBe(PDF_MIME);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array(bytes));
  });
  it('recognizes XLSX ZIP signature and rejects incorrect response type or bytes',async()=>{
    const signature=new Uint8Array([80,75,3,4,0,1,2]);
    const blob=reportResponseBlob({base64:encodeReportBytes(signature),mime_type:XLSX_MIME},XLSX_MIME);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(signature);
    expect(()=>reportResponseBlob({base64:'e30=',mime_type:PDF_MIME},PDF_MIME)).toThrow();
    expect(()=>reportResponseBlob({base64:encodeReportBytes(signature),mime_type:XLSX_MIME},PDF_MIME)).toThrow();
    expect(()=>reportResponseBlob({base64:'!@#',mime_type:PDF_MIME},PDF_MIME)).toThrow();
  });
  it('escapes collector markup and accepts only supported image sources',()=>{
    expect(escapeReportHtml('<img src="x" onerror=\'run()\'>&')).toBe('&lt;img src=&quot;x&quot; onerror=&#39;run()&#39;&gt;&amp;');
    expect(reportImageSource('javascript:alert(1)')).toBeNull();
    expect(reportImageSource('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(reportImageSource('https://user:pass@example.com/image.png')).toBeNull();
    expect(reportImageSource('https://example.com/image.png?x=1&y=2')).toContain('&amp;');
    expect(reportImageSource('data:image/png;base64,AA==')).toBe('data:image/png;base64,AA==');
  });
});
