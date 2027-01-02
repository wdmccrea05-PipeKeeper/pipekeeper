import { jsPDF } from 'jspdf';
import { privateQrPrintHtml } from './privateLabelQr.js';
import { downloadBlob } from '../reports/browserDownload.js';

// US-letter, 38 mm labels, 4 columns × 6 rows, 24 labels per page.
// All QR images include their existing four-module quiet zone. No record metadata.
export const PRIVATE_QR_LAYOUT = Object.freeze({ paper: 'letter', labelMm: 38, gapMm: 4, cols: 4, rows: 6 });
export function createPrivateQrPdf(images) {
  privateQrPrintHtml(images); // same strict validation and 120-item ceiling as print
  const {paper,labelMm,gapMm,cols,rows} = PRIVATE_QR_LAYOUT;
  const pdf = new jsPDF({orientation:'portrait',unit:'mm',format:paper,compress:true});
  const gridWidth = cols * labelMm + (cols - 1) * gapMm;
  const gridHeight = rows * labelMm + (rows - 1) * gapMm;
  const left = (pdf.internal.pageSize.getWidth() - gridWidth) / 2;
  const top = (pdf.internal.pageSize.getHeight() - gridHeight) / 2;
  pdf.setProperties({title:'CollectionKeeper private QR labels',subject:'Print at actual size (100%)'});
  const capacity = cols * rows;
  images.forEach((image,i)=>{
    if(i && i % capacity === 0) pdf.addPage();
    const position = i % capacity;
    const x = left + (position % cols) * (labelMm + gapMm);
    const y = top + Math.floor(position / cols) * (labelMm + gapMm);
    pdf.addImage(image,'PNG',x,y,labelMm,labelMm);
    pdf.setDrawColor(170);
    pdf.setLineWidth(0.15);
    pdf.rect(x-0.25,y-0.25,labelMm+0.5,labelMm+0.5);
  });
  return pdf;
}

export function downloadPrivateQrSheet(html, doc = document) {
  // Accept only the exact canonical sheet generated after owner verification.
  if(typeof html !== 'string') throw Error('Invalid QR sheet');
  const images = [...html.matchAll(/<article><img alt="Private QR label" src="(data:image\/png;base64,[A-Za-z0-9+/]+={0,2})"><\/article>/g)].map(match=>match[1]);
  if(privateQrPrintHtml(images) !== html) throw Error('Invalid QR sheet');
  const pdf = createPrivateQrPdf(images);
  downloadBlob(pdf.output('blob'),'collectionkeeper-private-qr-labels.pdf',doc);
}
