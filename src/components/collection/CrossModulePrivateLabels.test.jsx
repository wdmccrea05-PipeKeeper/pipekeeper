import React from 'react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import CrossModulePrivateLabels from './CrossModulePrivateLabels';

const mocks=vi.hoisted(()=>({user:{id:'u',email:'u@example.com'},list:vi.fn(),resolve:vi.fn(),print:vi.fn(),download:vi.fn(),prepare:vi.fn(),me:vi.fn()}));
vi.mock('@/api/base44Client',()=>({base44:{auth:{me:mocks.me}}}));
vi.mock('@/components/hooks/useCurrentUser',()=>({useCurrentUser:()=>({authAccount:mocks.user})}));
vi.mock('@/components/hooks/useEnabledModules',()=>({useEnabledModules:()=>({enabledModuleKeys:['pipekeeper','winekeeper'],isLoading:false})}));
vi.mock('@/lib/collection/privateLabelReference',()=>({listOwnedPrivateLabelSheetItems:mocks.list,resolvePrivateLabel:mocks.resolve}));
vi.mock('@/lib/collection/privateLabelQr',()=>({preparePrivateQrSheet:mocks.prepare}));
vi.mock('@/lib/collection/tobaccoLabels',()=>({printTobaccoLabels:mocks.print}));
vi.mock('@/lib/collection/privateLabelQrPdf',()=>({downloadPrivateQrSheet:mocks.download}));
const pipe={reference:'ck:v2:'+'a'.repeat(48),recordId:'p',kind:'pipe',name:'Pipe One',created:''};
const wine={reference:'ck:v2:'+'b'.repeat(48),recordId:'w',kind:'wine',name:'Wine One',created:''};
beforeEach(()=>{
 vi.clearAllMocks();
 mocks.list.mockResolvedValue([pipe,wine]);
 mocks.me.mockResolvedValue(mocks.user);
 mocks.resolve.mockResolvedValue('/owned');
 mocks.prepare.mockImplementation(async(refs,verify)=>{for(const ref of refs)await verify(ref);return '<html>QR sheet</html>';});
});
afterEach(cleanup);
async function choose(){
 render(<CrossModulePrivateLabels/>);
 fireEvent.click(screen.getByText('Print private QR labels across your collection'));
 fireEvent.click(screen.getByRole('button',{name:'Load existing labels'}));
 fireEvent.click(await screen.findByRole('checkbox',{name:/Pipe One/}));
 fireEvent.change(screen.getByRole('combobox',{name:'Filter label types'}),{target:{value:'wine'}});
 fireEvent.click(screen.getByRole('checkbox',{name:/Wine One/}));
 expect(screen.getByText(/2 of 120 selected/)).toBeTruthy();
}
it('selects labels across module filters, revalidates each, and prints one sheet',async()=>{
 await choose();
 expect(mocks.list).toHaveBeenCalledWith(expect.anything(),mocks.user,['pipe','blend','wine']);
 fireEvent.click(screen.getByRole('button',{name:'Print selected (2)'}));
 await waitFor(()=>expect(mocks.print).toHaveBeenCalledWith('<html>QR sheet</html>'));
 expect(mocks.prepare.mock.calls[0][0]).toEqual([pipe.reference,wine.reference]);
 expect(mocks.resolve).toHaveBeenCalledTimes(2);
});
it('does not print a partial sheet when a selected label is revoked before printing',async()=>{
 await choose();
 mocks.list.mockResolvedValueOnce([pipe]);
 fireEvent.click(screen.getByRole('button',{name:'Print selected (2)'}));
 await screen.findByRole('alert');
 expect(mocks.print).not.toHaveBeenCalled();
 expect(mocks.download).not.toHaveBeenCalled();
});
it('refuses printing if the signed-in account changes during validation',async()=>{
 await choose();
 mocks.me.mockResolvedValueOnce({id:'other',email:'other@example.com'});
 fireEvent.click(screen.getByRole('button',{name:'Print selected (2)'}));
 await screen.findByRole('alert');
 expect(mocks.print).not.toHaveBeenCalled();
});

it('downloads one verified mixed-module PDF sheet',async()=>{
 await choose();
 fireEvent.click(screen.getByRole('button',{name:'Save printable sheet (PDF)'}));
 await waitFor(()=>expect(mocks.download).toHaveBeenCalledWith('<html>QR sheet</html>'));
 expect(mocks.resolve).toHaveBeenCalledTimes(2);
});
