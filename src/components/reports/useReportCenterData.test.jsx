import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderHook,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import useReportCenterData from './useReportCenterData';

const {pipeFilter,emptyFilter}=vi.hoisted(()=>({pipeFilter:vi.fn(),emptyFilter:vi.fn(async()=>[])}));
vi.mock('@/api/base44Client',()=>({base44:{entities:new Proxy({},{get:(_,key)=>({filter:key==='Pipe'?pipeFilter:emptyFilter})})}}));
describe('report freshness across inventory changes',()=>{
 it('refetches a previously cached empty inventory when Reports is reopened and does not mark stale data ready',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const wrapper=({children})=><QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const user={id:'owner',email:'owner@example.com'},modules={pipe:true};
  pipeFilter.mockResolvedValue([]);
  const first=renderHook(()=>useReportCenterData({user,modules}),{wrapper});
  await waitFor(()=>expect(first.result.current.isLoading).toBe(false));
  expect(first.result.current.pipes).toEqual([]);
  first.unmount();
  let resolve;
  pipeFilter.mockImplementation(()=>new Promise(r=>{resolve=r;}));
  const second=renderHook(()=>useReportCenterData({user,modules}),{wrapper});
  await waitFor(()=>expect(resolve).toBeDefined());
  expect(second.result.current.isLoading).toBe(true);
  resolve([{id:'limited',production_classification:'limited',edition_number:16,edition_size:125}]);
  await waitFor(()=>expect(second.result.current.isLoading).toBe(false));
  expect(second.result.current.pipes).toHaveLength(1);
  expect(second.result.current.pipes[0].edition_size).toBe(125);
 });
});
