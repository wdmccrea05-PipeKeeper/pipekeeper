import QRCode from 'qrcode';
import {parsePrivateLabel} from './privateLabelReference.js';
// Render locally: no remote QR service receives the private reference.
export async function renderPrivateLabelQr(reference){
 if(!parsePrivateLabel(reference))throw Error('Invalid label reference');
 return QRCode.toDataURL(reference,{errorCorrectionLevel:'M',margin:4,width:320,type:'image/png'});
}

export function privateQrPrintHtml(images){
 if(!Array.isArray(images)||!images.length||images.length>120||images.some(v=>typeof v!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))throw Error('Invalid QR sheet');
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src data:; style-src &apos;unsafe-inline&apos;"><title>CollectionKeeper QR labels</title><style>@page{margin:12mm}body{margin:0}article{display:inline-block;width:38mm;height:38mm;margin:2mm;border:1px solid #aaa;break-inside:avoid}img{width:100%;height:100%}</style></head><body>'+images.map(v=>'<article><img alt="Private QR label" src="'+v+'"></article>').join('')+'</body></html>';
}

// Prepare a sheet only from references explicitly selected by the collector.
// Revalidate each reference before rendering; never silently print a partial sheet.
export async function preparePrivateQrSheet(references,verify){
 if(!Array.isArray(references)||!references.length||references.length>120||new Set(references).size!==references.length||references.some(v=>!parsePrivateLabel(v)))throw Error('Invalid label selection');
 const images=[];
 for(const reference of references){
  await verify(reference);
  images.push(await renderPrivateLabelQr(reference));
 }
 return privateQrPrintHtml(images);
}
