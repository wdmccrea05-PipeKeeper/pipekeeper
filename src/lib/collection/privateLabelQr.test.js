import {it,expect} from 'vitest';
import {renderPrivateLabelQr} from './privateLabelQr.js';
import {encodePrivateLabel} from './privateLabelReference.js';
it('generates a local PNG for an opaque label',async()=>{
 const result=await renderPrivateLabelQr(encodePrivateLabel('a'.repeat(48)));
 expect(result).toMatch(/^data:image\/png;base64,iVBOR/);
});
it('rejects arbitrary URLs and raw record IDs',async()=>{
 await expect(renderPrivateLabelQr('https://example.com')).rejects.toThrow();
 await expect(renderPrivateLabelQr('ck:v1:pipe:record')).rejects.toThrow();
});
it('prints only validated embedded PNGs with no external resources',async()=>{
 const {privateQrPrintHtml}=await import('./privateLabelQr.js');
 const image=await renderPrivateLabelQr(encodePrivateLabel('a'.repeat(48)));
 const html=privateQrPrintHtml([image,image]);
 expect(html.match(/<article>/g)).toHaveLength(2);
 expect(html).toContain('img-src data:');
 expect(()=>privateQrPrintHtml(['https://example.com/qr.png'])).toThrow();
 expect(()=>privateQrPrintHtml(['data:image/png;base64," onerror="alert(1)'])).toThrow();
});
it('prepares explicitly selected labels and refuses a partial sheet on verification failure',async()=>{
 const {preparePrivateQrSheet}=await import('./privateLabelQr.js');
 const a=encodePrivateLabel('a'.repeat(48)),b=encodePrivateLabel('b'.repeat(48));
 const seen=[];
 const html=await preparePrivateQrSheet([a,b],async ref=>seen.push(ref));
 expect(seen).toEqual([a,b]);
 expect(html.match(/<article>/g)).toHaveLength(2);
 await expect(preparePrivateQrSheet([a,b],async ref=>{if(ref===b)throw Error('Revoked');})).rejects.toThrow('Revoked');
 await expect(preparePrivateQrSheet([a,a],async()=>{})).rejects.toThrow();
});
