import React from 'react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import BulkPhotoReview from './BulkPhotoReview';
const mocks=vi.hoisted(()=>({analyze:vi.fn()}));
vi.mock('@/components/identify/bulkPhotoIntake',()=>({analyzeBulkPhotoGroups:mocks.analyze,validateBulkPhotoGroups:vi.fn(),MAX_BULK_ITEMS:10}));
const group=(id)=>({id,kind:'pipe',files:[new File(['x'],id+'.jpg',{type:'image/jpeg'})]});
function Harness({initialGroups=[group('a'),group('b')],initialRows=[]}){
 const [groups,setGroups]=React.useState(initialGroups);
 const [rows,setRows]=React.useState(initialRows);
 return <BulkPhotoReview itemType="pipe" groups={groups} onGroups={setGroups} rows={rows} onRows={setRows} onBack={()=>{}} onResult={()=>{}}/>;
}
beforeEach(()=>vi.clearAllMocks());afterEach(cleanup);
it('retries only unresolved groups without erasing successful candidate reviews',async()=>{
 const result={candidates:[{name:'A'}]};
 mocks.analyze.mockResolvedValue({results:[{id:'b',kind:'pipe',status:'review',result}],cancelled:false});
 render(<Harness initialRows={[{id:'a',kind:'pipe',status:'review',result},{id:'b',kind:'pipe',status:'failed'}]}/>);
 fireEvent.click(screen.getByRole('button',{name:'Retry unresolved (1)'}));
 await waitFor(()=>expect(screen.getAllByRole('button',{name:'Review candidates'})).toHaveLength(2));
 expect(mocks.analyze.mock.calls[0][0].map(g=>g.id)).toEqual(['b']);
});
it('keeps completed results when a run is cancelled and allows remaining items to resume',async()=>{
 mocks.analyze.mockImplementationOnce(async(batch,{signal})=>new Promise(resolve=>{
  signal.addEventListener('abort',()=>resolve({results:[{id:'a',kind:'pipe',status:'review',result:{candidates:[{name:'A'}]}}],cancelled:true}),{once:true});
 }));
 render(<Harness/>);
 fireEvent.click(screen.getByRole('button',{name:'Identify new items (2)'}));
 fireEvent.click(await screen.findByRole('button',{name:'Cancel identification'}));
 await screen.findByRole('alert');
 expect(screen.getByRole('button',{name:'Review candidates'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Identify new items (1)'}).disabled).toBe(false);
 mocks.analyze.mockResolvedValueOnce({results:[{id:'b',kind:'pipe',status:'review',result:{candidates:[{name:'B'}]}}],cancelled:false});
 fireEvent.click(screen.getByRole('button',{name:'Identify new items (1)'}));
 await waitFor(()=>expect(screen.getAllByRole('button',{name:'Review candidates'})).toHaveLength(2));
 expect(mocks.analyze.mock.calls[1][0].map(g=>g.id)).toEqual(['b']);
});
it('removing a group does not erase another item’s completed review',()=>{
 const result={candidates:[{name:'A'}]};
 render(<Harness initialRows={[{id:'a',kind:'pipe',status:'review',result},{id:'b',kind:'pipe',status:'failed'}]}/>);
 fireEvent.click(screen.getAllByRole('button',{name:'Remove'})[1]);
 expect(screen.getByRole('button',{name:'Review candidates'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:/Retry unresolved/})).toBeNull();
});
it('can retry one unresolved item without re-identifying other unresolved groups',async()=>{
 mocks.analyze.mockResolvedValue({results:[{id:'b',kind:'pipe',status:'review',result:{candidates:[{name:'B'}]}}],cancelled:false});
 render(<Harness initialRows={[{id:'a',kind:'pipe',status:'failed'},{id:'b',kind:'pipe',status:'unidentified'}]}/>);
 fireEvent.click(screen.getByRole('button',{name:'Retry item 2'}));
 await screen.findByRole('button',{name:'Review candidates'});
 expect(mocks.analyze.mock.calls[0][0].map(g=>g.id)).toEqual(['b']);
 expect(screen.getByRole('button',{name:'Retry item 1'})).toBeTruthy();
});
