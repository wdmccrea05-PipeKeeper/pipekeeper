import { inspectPipeMeasurements } from './pipeMeasurementEvidence';
// Catalog characteristics, independent of consumption or compatibility scores.
// Never infer internal dimensions from external measurements or shape.
const known = value => value != null && !/^(?:|unknown|other|none|unclassified|n\/a|not recorded|unspecified)$/i.test(String(value).trim());
const recordedField = (key,value) => key === 'filter_type' && String(value).toLowerCase() === 'none' || known(value);
const positive = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
export const designationKey = value => {
  const key = String(value ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ');
  // Only explicit synonymous labels, never collapse distinct subfamilies or named blends.
  return key === 'burley based' ? 'burley' : key === 'non aromatic' ? 'non-aromatic' : key;
};
export function catalogDesignations(pipe = {}) {
  const raw = Array.isArray(pipe.focus) && pipe.focus.length ? pipe.focus : Array.isArray(pipe.specialization) ? pipe.specialization : [pipe.specialization];
  const groups = new Map();
  for (const value of raw.filter(known)) {
    const key = designationKey(value);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(String(value).trim());
  }
  return Array.from(groups, ([key, labels]) => ({key, label: labels[0], aliases: [...new Set(labels)]}));
}
const fields = [
  ['shape','Shape'], ['bowlStyle','Bowl style'], ['sizeClass','Size class'], ['bend','Bend'], ['shankShape','Shank'],
  ['bowl_material','Material'], ['stem_material','Stem material'], ['filter_type','Filter'], ['finish','Finish'],
  ['chamber_volume','Recorded chamber size'], ['condition','Condition'],
];
const measurements = [
  ['bowl_diameter_mm','Internal diameter','mm',2], ['bowl_depth_mm','Internal depth','mm',5],
  ['bowl_width_mm','Outer bowl width','mm',3], ['bowl_height_mm','Outer bowl height','mm',5],
  ['length_mm','Length','mm',10], ['weight_grams','Weight','g',10],
];
export function pipeCatalogProfile(pipe = {}) {
  const evidence=inspectPipeMeasurements(pipe);
  const {diameter,depth}=evidence;
  const attributes = fields.filter(([key]) => recordedField(key,pipe[key])).map(([key,label]) => ({key,label,value:String(pipe[key])}));
  const measured = measurements.flatMap(([key,label,unit]) => positive(pipe[key]) == null ? [] : [{key,label,value:positive(pipe[key]),unit}]);
  const dimensions = evidence.issues.length||evidence.inherited.length ? 'Internal dimension evidence incomplete or requires verification; '+(diameter?'Usable diameter '+diameter+' mm; ':'')+(depth?'Usable depth '+depth+' mm; ':'')+evidence.recorded : diameter && depth ? diameter+' × '+depth+' mm' : diameter ? 'Diameter '+diameter+' mm; depth not recorded' : depth ? 'Depth '+depth+' mm; diameter not recorded' : 'Internal chamber measurements not recorded';
  const externalWidth = positive(pipe.bowl_width_mm) || positive(pipe.bowl_outer_diameter_mm);
  const wallEstimate = diameter && externalWidth && externalWidth > diameter ? Math.round((externalWidth-diameter)/2*10)/10 : null;
  const aspectRatio = diameter && depth ? Math.round(depth/diameter*100)/100 : null;
  const areaMm2 = diameter ? Math.PI*(diameter/2)**2 : null;
  const cylindricalCapacityMl = areaMm2 && depth ? areaMm2*depth/1000 : null;
  const designations = catalogDesignations(pipe);
  const identity = [['maker','Maker'],['year_made','Year/era'],['country_of_origin','Origin'],['stamping','Stamping']].filter(([key])=>known(pipe[key])).map(([key,label])=>label+': '+pipe[key]);
  const notes = [['dimensions_notes','Measurement notes'],['usage_characteristics','Recorded characteristics'],['smoking_characteristics','Legacy characteristics'],['condition_notes','Condition notes'],['provenance_notes','Provenance'],['notes','Collector notes']].filter(([key])=>known(pipe[key])&&typeof pipe[key]==='string').map(([key,label])=>label+': '+pipe[key]);
  const details = [...(evidence.issues.length?['Measurement verification required: '+evidence.recorded+'; '+evidence.issues.join(' ')]:[]),...(evidence.inherited.length?['Inherited internal dimensions are not confirmed for this bowl']:[]),...identity,...attributes.map(a => a.label+': '+a.value), ...measured.filter(a=>!['bowl_diameter_mm','bowl_depth_mm'].includes(a.key)).map(a=>a.label+': '+a.value+' '+a.unit)];
  if (externalWidth && !positive(pipe.bowl_width_mm)) details.push('Outer bowl width: '+externalWidth+' mm');
  if (areaMm2 != null) details.push('Chamber opening area: '+Math.round(areaMm2)+' mm²');
  if (cylindricalCapacityMl != null) details.push('Cylindrical capacity estimate: '+cylindricalCapacityMl.toFixed(1)+' mL (actual chamber profile may differ; not a duration prediction)');
  if (aspectRatio != null) details.push('Depth/diameter ratio: '+aspectRatio);
  if (wallEstimate != null) details.push('Approx. radial wall thickness: '+wallEstimate+' mm (external width and internal diameter; not a direct measurement)');
  return {designations, attributes, measured, diameter, depth, dimensions, measurementEvidence:evidence, aspectRatio, wallEstimate, areaMm2, cylindricalCapacityMl,
    completeness: evidence.issues.length||evidence.inherited.length ? 'Internal measurement verification required' : diameter && depth ? 'Both internal dimensions recorded' : diameter || depth ? 'Partial internal dimensions' : 'Internal dimensions missing',
    description: [dimensions,...details,...notes].join('; '),
  };
}
export function compareCatalogProfiles(a,b) {
  const differences=[], shared=[], missing=[];
  // Shape/size/material and actual dimensions are separate signals. Missing
  // data is not treated as equality. Compare only recorded comparable values.
  for (const [key,label] of fields) {
    if (!recordedField(key,a[key]) || !recordedField(key,b[key])) { missing.push(label); continue; }
    if (designationKey(a[key]) !== designationKey(b[key])) differences.push(label+': '+a[key]+' vs '+b[key]);
    else shared.push(label);
  }
  const ea=inspectPipeMeasurements(a),eb=inspectPipeMeasurements(b);
  for (const [key,label,unit,tolerance] of measurements) {
    if(key==='bowl_diameter_mm'&&(!ea.diameter||!eb.diameter)||key==='bowl_depth_mm'&&(!ea.depth||!eb.depth)){missing.push(label+(ea.issues.length||eb.issues.length?' (verify recorded measurements)':''));continue;}
    const x=positive(a[key]) || (key==='bowl_width_mm'?positive(a.bowl_outer_diameter_mm):null), y=positive(b[key]) || (key==='bowl_width_mm'?positive(b.bowl_outer_diameter_mm):null);
    if (x == null || y == null) { missing.push(label); continue; }
    if (Math.abs(x-y)>=tolerance) differences.push(label+': '+x+' vs '+y+' '+unit);
    else shared.push(label);
  }
  // Derived geometry can differentiate records even below individual dimension
  // tolerances. It is recorded evidence, not a prediction of use duration.
  const pa=pipeCatalogProfile(a),pb=pipeCatalogProfile(b);
  for(const [k,label,unit] of [['areaMm2','Chamber opening area','mm²'],['cylindricalCapacityMl','Estimated cylindrical capacity','mL']]){
    const x=pa[k],y=pb[k];
    if(x&&y&&Math.abs(x-y)/Math.max(x,y)>=.15)differences.push(label+': '+Math.round(x*10)/10+' vs '+Math.round(y*10)/10+' '+unit);
  }
  const complete = ['shape','bowl_material'].every(k=>known(a[k])&&known(b[k])) && !!(ea.diameter&&ea.depth&&eb.diameter&&eb.depth);
  return {differences,shared,missing, status:differences.length ? 'Physically differentiated' : complete ? 'Similar recorded physical profile; verify identity' : 'Insufficient comparable physical data'};
}
export function catalogOverlap(pipes = [], limit = Infinity) {
  const pairs = [];
  const profiles = pipes.map(pipe=>({pipe,keys:new Set(catalogDesignations(pipe).map(d=>d.key))}));
  for (let i=0;i<profiles.length;i++) for(let j=i+1;j<profiles.length;j++){
    const a=profiles[i], b=profiles[j], overlap=[...a.keys].filter(key=>b.keys.has(key));
    if (!overlap.length) continue;
    pairs.push({a:a.pipe,b:b.pipe,overlap,...compareCatalogProfiles(a.pipe,b.pipe)});
    if(pairs.length>=limit)return pairs;
  }
  return pairs;
}
