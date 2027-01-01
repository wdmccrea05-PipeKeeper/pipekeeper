import {it,expect} from 'vitest';
import {buildStoragePositionMap} from './storagePositionMap';
it('groups documented shelves and trays without inventing physical slots',()=>{
 const a={kind:'position',positions:[{key:'shelf',value:'A'},{key:'tray',value:'1'}]},b={kind:'position',positions:[{key:'shelf',value:'A'},{key:'tray',value:'3'}]},c={kind:'unassigned'};
 const tree=buildStoragePositionMap([a,b,c]);
 expect(tree.children).toHaveLength(1);expect(tree.children[0].children.map(x=>x.label)).toEqual(['1','3']);expect(tree.zones).toEqual([c]);
});
