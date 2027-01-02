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
