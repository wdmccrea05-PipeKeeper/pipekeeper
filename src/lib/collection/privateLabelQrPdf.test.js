import { inflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import jsQR from 'jsqr';
import {it,expect,vi} from 'vitest';
import {createPrivateQrPdf,downloadPrivateQrSheet} from './privateLabelQrPdf.js';
import {privateQrPrintHtml,renderPrivateLabelQr} from './privateLabelQr.js';
import {encodePrivateLabel} from './privateLabelReference.js';
const sample=()=>renderPrivateLabelQr(encodePrivateLabel('a'.repeat(48)));
it('generates a real fixed-dimension PDF and paginates 120 labels into five letter pages',async()=>{
 const image=await sample();
 const pdf=createPrivateQrPdf(Array(120).fill(image));
 expect(pdf.getNumberOfPages()).toBe(5);
 expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(215.9,1);
 expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(279.4,1);
 expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000);
 expect(new TextDecoder().decode(pdf.output('arraybuffer').slice(0,5))).toBe('%PDF-');
});
it('rejects malformed or injected sheets before downloading',async()=>{
 const image=await sample();
 expect(()=>createPrivateQrPdf([])).toThrow();
 expect(()=>createPrivateQrPdf(Array(121).fill(image))).toThrow();
 expect(()=>downloadPrivateQrSheet(privateQrPrintHtml([image])+'<script>bad</script>')).toThrow();
});
it('downloads canonical locally generated PDF with no external resources',async()=>{
 const image=await sample(), click=vi.fn(), remove=vi.fn(), url=vi.fn(()=> 'blob:qa');
 const doc={defaultView:{URL:{createObjectURL:url,revokeObjectURL:vi.fn()}},body:{appendChild:vi.fn()},createElement:()=>({style:{},click,remove})};
 downloadPrivateQrSheet(privateQrPrintHtml([image]),doc);
 expect(click).toHaveBeenCalledOnce();
 expect(url.mock.calls[0][0].type).toBe('application/pdf');
});

// Inspect the real exported PDF's embedded RGB image streams, not the source
// PNGs. Undo PNG Paeth prediction and decode with an independent QR reader.
function decodePdfImages(pdf) {
 const bytes=Buffer.from(pdf.output('arraybuffer')), raw=bytes.toString('latin1');
 const decoded=[];
 for (const m of raw.matchAll(/\/Subtype \/Image[\s\S]*?\/Width (\d+)[\s\S]*?\/Height (\d+)[\s\S]*?\/Length (\d+)[\s\S]*?stream\n/g)) {
  const width=Number(m[1]),height=Number(m[2]),offset=m.index+m[0].length;
  expect(m[0]).toContain('/DeviceRGB');
  const data=inflateSync(bytes.subarray(offset,offset+Number(m[3]))), stride=width*3;
  expect(data.length).toBe((stride+1)*height);
  const rgb=new Uint8Array(stride*height);
  for(let y=0;y<height;y++){
   const row=y*(stride+1);expect(data[row]).toBe(4);
   for(let x=0;x<stride;x++){
    const index=y*stride+x,a=x>=3?rgb[index-3]:0,b=y?rgb[index-stride]:0,c=y&&x>=3?rgb[index-stride-3]:0;
    const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
    rgb[index]=(data[row+x+1]+(pa<=pb&&pa<=pc?a:pb<=pc?b:c))&255;
   }
  }
  const rgba=new Uint8ClampedArray(width*height*4);
  for(let p=0;p<width*height;p++){rgba[p*4]=rgb[p*3];rgba[p*4+1]=rgb[p*3+1];rgba[p*4+2]=rgb[p*3+2];rgba[p*4+3]=255;}
  decoded.push(jsQR(rgba,width,height)?.data);
 }
 return decoded;
}
it('independently decodes both selected opaque references from the actual PDF image streams',async()=>{
 const refs=['a','b'].map(value=>encodePrivateLabel(value.repeat(48)));
 const pdf=createPrivateQrPdf(await Promise.all(refs.map(renderPrivateLabelQr)));
 expect(decodePdfImages(pdf)).toEqual(refs);
});
