import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import AddFlowModal from './AddFlowModal';
const mocks=vi.hoisted(()=>({navigate:vi.fn(),created:vi.fn(),close:vi.fn()}));
vi.mock('react-router-dom',()=>({useNavigate:()=>mocks.navigate}));
vi.mock('@/components/ui/dialog',()=>({Dialog:({open,children})=>open?children:null,DialogContent:({children})=>children}));
vi.mock('./AddFlowChoice',()=>({default:({onBulkIdentify})=><button onClick={onBulkIdentify}>Bulk</button>}));
vi.mock('./AddFlowIdentify',()=>({default:({bulkRows,onBulkRows,bulkGroups,onBulkGroups,onBulkActive,onSelected})=><div>
 <p>Groups: {bulkGroups.map(g=>g.id).join(',')}</p><p>Rows: {bulkRows.map(g=>g.id).join(',')}</p>
 <button onClick={()=>{onBulkGroups([{id:'a'},{id:'b'}]);onBulkRows([{id:'a'},{id:'b'}]);}}>Prepare</button>
 {bulkRows.map(row=><button key={row.id} onClick={()=>{onBulkActive(row.id);onSelected({photoReviewPayload:{name:row.id}},{confidence:'high'});}}>Review {row.id}</button>)}
 </div>}));
vi.mock('./AddFlowQuickConfirm',()=>({default:({result,onCreated,onBack})=><div><p>Confirm {result.name}</p><button onClick={()=>onCreated({id:'record-'+result.name,name:result.name})}>Create record</button><button onClick={onBack}>Back to review</button></div>}));
vi.mock('@/components/inventory/InventoryStep',()=>({default:({onBack,onNext})=><div><button onClick={onBack}>Finish existing record</button><button onClick={()=>onNext({})}>Next inventory</button></div>}));
vi.mock('./AddFlowManualImages',()=>({default:({data,onCreated})=><button onClick={()=>onCreated(data._quickRecord)}>Finish images</button>}));
vi.mock('./AddFlowQuickSearch',()=>({default:()=>null}));
vi.mock('./AddFlowManualBasic',()=>({default:()=>null}));
vi.mock('./AddFlowManualDetails',()=>({default:()=>null}));
vi.mock('@/components/identify/identifyEngine',()=>({buildQuickAddPayload:()=>({}),buildValuationSeedData:()=>({})}));
vi.mock('./identifyPrefillPolicy',()=>({applyIdentifyConfidencePolicy:()=>({})}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('keeps the other photo groups after the first record is saved and never returns to its create button',async()=>{
 render(<AddFlowModal open initialItemType="wine" onCreated={mocks.created} onClose={mocks.close}/>);
 fireEvent.click(screen.getByRole('button',{name:'Bulk'}));fireEvent.click(screen.getByRole('button',{name:'Prepare'}));
 fireEvent.click(screen.getByRole('button',{name:'Review a'}));fireEvent.click(screen.getByRole('button',{name:'Back to review'}));
 expect(screen.getByText('Groups: a,b')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Review a'}));fireEvent.click(screen.getByRole('button',{name:'Create record'}));
 expect(screen.getByText(/record is already saved/i)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Finish existing record'}));
 await waitFor(()=>expect(screen.getByText('Groups: b')).toBeTruthy());
 expect(screen.getByText('Rows: b')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'Create record'})).toBeNull();
 expect(mocks.created).toHaveBeenCalledTimes(1);
 expect(mocks.created).toHaveBeenCalledWith({id:'record-a',name:'a'});
 expect(mocks.close).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Review b'}));fireEvent.click(screen.getByRole('button',{name:'Create record'}));fireEvent.click(screen.getByRole('button',{name:'Next inventory'}));fireEvent.click(screen.getByRole('button',{name:'Finish images'}));
 expect(screen.getByText('Groups:')).toBeTruthy();
 expect(mocks.created).toHaveBeenCalledTimes(2);
 expect(mocks.created).toHaveBeenLastCalledWith({id:'record-b',name:'b'});
});
