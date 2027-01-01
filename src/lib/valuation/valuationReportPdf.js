/**
 * src/lib/valuation/valuationReportPdf.js
 *
 * Printable A4 rendering for any valuation report model.
 *
 * White paper, dark ink, one table per report, a totals block, the source
 * attribution and the uncertainty disclosures on every page footer, and a page
 * number so a printed schedule can be reassembled.
 */
import jsPDF from 'jspdf';

const MARGIN = 14;
const pageW=doc=>doc.internal.pageSize.getWidth();
const pageH=doc=>doc.internal.pageSize.getHeight();
const contentW=doc=>pageW(doc)-MARGIN*2;
const bottom=doc=>pageH(doc)-23;

const INK = [28, 24, 20];
const MUTED = [110, 102, 92];
const RULE = [222, 214, 202];
const GOLD = [150, 112, 52];

function money(value, currency = 'USD') {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function cellValue(row, column) {
  const raw = row?.[column.key];
  if (raw === null || raw === undefined || raw === '') return '—';
  if (column.format === 'currency') return money(raw);
  if (column.format === 'amount') return Number(raw).toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (column.format === 'percent') return `${Math.round(Number(raw))}%`;
  return String(raw);
}

function totalValue(total) {
  if (total?.format === 'currency') return money(total.value);
  return String(total?.value ?? '—');
}

function pageFooter(doc, page, totalPages, model) {
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, pageH(doc) - 16, pageW(doc) - MARGIN, pageH(doc) - 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...MUTED);
  const note = (model.disclosures || [])[0] || '';
  doc.text(doc.splitTextToSize(note, contentW(doc) - 24), MARGIN, pageH(doc) - 13);
  doc.text(`Page ${page} of ${totalPages}`, pageW(doc) - MARGIN, pageH(doc) - 6, { align: 'right' });
  doc.text(model.owner || '', MARGIN, pageH(doc) - 6);
}

