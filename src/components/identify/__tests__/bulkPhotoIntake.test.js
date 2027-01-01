import {it,expect,vi} from 'vitest';
import {analyzeBulkPhotoGroups,validateBulkPhotoGroups} from '../bulkPhotoIntake';
const file={type:'image/jpeg',size:100};
const groups=[{id:'a',kind:'pipe',files:[file,file]},{id:'b',kind:'wine',files:[file]}];
it('keeps alternate photos together and returns independent review drafts',async()=>{
 const identify=vi.fn(async()=>({candidates:[{name:'Candidate'}]}));
 const result=await analyzeBulkPhotoGroups(groups,{identify});
 expect(identify).toHaveBeenCalledTimes(2);
 expect(identify.mock.calls[0][0]).toHaveLength(2);
 expect(result.results.map(r=>[r.id,r.status])).toEqual([['a','review'],['b','review']]);
});
it('validates every group before any identification',async()=>{
 const identify=vi.fn();
 await expect(analyzeBulkPhotoGroups([...groups,{...groups[0]}],{identify})).rejects.toThrow();
 expect(identify).not.toHaveBeenCalled();
 expect(()=>validateBulkPhotoGroups([{id:'x',kind:'wine',files:[{type:'text/html',size:1}]}])).toThrow();
});
it('isolates failures and never treats an unidentified item as confirmed',async()=>{
 const identify=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({candidates:[]});
 expect((await analyzeBulkPhotoGroups(groups,{identify})).results.map(r=>r.status)).toEqual(['failed','unidentified']);
});
it('stops processing on cancellation',async()=>{
 const controller=new AbortController();
 const identify=vi.fn(async()=>{controller.abort();return {candidates:[]};});
 const result=await analyzeBulkPhotoGroups(groups,{identify,signal:controller.signal});
 expect(result.cancelled).toBe(true);expect(result.results).toEqual([]);expect(identify).toHaveBeenCalledTimes(1);
});
