import React from 'react';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import CollectionBalancingWorkflow from './CollectionBalancingWorkflow';

const mocks=vi.hoisted(()=>({me:vi.fn(),get:vi.fn(),updateMany:vi.fn(),create:vi.fn(),load:vi.fn(),history:vi.fn(),prefs:vi.fn(),invalidatePipe:vi.fn(),invalidateAI:vi.fn()}));
vi.mock('@/api/base44Client',()=>({base44:{auth:{me:mocks.me},entities:{Pipe:{get:mocks.get,updateMany:mocks.updateMany},CollectionActivity:{create:mocks.create}}}}));
vi.mock('@/utils/getCanonicalUserProfile',()=>({getCanonicalUserProfile:mocks.prefs}));
vi.mock('@/hooks/usePipeCatalogPreferences',()=>({usePipeCatalogPreferences:()=>({specialization_goal:'coverage'})}));
vi.mock('@/lib/reports/strategyData',()=>({loadStrategyRecords:mocks.load}));
vi.mock('@/lib/base44/fetchAllEntities',()=>({fetchAllEntities:mocks.history}));
vi.mock('@/components/utils/cacheInvalidation',()=>({invalidatePipeQueries:mocks.invalidatePipe,invalidateAIQueries:mocks.invalidateAI}));

const account={id:'owner',email:'owner@example.test'};
const pipe=id=>({id,name:'QA Pipe '+id,focus:['Virginia'],shape:'Billiard',bowl_material:'Briar',bowl_diameter_mm:20,bowl_depth_mm:42,created_by_id:account.id,created_by:account.email,updated_date:'2026-12-31T12:00:00Z'});
const blend=(id,type='Virginia',cut='Flake')=>({id,name:'QA Blend '+id,blend_type:type,blend_family:type,cut,tobacco_components:[type],bulk_total_quantity_oz:2});
let data;
beforeEach(()=>{
 vi.clearAllMocks();
 data={pipes:[pipe('a'),pipe('b')],blends:[...Array.from({length:5},(_,i)=>blend('v'+i)),blend('e','English','Ribbon')],smokingLogs:[{id:'l',pipe_id:'b',blend_id:'e'}],collectionActivity:[]};
 mocks.me.mockResolvedValue(account);
 mocks.prefs.mockResolvedValue({profile:{specialization_goal:'coverage'}});
 mocks.load.mockImplementation(async()=>JSON.parse(JSON.stringify(data)));
 mocks.history.mockResolvedValue([]);
 mocks.get.mockImplementation(async id=>JSON.parse(JSON.stringify(data.pipes.find(p=>p.id===id))));
 mocks.updateMany.mockImplementation(async(query,patch)=>{
  const target=data.pipes.find(p=>p.id===query.id&&p.created_by_id===query.created_by_id&&p.updated_date===query.updated_date);
  if(!target)return {success:true,updated:0,has_more:false};
  Object.assign(target,patch.$set,{updated_date:'2027-01-01T00:00:00Z'});
  return {success:true,updated:1,has_more:false};
 });
 mocks.create.mockImplementation(async activity=>({id:'history',...activity}));
});
afterEach(cleanup);
async function generate(){
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 render(<QueryClientProvider client={client}><MemoryRouter><CollectionBalancingWorkflow user={account} onClose={()=>{}} initialGoal="coverage"/></MemoryRouter></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button',{name:'Create suggestions'}));
 await screen.findByRole('heading',{name:/Review suggestions \([1-9]/});
 expect(mocks.updateMany).not.toHaveBeenCalled();
 expect(mocks.create).not.toHaveBeenCalled();
}
function review(){
 fireEvent.click(screen.getAllByRole('button',{name:'Review & apply this suggestion'})[0]);
 const ack=screen.queryByRole('checkbox',{name:/I have checked the recorded evidence/});
 if(ack)fireEvent.click(ack);
}
it('previews classification changes, cancels without writes, and saves only after explicit confirmation with history',async()=>{
 await generate();
 review();
 fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
 expect(mocks.updateMany).not.toHaveBeenCalled();
 expect(mocks.create).not.toHaveBeenCalled();
 review();
 fireEvent.click(screen.getByRole('button',{name:'Confirm and save'}));
 await screen.findByText(/designation change\(s\) saved, verified and recorded in history/);
 expect(mocks.updateMany).toHaveBeenCalledTimes(1);
 expect(mocks.create).toHaveBeenCalledTimes(1);
 const [query,patch]=mocks.updateMany.mock.calls[0];
 expect(query).toMatchObject({created_by_id:account.id,updated_date:'2026-12-31T12:00:00Z'});
 expect(data.pipes.find(p=>p.id===query.id).focus).toEqual(patch.$set.focus);
 expect(mocks.create.mock.calls[0][0]).toMatchObject({record_id:query.id,event_type:'specialization_changed',changed_fields:['focus']});
});
it('rejects a stale selection after the collection changes, with no write or history',async()=>{
 await generate();
 review();
 data.pipes[0].updated_date='2027-01-01T00:00:00Z';
 data.pipes[0].focus=['English'];
 fireEvent.click(screen.getByRole('button',{name:'Confirm and save'}));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toMatch(/changed|fresh review/i));
 expect(mocks.updateMany).not.toHaveBeenCalled();
 expect(mocks.create).not.toHaveBeenCalled();
});
