import {it,expect} from 'vitest';
import {storageOccupancy} from './storageOccupancy';
it('does not invent capacity or available slots',()=>{
 expect(storageOccupancy({units:5,capacity:null}).percent).toBeNull();
 expect(storageOccupancy({units:5,capacity:10,unknown:2})).toEqual({status:'partial',percent:50,remaining:null});
});
it('preserves documented overflow',()=>{
 expect(storageOccupancy({units:12,capacity:10,unknown:0})).toEqual({status:'over',percent:120,remaining:0});
 expect(storageOccupancy({units:0,capacity:10,unknown:0}).remaining).toBe(10);
});
