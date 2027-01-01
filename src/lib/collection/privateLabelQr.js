import QRCode from 'qrcode';
import {parsePrivateLabel} from './privateLabelReference.js';
// Render locally: no remote QR service receives the private reference.
export async function renderPrivateLabelQr(reference){
 if(!parsePrivateLabel(reference))throw Error('Invalid label reference');
 return QRCode.toDataURL(reference,{errorCorrectionLevel:'M',margin:4,width:320,type:'image/png'});
}
