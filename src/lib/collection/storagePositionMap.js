// A logical hierarchy of recorded positions. Never infer shelf order or empty slots.
export function buildStoragePositionMap(groups=[]){
 const root={children:[],zones:[]};
 for(const zone of groups){
  if(zone.kind!=='position'||!zone.positions?.length){root.zones.push(zone);continue;}
  let node=root;
  for(const part of zone.positions){
   let child=node.children.find(c=>c.type===part.key&&c.label===part.value);
   if(!child){child={type:part.key,label:part.value,children:[],zones:[]};node.children.push(child);}
   node=child;
  }
  node.zones.push(zone);
 }
 return root;
}
