import {it,expect} from 'vitest';
import {summarizeInfinityBottle} from './infinityBottle';
it('rejects coercion and safely aggregates unusual distillery names',()=>{
 const result=summarizeInfinityBottle({components:[{volume_ml:50,distillery:'__proto__'},{volume_ml:'50.0',distillery:'constructor'},{volume_ml:true},{volume_ml:'0x10'}]});
 expect(result.totalVolumeMl).toBe(100);
 expect(result.byDistillery['__proto__']).toBe(50);
 expect(result.byDistillery.constructor).toBe(50);
});