function header(doc, model) {
  let y = MARGIN;
  doc.setFillColor(...INK);
  doc.rect(0, 0, pageW(doc), 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  const title=doc.splitTextToSize(model.title||'Collection report',contentW(doc));
  doc.text(title,MARGIN,y+5);
  y+=title.length*6+4;
  doc.setFont('helvetica','normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  const generated=model.generatedAt?new Date(model.generatedAt).toISOString().slice(0,10):'';
  const meta=doc.splitTextToSize('Generated '+generated+' | '+(model.owner||''),contentW(doc));
  doc.text(meta,MARGIN,y);y+=meta.length*3.7+2;
  for(const text of [model.purpose,model.attribution,model.note].filter(Boolean)){
    const lines=doc.splitTextToSize(text,contentW(doc));
    doc.text(lines,MARGIN,y);
    y+=lines.length*3.5+2;
  }
  return y+2;
}

function widths(doc,columns) {
  const sum=columns.reduce((n,column)=>n+(column.width||1),0);
  return columns.map(column=>(column.width||1)/sum*contentW(doc));
}

function drawTableHeader(doc, columns, y) {
  const sizes=widths(doc,columns);
  let x=MARGIN;
  doc.setFont('helvetica','bold');
  doc.setFontSize(8);
  doc.setTextColor(...GOLD);
  const cells=columns.map((column,index)=>doc.splitTextToSize(column.label,sizes[index]-2));
  const height=Math.max(1,...cells.map(cell=>cell.length))*3.4+2;
  doc.setFillColor(246,243,237);
  doc.rect(MARGIN,y-3,contentW(doc),height,'F');
  cells.forEach((lines,index)=>{
    doc.text(lines,x+1,y);
    x+=sizes[index];
  });
  return y+height+1;
}

/** Split tall cells across pages instead of clipping or drawing over the footer. */
function drawRows(doc,model,columns,y) {
  const sizes=widths(doc,columns);
  const nextPage=()=>{doc.addPage();y=drawTableHeader(doc,columns,header(doc,model));};
  y=drawTableHeader(doc,columns,y);
  for(const row of model.rows){
    doc.setFont('helvetica','normal');
    doc.setFontSize(8);
    const cells=columns.map((column,index)=>doc.splitTextToSize(cellValue(row,column),sizes[index]-2));
    const count=Math.max(1,...cells.map(cell=>cell.length));
    if(count*3.5+2<=bottom(doc)-65 && y+count*3.5+2>bottom(doc))nextPage();
    let offset=0;
    while(offset<count){
      const available=Math.floor((bottom(doc)-y-2)/3.5);
      if(available<1){nextPage();continue;}
      const take=Math.min(available,count-offset);
      doc.setFont('helvetica','normal');
      doc.setFontSize(8);
      doc.setTextColor(...INK);
      let x=MARGIN;
      cells.forEach((lines,index)=>{
        const part=lines.slice(offset,offset+take);
        const align=columns[index].align==='right'?'right':'left';
        if(part.length)doc.text(part,align==='right'?x+sizes[index]-1:x+1,y,{align});
        x+=sizes[index];
      });
      y+=take*3.5+2;
      doc.setDrawColor(...RULE);
      doc.line(MARGIN,y-2,pageW(doc)-MARGIN,y-2);
      offset+=take;
      if(offset<count)nextPage();
    }
  }
  return y;
}

/** Render a report model to a jsPDF document. */
export function buildValuationReportPdf(model = {}) {
  const doc = new jsPDF({ unit:'mm',format:'a4',orientation:model.id==='insurance_inventory'?'landscape':'portrait' });
  const columns=model.columns||[];
  let y=header(doc,model);
  const nextPage=()=>{doc.addPage();y=header(doc,model);};
  const ensure=(height)=>{if(y+height>bottom(doc))nextPage();};

  if(!model.rows?.length){
    doc.setFont('helvetica','italic');doc.setFontSize(9);doc.setTextColor(...MUTED);
    doc.text(model.emptyMessage||'No records.',MARGIN,y);y+=7;
  }else if(columns.length){
    y=drawRows(doc,model,columns,y);
  }

  if(model.totals?.length){
    ensure(10);y+=4;
    doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(...INK);
    doc.text('SUMMARY',MARGIN,y);y+=5;
    for(const total of model.totals){
      doc.setFont('helvetica','normal');doc.setFontSize(8);
      const value=doc.splitTextToSize(totalValue(total),contentW(doc)*.29);
      const label=doc.splitTextToSize(total.label,contentW(doc)*.67);
      const h=Math.max(value.length,label.length)*3.5+2;
      ensure(h);doc.setFont('helvetica','normal');doc.setFontSize(8);
      doc.setTextColor(...MUTED);doc.text(label,MARGIN,y);
      doc.setTextColor(...INK);doc.text(value,pageW(doc)-MARGIN,y,{align:'right'});y+=h;
    }
  }

  if(model.disclosures?.length>1){
    ensure(12);y+=4;
    doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...GOLD);
    doc.text('DISCLOSURES',MARGIN,y);y+=5;
    for(const disclosure of model.disclosures.slice(1)){
      doc.setFont('helvetica','normal');doc.setFontSize(8);
      const lines=doc.splitTextToSize(disclosure,contentW(doc));
      for(const line of lines){
        ensure(4);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...MUTED);
        doc.text(line,MARGIN,y);y+=3.5;
      }
      y+=2;
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let index = 1; index <= totalPages; index += 1) {
    doc.setPage(index);
    pageFooter(doc, index, totalPages, model);
  }

  return doc;
}

export function downloadValuationReport(model) {
  const doc = buildValuationReportPdf(model);
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`${model.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${stamp}.pdf`);
}

export function openValuationReportPreview(model) {
  const doc = buildValuationReportPdf(model);
  const url = doc.output('bloburl');
  window.open(url, '_blank');
}