/**
 * reportExport.js
 *
 * One export path for every report in the Reporting Center: CSV for the data,
 * PDF for the printable document, plus the filename convention.
 *
 * The exports read the result object produced by runReport, so they always
 * contain exactly what is on screen — same filters, same generation date.
 */

import { jsPDF } from "jspdf";
import { downloadCsvFile } from "./collectionReportCsv";
import { toNumber } from "./reportModel";

const PAGE = { width: 210, height: 297, margin: 14 };
const INK = "#1f1a15";
const MUTED = "#6b6259";

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 10);
}

function formatCell(value, column) {
  if (value == null || value === "" || value === "—") return "";
  if (column?.format === "currency") {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(2) : String(value);
  }
  if (column?.format === "percent") return `${value}%`;
  if (column?.format === "date") return formatDate(value);
  if (column?.format === "number") {
    const number = Number(value);
    return Number.isFinite(number) ? String(Math.round(number * 100) / 100) : String(value);
  }
  return String(value);
}

function csvCell(value) {
  const text = String(value ?? "");
  const guarded = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function buildReportCsv(result) {
  const rows = [];
  rows.push(["Report", result.title]);
  rows.push(["Description", result.description]);
  rows.push(["Generated", new Date(result.generatedAt).toISOString()]);
  rows.push(["Filters", result.filtersLabel]);
  rows.push(["Records in scope", result.recordCount]);
  rows.push([]);

  if (result.empty) {
    rows.push(["Result", result.empty]);
    return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  }

  if (result.kpis.length > 0) {
    rows.push(["Summary measure", "Value", "Note"]);
    result.kpis.forEach((kpi) => rows.push([kpi.label, kpi.value, kpi.sub || ""]));
    rows.push([]);
  }

  (result.charts || []).forEach(chart => {
    if (!chart.data?.length) return;
    rows.push([chart.title], ["Category", "Value"]);
    chart.data.forEach(entry => rows.push([entry.name, entry.value]));
    rows.push([]);
  });
  result.tables.forEach((table) => {
    if (!table.rows.length) { if(table.note) rows.push([table.title],["Note",table.note],[]); return; }
    rows.push([table.title]);
    rows.push(table.columns.map((column) => column.label));
    table.rows.forEach((row) => {
      rows.push(table.columns.map((column) => formatCell(row[column.key], column)));
    });
    if (table.note) rows.push(["Note", table.note]);
    rows.push([]);
  });

  if (result.insights.length > 0) {
    rows.push(["Observation", "Detail"]);
    result.insights.forEach((insight) => rows.push([insight.title, insight.text]));
    rows.push([]);
  }

  if (result.recommendations?.length) {
    rows.push([result.id==="strategy"?"Prioritized decisions":"Suggested record review", "Detail"]);
    result.recommendations.forEach(entry => rows.push([entry.title, entry.text]));
    rows.push([]);
  }
  if (result.disclosures.length > 0) {
    rows.push(["Disclosure"]);
    result.disclosures.forEach((text) => rows.push([text]));
  }

  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadReportCsv(result) {
  downloadCsvFile(buildReportCsv(result), reportFilename(result, "csv"));
}

export function reportFilename(result, extension) {
  const date = new Date(result?.generatedAt || Date.now()).toISOString().slice(0, 10);
  return `collection-report-${result?.id || "report"}-${date}.${extension}`;
}

const ACCENT = "#937039";
const LIGHT = "#F5F2EC";
const USABLE = PAGE.width - PAGE.margin * 2;
const BOTTOM = PAGE.height - 17;
const TABLE_LIMIT = 200;

export function createReportPdf(result) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 18;
  const safe = value => String(value ?? "").replace(/–|—/g, "-").replace(/→/g, " to ").replace(/★/g,"*").replace(/≤/g,"<=").replace(/≥/g,">=");
  const font = (size=9,bold=false,color=INK)=>{
    doc.setFont("helvetica",bold?"bold":"normal"); doc.setFontSize(size); doc.setTextColor(color);
  };
  const pageHeader = () => {
    font(8,true,ACCENT);
    doc.text("COLLECTIONKEEPER   /   COLLECTION INTELLIGENCE",PAGE.margin,10);
    doc.setDrawColor(ACCENT);
    doc.line(PAGE.margin,13,PAGE.width-PAGE.margin,13);
  };
  pageHeader();
  const nextPage = ()=>{doc.addPage(); pageHeader(); y=19;};
  const ensure = height=>{ if(y+height>BOTTOM) nextPage(); };
  const wrap=(value,width=USABLE)=>doc.splitTextToSize(safe(value),width);
  const paragraph=(value,{size=9,bold=false,color=INK,gap=2,width=USABLE,x=PAGE.margin}={})=>{
    font(size,bold,color);
    const lines=wrap(value,width);
    const lineH=size*0.42+0.6;
    for(const line of lines){
      ensure(lineH); font(size,bold,color);
      doc.text(line,x,y+lineH-1); y+=lineH;
    }
    y+=gap;
  };
  const heading=title=>{
    font(11,true,ACCENT);
    const lines=wrap(title); const h=lines.length*4.8+3;
    ensure(h+7); font(11,true,ACCENT);
    doc.text(lines,PAGE.margin,y+4); y+=h;
  };
  paragraph(result.title,{size:19,bold:true,gap:3});
  paragraph(result.description,{size:10,color:MUTED});
  paragraph("Generated: "+new Date(result.generatedAt).toISOString().slice(0,16).replace("T"," ")+" UTC",{size:8,color:MUTED,gap:0});
  paragraph("Filters: "+result.filtersLabel,{size:8,color:MUTED,gap:0});
  paragraph("Records in scope: "+result.recordCount+"  |  Currency: "+(result.currency||"USD"),{size:8,color:MUTED,gap:4});
  if(result.empty) paragraph(result.empty,{bold:true});
  else {
    if(result.kpis.length){
      heading("Summary");
      for(let i=0;i<result.kpis.length;i+=2){
        const w=(USABLE-3)/2;
        const boxes=result.kpis.slice(i,i+2).map(kpi=>{
          font(8,true,MUTED); const labels=wrap(kpi.label,w-6);
          font(14,true,INK);const values=wrap(kpi.value,w-6);
          font(8,false,MUTED);const notes=wrap(kpi.sub||"",w-6);
          return {labels,values,notes,height:labels.length*3.4+values.length*6+notes.length*3.5+8};
        });
        const height=Math.max(...boxes.map(box=>box.height));
        ensure(height+2);
        boxes.forEach((box,index)=>{
          const x=PAGE.margin+index*(w+3);
          doc.setFillColor(LIGHT);doc.roundedRect(x,y,w,height,1.5,1.5,"F");
          let top=y+4;
          font(8,true,MUTED);doc.text(box.labels,x+3,top);top+=box.labels.length*3.4+1;
          font(14,true,INK);doc.text(box.values,x+3,top+2);top+=box.values.length*6+1;
          font(8,false,MUTED);doc.text(box.notes,x+3,top);
        });
        y+=height+3;
      }
    }
    const entries=(title,values)=>{
      if(!values?.length)return;
      heading(title);
      values.forEach(entry=>{
        ensure(11);paragraph(entry.title,{bold:true,gap:0});
        paragraph(entry.text,{gap:3});
      });
    };
    entries("Key findings",result.insights);
    entries("Suggested record review",result.recommendations);
    for(const chart of result.charts||[]){
      const data=(chart.data||[]).filter(row=>row.value!=null&&Number.isFinite(Number(row.value)));
      if(!data.length)continue;
      const trend=chart.type==="line"&&data.length>1;
      ensure(trend?61:21);heading(chart.title);
      if(trend){
        ensure(47);
        const min=Math.min(0,...data.map(row=>Number(row.value))),max=Math.max(1,...data.map(row=>Number(row.value)));
        const x=PAGE.margin+8,w=USABLE-15,h=30,start=y+2;
        const px=i=>x+i*w/(data.length-1), py=v=>start+h-(v-min)/(max-min||1)*h;
        doc.setDrawColor("#D4CDC2");doc.line(x,start+h,x+w,start+h);
        doc.setDrawColor(ACCENT);doc.setLineWidth(.5);
        data.forEach((row,i)=>{if(i)doc.line(px(i-1),py(Number(data[i-1].value)),px(i),py(Number(row.value)));});
        font(7,false,MUTED);doc.text(safe(data[0].name),x,start+h+4);doc.text(safe(data.at(-1).name),x+w,start+h+4,{align:"right"});
        y+=41;
      }
      const max=Math.max(1,...data.map(row=>Math.abs(Number(row.value))));
      const labelW=69,barW=USABLE-labelW-25;
      for(const row of data){
        font(8,false,INK);const lines=wrap(row.name,labelW-3);
        const height=Math.max(6,lines.length*3.5+2);
        ensure(height+1);font(8,false,INK);
        doc.text(lines,PAGE.margin,y+3.5);
        if(!trend&&Number(row.value)>=0){
          doc.setFillColor(LIGHT);doc.rect(PAGE.margin+labelW,y+1,barW,3,"F");
          doc.setFillColor(ACCENT);doc.rect(PAGE.margin+labelW,y+1,barW*Number(row.value)/max,3,"F");
        }
        font(8,true,INK);doc.text(safe(Math.round(Number(row.value)*100)/100),PAGE.width-PAGE.margin,y+3.6,{align:"right"});
        y+=height;
      }
      y+=3;
    }
    for(const table of result.tables||[]){
      if(!table.rows?.length){
        if(table.note)paragraph(table.title+": "+table.note,{color:MUTED,size:8});
        continue;
      }
      const columns=table.columns||[];
      if(!columns.length)continue;
      const weights=columns.map(col=>col.pdfWidth||(/why|detail|note|match|focus|designation|methodology/i.test(col.key)?1.65:col.format?0.78:1.15));
      const scale=weights.reduce((a,b)=>a+b,0), widths=weights.map(weight=>USABLE*weight/scale);
      const tableHeader=(continued=false)=>{
        heading(table.title+(continued?" (continued)":""));
        font(8,true,INK);
        const cells=columns.map((col,i)=>wrap(col.label,widths[i]-3));
        const h=Math.max(...cells.map(cell=>cell.length))*3.5+4;
        ensure(h+8);doc.setFillColor(LIGHT);doc.rect(PAGE.margin,y,USABLE,h,"F");
        let x=PAGE.margin;
        cells.forEach((lines,i)=>{doc.text(lines,x+1.5,y+3.5);x+=widths[i];});
        y+=h;
      };
      ensure(33);tableHeader();
      const exportRows=table.fullPdf?table.rows:table.rows.slice(0,TABLE_LIMIT);
      for(const [index,row] of exportRows.entries()){
        font(8,false,INK);
        const cells=columns.map((col,i)=>wrap(formatCell(row[col.key],col)||"-",widths[i]-3));
        const count=Math.max(...cells.map(cell=>cell.length),1);
        const rowHeight=count*3.5+3;
        if(rowHeight<=220 && y+rowHeight>BOTTOM){nextPage();tableHeader(true);}
        let offset=0;
        while(offset<count){
          if(BOTTOM-y<9){nextPage();tableHeader(true);}
          const maxLines=Math.max(1,Math.floor((BOTTOM-y-3)/3.5));
          const take=Math.min(count-offset,maxLines);
          const height=take*3.5+3;
          if(index%2===1){doc.setFillColor("#FAF9F6");doc.rect(PAGE.margin,y,USABLE,height,"F");}
          font(8,false,INK);let x=PAGE.margin;
          cells.forEach((lines,i)=>{
            const part=lines.slice(offset,offset+take);
            if(part.length)doc.text(part,x+1.5,y+3.5);
            x+=widths[i];
          });
          y+=height;offset+=take;
          if(offset<count){nextPage();tableHeader(true);}
        }
      }
      if(!table.fullPdf&&table.rows.length>TABLE_LIMIT)paragraph("Showing "+TABLE_LIMIT+" of "+table.rows.length+" rows. CSV includes all rows in this report table.",{size:8,color:MUTED});
      if(table.note)paragraph(table.note,{size:8,color:MUTED});
      y+=3;
    }
  }
  if(result.disclosures?.length){
    heading("Methodology and limitations");
    for(const note of result.disclosures)paragraph(note,{size:8,color:MUTED});
  }
  const pages=doc.getNumberOfPages();
  for(let page=1;page<=pages;page++){
    doc.setPage(page);font(8,false,MUTED);
    doc.setDrawColor("#D4CDC2");doc.line(PAGE.margin,PAGE.height-13,PAGE.width-PAGE.margin,PAGE.height-13);
    doc.text("Generated "+new Date(result.generatedAt).toISOString().slice(0,10),PAGE.margin,PAGE.height-8);
    doc.text("Page "+page+" of "+pages,PAGE.width-PAGE.margin,PAGE.height-8,{align:"right"});
  }
  return doc;
}

export function downloadReportPdf(result) {
  const doc = createReportPdf(result);
  doc.save(reportFilename(result, "pdf"));
}

export function chartValueTotal(chart) {
  return (chart?.data || []).reduce((sum, row) => sum + toNumber(row.value), 0);
}