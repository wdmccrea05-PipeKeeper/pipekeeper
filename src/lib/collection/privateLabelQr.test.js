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
