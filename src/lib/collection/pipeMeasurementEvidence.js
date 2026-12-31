/** Validate recorded dimensions without correcting, inferring, or writing them. */
const positive=v=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):null;
export function inspectPipeMeasurements(record={}){
  const rawDiameter=positive(record.bowl_diameter_mm),rawDepth=positive(record.bowl_depth_mm);
  const width=positive(record.bowl_width_mm),alternateWidth=positive(record.bowl_outer_diameter_mm),height=positive(record.bowl_height_mm);
  const externalWidth=width??alternateWidth;
  const issues=[],blocked=new Set();
  const flag=(key,message)=>{blocked.add(key);issues.push(message);};
  for(const [key,label] of [['bowl_diameter_mm','Internal diameter'],['bowl_depth_mm','Internal depth']]){
    const v=record[key];
    if(v!=null&&String(v).trim()!==''&&positive(v)==null)flag(key,label+' has an invalid recorded value ('+String(v)+'); verify measurement and units.');
  }
  if(rawDiameter&&externalWidth&&rawDiameter>=externalWidth)flag('bowl_diameter_mm','Internal diameter is at least the recorded external width; verify measurement type or units.');
  if(rawDepth&&height&&rawDepth>=height)flag('bowl_depth_mm','Internal depth is at least the recorded external height; verify measurement type or units.');
  if(width&&alternateWidth&&Math.abs(width-alternateWidth)>1)flag('bowl_diameter_mm','Two recorded external widths disagree; verify measurements before deriving chamber estimates.');
  const inherited=record.bowl_variant_id?['bowl_diameter_mm','bowl_depth_mm'].filter(k=>record.__bowl?.[k]==null&&positive(record[k])):[];
  const diameter=blocked.has('bowl_diameter_mm')||inherited.includes('bowl_diameter_mm')?null:rawDiameter;
  const depth=blocked.has('bowl_depth_mm')||inherited.includes('bowl_depth_mm')?null:rawDepth;
  const recorded=[['Internal diameter',record.bowl_diameter_mm],['Internal depth',record.bowl_depth_mm],['External width',record.bowl_width_mm],['Alternate external width',record.bowl_outer_diameter_mm],['External height',record.bowl_height_mm]].filter(([,v])=>v!=null&&String(v).trim()!=='').map(([k,v])=>k+': '+v+' mm').join('; ')||'No measurements recorded';
  return {diameter,depth,rawDiameter,rawDepth,externalWidth,height,issues,inherited,blocked:[...blocked],recorded};
}
